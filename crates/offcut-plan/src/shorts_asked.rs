//! (V6.9) The rules of a wish (v6.9implementation §6.2, §8.2, D-925, D-926,
//! D-928): the request for a part of the video, and what is kept of an
//! answer when the person asked for something. `validate_shorts` keeps every
//! line and is called here with a config of its own; what a wish adds (the
//! length asked, the places the person already has, the count, the ids) is
//! checked after it, in this file. Deterministic, as the validator is.

use offcut_types::{
    DropShortReason, DroppedShort, DurMs, MAX_DIRECTOR_PARTS, MAX_SHORT_DURATION,
    MAX_SHORTS_PER_SOURCE, MIN_SHORT_DURATION, PartDraft, PlanSource, SentenceIdx, SentenceRange,
    ShortDraft, ShortId, ShortSpec, ShortsPlan, ShortsRequest, ShortsSentence, ShortsWish,
    SilenceProfile, Span, Transcript, WISH_HAVE_MAX, WishKind, WishLength,
};
use serde::{Deserialize, Serialize};

use crate::shorts::{ShortsConfig, ShortsRejected, validate_shorts};
use crate::shorts_request::shorts_request_of;

/// The shortest and the longest a short may last to be kept (§8.2), both ends inside.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Band {
    pub shortest: DurMs,
    pub longest: DurMs,
}

/// §8.2, "Any" (no length asked): 15 to 90 s, as today.
pub const BAND_ANY: Band = Band {
    shortest: MIN_SHORT_DURATION,
    longest: MAX_SHORT_DURATION,
};
/// §8.2, "Under 30 s": kept from 15 to 33 s.
pub const BAND_UNDER_30: Band = Band {
    shortest: DurMs::new(15_000),
    longest: DurMs::new(33_000),
};
/// §8.2, "30 to 60 s": kept from 27 to 66 s.
pub const BAND_30_TO_60: Band = Band {
    shortest: DurMs::new(27_000),
    longest: DurMs::new(66_000),
};
/// §8.2, "60 to 90 s": kept from 54 to 90 s.
pub const BAND_60_TO_90: Band = Band {
    shortest: DurMs::new(54_000),
    longest: DurMs::new(90_000),
};
/// §8.2, "Exact, N seconds": kept from N less this much to N plus this much
/// (per mille of N), inside `BAND_ANY`.
pub const ABOUT_SLACK_PERMILLE: u32 = 200;
/// D-926: a new short sharing more than this much (per mille) of its own time
/// with a place the person already has is left out.
pub const HAVE_SHARE_MAX_PERMILLE: u64 = 200;
/// §6.2, step 2: at most this many shorts of one answer are checked.
pub const ASKED_MAX_SHORTS: u32 = MAX_SHORTS_PER_SOURCE;
/// §6.2, step 2: a summary may hold this many parts (a moment: `MAX_DIRECTOR_PARTS`).
pub const SUMMARY_MAX_PARTS: u32 = 6;
/// D-936: a summary is kept from 45 to 90 s, whatever length the wish names.
pub const BAND_SUMMARY: Band = Band {
    shortest: DurMs::new(45_000),
    longest: DurMs::new(90_000),
};

/// One window of the profile: 10 ms.
const PROFILE_WINDOW_MS: u32 = 10;

/// The band of the length asked (§8.2); `None` is "Any".
pub fn kept_band(length: Option<&WishLength>) -> Band {
    match length {
        None => BAND_ANY,
        Some(WishLength::Under30) => BAND_UNDER_30,
        Some(WishLength::From30To60) => BAND_30_TO_60,
        Some(WishLength::From60To90) => BAND_60_TO_90,
        Some(WishLength::About { seconds }) => {
            let n = u32::from(*seconds).saturating_mul(1_000);
            let slack = u64::from(n) * u64::from(ABOUT_SLACK_PERMILLE) / 1_000;
            let slack = u32::try_from(slack).unwrap_or(u32::MAX);
            let (low, high) = (BAND_ANY.shortest.get(), BAND_ANY.longest.get());
            Band {
                shortest: DurMs::new(n.saturating_sub(slack).clamp(low, high)),
                longest: DurMs::new(n.saturating_add(slack).clamp(low, high)),
            }
        }
    }
}

/// What the person asked for, as the rules need it.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Asked {
    /// The part of the video, in the master's sentences; `None` is the whole video.
    #[serde(default)]
    pub part: Option<SentenceRange>,
    /// How many shorts: 1 to 10.
    pub want: u8,
    /// The wish as the person made it. Its `have` is filled by
    /// `shorts_request_asked`, not by the caller.
    #[serde(default)]
    pub wish: Option<ShortsWish>,
    /// The source time of every short the person has, the newest first.
    #[serde(default)]
    pub have: Vec<Span>,
    /// The id of the first short kept (D-928).
    pub first_id: u32,
}

/// The request for the part, and `map[i]`: the master's index of the request's sentence `i`.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct AskedRequest {
    pub request: ShortsRequest,
    pub map: Vec<SentenceIdx>,
}

/// Why a short that passed the validator is not in the list: counted for the note, never a text.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum LeftOut {
    /// Outside the length asked (steps 2 and 3).
    Length,
    /// On a place the person already has (step 4).
    Have,
}

/// What `validate_asked` keeps: the shorts with their ids, the drafted ones
/// the validator dropped (by their index in the answer), and one `LeftOut`
/// for each short left out for its length or its place.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct AskedShorts {
    pub shorts: Vec<ShortSpec>,
    pub dropped: Vec<DroppedShort>,
    pub left_out: Vec<LeftOut>,
}

/// D-925: today's request of the whole `master` (`shorts_request_of`), of
/// which only the part's sentences are kept, numbered from 0. So each
/// sentence's energy and pause are the whole video's, and `duration` stays
/// the whole video's. `map` leads each kept sentence back to the master's own
/// index, past the wordless sentences the builder leaves out. `want` is the
/// count asked; the wish's `have` is the kept sentences that lie in a place
/// of `asked.have`, one range a place, in its order, at most `WISH_HAVE_MAX`.
pub fn shorts_request_asked(
    master: &Transcript,
    profile: &SilenceProfile,
    asked: &Asked,
) -> AskedRequest {
    let whole = shorts_request_of(master, profile);
    let mut sentences = Vec::new();
    let mut map = Vec::new();
    for (sentence, index) in whole.sentences.into_iter().zip(spoken(master)) {
        let inside = asked
            .part
            .is_none_or(|p| p.start.get() <= index && index < p.end.get());
        if inside {
            sentences.push(sentence);
            map.push(SentenceIdx::new(index));
        }
    }
    let wish = asked.wish.clone().map(|mut wish| {
        wish.have = have_ranges(&sentences, &asked.have);
        wish
    });
    AskedRequest {
        request: ShortsRequest {
            duration: whole.duration,
            sentences,
            want: asked.want,
            wish,
        },
        map,
    }
}

/// The master's indexes of the sentences that hold a word, in order: the
/// ones `shorts_request_of` writes.
fn spoken(master: &Transcript) -> impl Iterator<Item = u32> + '_ {
    (0u32..)
        .zip(&master.sentences)
        .filter(|(_, s)| {
            let (a, b) = (s.words.start.get() as usize, s.words.end.get() as usize);
            master.words.get(a..b).is_some_and(|w| !w.is_empty())
        })
        .map(|(index, _)| index)
}

/// For each place of `have`, in its order: the run of `sentences` whose
/// middle lies inside it, as one range of the request's own numbering. A
/// place holding no sentence of the request, or the same run again, gives none.
fn have_ranges(sentences: &[ShortsSentence], have: &[Span]) -> Vec<SentenceRange> {
    let mut out: Vec<SentenceRange> = Vec::new();
    for place in have {
        let inside = |s: &ShortsSentence| {
            let middle = s.start.get() / 2 + s.end.get() / 2;
            place.start.get() <= middle && middle < place.end.get()
        };
        let held = || (0u32..).zip(sentences).filter(|(_, s)| inside(s));
        let (Some((first, _)), Some((last, _))) = (held().next(), held().last()) else {
            continue;
        };
        let range = SentenceRange {
            start: SentenceIdx::new(first),
            end: SentenceIdx::new(last.saturating_add(1)),
        };
        if !out.contains(&range) {
            out.push(range);
        }
        if out.len() >= WISH_HAVE_MAX {
            break;
        }
    }
    out
}

/// What is kept of `plan`, the answer to the request `shorts_request_asked`
/// made (§6.2, in its order). `t` is the master transcript, `profile` the
/// whole source's, `map` the request's.
///
/// 1. Every range moves through `map` into the master's indexes; a short with
///    a range `map` cannot carry is dropped as `OutsideTranscript`.
/// 2. `validate_shorts`, with the least 0 (so the rules never fill the list
///    up), at most `ASKED_MAX_SHORTS`, and the longest length the top of the
///    length asked: a short is lengthened to finish a thought only inside it.
/// 3. A short under the lower end of the length asked is left out
///    (`LeftOut::Length`, as are step 2's `TooShort` and `TooLong`).
/// 4. A short sharing more than `HAVE_SHARE_MAX_PERMILLE` of its time with a
///    place of `asked.have` is left out (`LeftOut::Have`).
/// 5. The first `asked.want` are kept.
/// 6. Their ids run from `asked.first_id`.
pub fn validate_asked(
    plan: ShortsPlan,
    map: &[SentenceIdx],
    t: &Transcript,
    profile: &SilenceProfile,
    asked: &Asked,
) -> Result<AskedShorts, ShortsRejected> {
    let wish = asked.wish.as_ref();
    let summary = wish.is_some_and(|w| w.kind == WishKind::Summary);
    let band = if summary {
        BAND_SUMMARY
    } else {
        kept_band(wish.and_then(|w| w.length.as_ref()))
    };
    let (format, source) = (plan.format, plan.source);

    // Step 1: the answer's sentences are the request's; the validator reads the master's.
    let mut carried: Vec<u32> = Vec::new();
    let mut drafts = Vec::new();
    let mut dropped = Vec::new();
    for (index, draft) in (0u32..).zip(plan.shorts) {
        match through(draft, map) {
            Some(draft) => {
                carried.push(index);
                drafts.push(draft);
            }
            None => dropped.push(DroppedShort {
                index,
                reason: DropShortReason::OutsideTranscript,
            }),
        }
    }

    // Step 2: today's validator, never topped up.
    let windows = u32::try_from(profile.rms_db_10ms.len()).unwrap_or(u32::MAX);
    let cfg = ShortsConfig {
        min_shorts: 0,
        max_shorts: ASKED_MAX_SHORTS,
        max_duration: band.longest,
        max_parts: if summary {
            SUMMARY_MAX_PARTS
        } else {
            MAX_DIRECTOR_PARTS
        },
        ..ShortsConfig::new(DurMs::new(windows.saturating_mul(PROFILE_WINDOW_MS)))
    };
    let checked = ShortsPlan {
        format,
        source,
        shorts: drafts,
    };
    let never = || ShortsPlan {
        format,
        source: PlanSource::Rules,
        shorts: Vec::new(),
    };
    let (mut shorts, theirs) = validate_shorts(checked, t, profile, &cfg, never)?;
    let mut left_out = Vec::new();
    for drop in theirs {
        if drop.reason == DropShortReason::TooShort || drop.reason == DropShortReason::TooLong {
            left_out.push(LeftOut::Length);
        }
        let index = usize::try_from(drop.index)
            .ok()
            .and_then(|i| carried.get(i));
        if let Some(index) = index {
            dropped.push(DroppedShort {
                index: *index,
                reason: drop.reason,
            });
        }
    }
    dropped.sort_by_key(|d| d.index);

    // Step 3: the lower end of the length asked.
    shorts.retain(|s| {
        let fits = s.assembly().duration() >= band.shortest;
        if !fits {
            left_out.push(LeftOut::Length);
        }
        fits
    });
    // Step 4: a place the person already has.
    shorts.retain(|s| {
        let owned = on_a_place(s, &asked.have);
        if owned {
            left_out.push(LeftOut::Have);
        }
        !owned
    });
    // Steps 5 and 6: the first `want`, with the ids after the highest stored one.
    shorts.truncate(usize::from(asked.want));
    let first = asked.first_id;
    let shorts = (0u32..)
        .zip(shorts)
        .map(|(k, s)| s.with_id(ShortId::new(first.saturating_add(k))))
        .collect();
    Ok(AskedShorts {
        shorts,
        dropped,
        left_out,
    })
}

/// `draft` with every part's range moved through `map`: the request's
/// sentences `a..b` are the master's `map[a]..=map[b - 1]`. `None` when
/// `map` does not hold one of a range's two ends. A range that names no
/// sentence is left as it is: the validator drops it as `Empty`.
fn through(draft: ShortDraft, map: &[SentenceIdx]) -> Option<ShortDraft> {
    let mut parts = Vec::with_capacity(draft.parts.len());
    for part in &draft.parts {
        let (a, b) = (part.sentences.start.get(), part.sentences.end.get());
        if a >= b {
            parts.push(part.clone());
            continue;
        }
        let start = map.get(usize::try_from(a).ok()?)?;
        let last = map.get(usize::try_from(b.checked_sub(1)?).ok()?)?;
        parts.push(PartDraft {
            sentences: SentenceRange {
                start: *start,
                end: SentenceIdx::new(last.get().checked_add(1)?),
            },
            role: part.role,
        });
    }
    Some(ShortDraft { parts, ..draft })
}

/// Step 4: `spec` shares more than `HAVE_SHARE_MAX_PERMILLE` of its own time
/// with one place of `have`.
fn on_a_place(spec: &ShortSpec, have: &[Span]) -> bool {
    let total = u64::from(spec.assembly().duration().get());
    have.iter().any(|place| {
        let shared: u64 = spec
            .assembly()
            .parts()
            .iter()
            .map(|part| {
                let from = part.src.start.get().max(place.start.get());
                let to = part.src.end.get().min(place.end.get());
                u64::from(to.saturating_sub(from))
            })
            .sum();
        shared * 1_000 > total * HAVE_SHARE_MAX_PERMILLE
    })
}

#[cfg(test)]
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
mod tests {
    use offcut_text::{RawWord, normalize_transcript};
    use offcut_types::{Label, PartRole, SHORTS_FORMAT, ShortStyle, TimeMs, WordIdx, WordRange};

    use super::*;

    /// A talk of `sentences` as said: words of 250 ms, 50 ms apart, 800 ms
    /// between sentences, starting 1 s in; each word sounds over its own time.
    fn talk(sentences: &[Vec<String>]) -> (Transcript, SilenceProfile) {
        let mut raw = Vec::new();
        let mut at = 1_000u32;
        for sentence in sentences {
            for (k, word) in sentence.iter().enumerate() {
                raw.push(RawWord {
                    text: word.clone(),
                    start_ms: at,
                    end_ms: at + 250,
                    confidence: 1.0,
                });
                at += 250 + if k + 1 == sentence.len() { 800 } else { 50 };
            }
        }
        let mut rms = vec![-90.0f32; ((at + 1_000) / 10) as usize];
        for w in &raw {
            for k in (w.start_ms / 10)..(w.end_ms / 10) {
                rms[k as usize] = -20.0;
            }
        }
        let t = normalize_transcript(raw, "test");
        assert_eq!(t.sentences.len(), sentences.len());
        (t, SilenceProfile { rms_db_10ms: rms })
    }

    /// A word of letters only, unique to `n`.
    fn token(n: u32) -> String {
        let mut out = String::from("w");
        let mut n = n;
        loop {
            out.push(char::from(b'a' + u8::try_from(n % 26).unwrap()));
            n /= 26;
            if n == 0 {
                return out;
            }
        }
    }

    /// Sentence `s`: ten words, 3.75 s with its pause; the last ends in a full
    /// stop unless `open`.
    fn sentence(s: u32, open: bool) -> Vec<String> {
        (0..10)
            .map(|k| {
                let word = token(s * 1000 + k);
                if k == 9 && !open {
                    format!("{word}.")
                } else {
                    word
                }
            })
            .collect()
    }

    /// `count` finished sentences, except the `open` ones.
    fn standard(count: u32, open: &[u32]) -> (Transcript, SilenceProfile) {
        let said: Vec<Vec<String>> = (0..count).map(|s| sentence(s, open.contains(&s))).collect();
        talk(&said)
    }

    fn range(start: u32, end: u32) -> SentenceRange {
        SentenceRange {
            start: SentenceIdx::new(start),
            end: SentenceIdx::new(end),
        }
    }

    fn parts(ranges: &[(u32, u32)]) -> ShortDraft {
        ShortDraft {
            title: Label::new("A title".to_owned()),
            style: ShortStyle::Story,
            parts: ranges
                .iter()
                .map(|(a, b)| PartDraft {
                    sentences: range(*a, *b),
                    role: PartRole::Body,
                })
                .collect(),
            why: Label::new("A clear point.".to_owned()),
        }
    }

    fn one(start: u32, end: u32) -> ShortDraft {
        parts(&[(start, end)])
    }

    fn answer(shorts: Vec<ShortDraft>) -> ShortsPlan {
        ShortsPlan {
            format: SHORTS_FORMAT,
            source: PlanSource::Model {
                provider: "deepseek".to_owned(),
                model: "test".to_owned(),
            },
            shorts,
        }
    }

    fn wish(length: Option<WishLength>) -> ShortsWish {
        ShortsWish {
            kind: WishKind::Moments,
            topic: None,
            text: None,
            length,
            have: Vec::new(),
        }
    }

    fn asked(want: u8, length: Option<WishLength>) -> Asked {
        Asked {
            part: None,
            want,
            wish: Some(wish(length)),
            have: Vec::new(),
            first_id: 0,
        }
    }

    fn identity(t: &Transcript) -> Vec<SentenceIdx> {
        (0u32..)
            .zip(&t.sentences)
            .map(|(i, _)| SentenceIdx::new(i))
            .collect()
    }

    fn kept(t: &Transcript, p: &SilenceProfile, shorts: Vec<ShortDraft>, a: &Asked) -> AskedShorts {
        validate_asked(answer(shorts), &identity(t), t, p, a).unwrap()
    }

    fn ranges_of(spec: &ShortSpec) -> Vec<(u32, u32)> {
        spec.ranges()
            .iter()
            .map(|r| (r.start.get(), r.end.get()))
            .collect()
    }

    fn span(start: u32, end: u32) -> Span {
        Span {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
        }
    }

    #[test]
    fn the_request_holds_only_the_part_and_map_leads_back() {
        let (t, profile) = standard(40, &[]);
        let whole = shorts_request_of(&t, &profile);
        let a = Asked {
            part: Some(range(10, 30)),
            ..asked(4, None)
        };
        let got = shorts_request_asked(&t, &profile, &a);
        assert_eq!(got.request.sentences.len(), 20);
        assert_eq!(got.map.first().map(|i| i.get()), Some(10));
        assert_eq!(got.map.last().map(|i| i.get()), Some(29));
        assert_eq!(got.request.sentences[..], whole.sentences[10..30]);
        // The video's length and each sentence's measures stay the whole video's.
        assert_eq!(got.request.duration, whole.duration);
        assert!(got.request.sentences[0].pause_before.get() > 0);
        assert_eq!(got.request.want, 4);
        assert_eq!(got.request.wish, Some(wish(None)));

        // No part: every sentence, each led to itself; no wish stays no wish.
        let all = Asked {
            wish: None,
            ..asked(8, None)
        };
        let got = shorts_request_asked(&t, &profile, &all);
        assert_eq!(got.request.sentences, whole.sentences);
        assert_eq!(got.map, identity(&t));
        assert_eq!(got.request.wish, None);
    }

    #[test]
    fn map_leads_back_past_a_sentence_with_no_word() {
        let (mut t, profile) = standard(12, &[]);
        // Sentence 4 loses its words: the builder leaves it out.
        let at = t.sentences[4].words.start;
        t.sentences[4].words = WordRange {
            start: at,
            end: WordIdx::new(at.get()),
        };
        let a = Asked {
            part: Some(range(2, 8)),
            ..asked(3, None)
        };
        let got = shorts_request_asked(&t, &profile, &a);
        let map: Vec<u32> = got.map.iter().map(|i| i.get()).collect();
        assert_eq!(map, [2, 3, 5, 6, 7]);
        assert_eq!(got.request.sentences.len(), 5);
        assert_eq!(
            got.request.sentences[2].start.get(),
            t.sentences[5].start_ms.get()
        );
        // The answer's sentences 1..4 are the master's 3..7.
        let moved = through(one(1, 4), &got.map).unwrap();
        assert_eq!(moved.parts[0].sentences, range(3, 7));
    }

    #[test]
    fn the_wish_have_is_the_parts_sentences_in_the_places_owned() {
        let (t, profile) = standard(40, &[]);
        let place =
            |a: usize, b: usize| span(t.sentences[a].start_ms.get(), t.sentences[b].end_ms.get());
        let a = Asked {
            part: Some(range(10, 30)),
            // The newest first; the second lies outside the part; the third is the first again.
            have: vec![place(20, 24), place(0, 5), place(20, 24), place(8, 12)],
            ..asked(4, None)
        };
        let got = shorts_request_asked(&t, &profile, &a);
        let have = got.request.wish.unwrap().have;
        // In the request's own numbering: master 20..=24 is 10..15; master 10..=12 is 0..3.
        assert_eq!(have, [range(10, 15), range(0, 3)]);

        let many: Vec<Span> = (0..40).map(|s| place(s, s)).collect();
        let all = Asked {
            have: many,
            ..asked(4, None)
        };
        let got = shorts_request_asked(&t, &profile, &all);
        assert_eq!(got.request.wish.unwrap().have.len(), 40);
        let (t, profile) = standard(70, &[]);
        let place = |s: usize| span(t.sentences[s].start_ms.get(), t.sentences[s].end_ms.get());
        let all = Asked {
            have: (0..70).map(place).collect(),
            ..asked(4, None)
        };
        let got = shorts_request_asked(&t, &profile, &all);
        assert_eq!(got.request.wish.unwrap().have.len(), WISH_HAVE_MAX);
    }

    #[test]
    fn step_1_a_range_the_map_cannot_carry_is_dropped_as_outside_the_transcript() {
        let (t, profile) = standard(40, &[]);
        let a = Asked {
            part: Some(range(10, 30)),
            ..asked(5, None)
        };
        let request = shorts_request_asked(&t, &profile, &a);
        // The request has 20 sentences: 18..22 names two it does not hold.
        let plan = answer(vec![one(0, 6), one(18, 22), one(8, 14)]);
        let got = validate_asked(plan, &request.map, &t, &profile, &a).unwrap();
        assert_eq!(
            got.dropped,
            [DroppedShort {
                index: 1,
                reason: DropShortReason::OutsideTranscript
            }]
        );
        assert!(got.left_out.is_empty());
        // The kept ones are the master's sentences, inside the part.
        assert_eq!(ranges_of(&got.shorts[0]), [(10, 16)]);
        assert_eq!(ranges_of(&got.shorts[1]), [(18, 24)]);
    }

    #[test]
    fn step_2_the_validators_drops_keep_their_index_in_the_answer_and_a_wrong_format_is_refused() {
        let (t, profile) = standard(40, &[]);
        let a = Asked {
            part: Some(range(10, 30)),
            ..asked(5, None)
        };
        let request = shorts_request_asked(&t, &profile, &a);
        // 0: cannot be carried. 1: one sentence, too short. 2: kept. 3: shares all of 2's time.
        let plan = answer(vec![one(25, 30), one(0, 1), one(2, 8), one(2, 8)]);
        let got = validate_asked(plan, &request.map, &t, &profile, &a).unwrap();
        assert_eq!(
            got.dropped,
            [
                DroppedShort {
                    index: 0,
                    reason: DropShortReason::OutsideTranscript
                },
                DroppedShort {
                    index: 1,
                    reason: DropShortReason::TooShort
                },
                DroppedShort {
                    index: 3,
                    reason: DropShortReason::SharedTooMuch
                },
            ]
        );
        assert_eq!(got.left_out, [LeftOut::Length]);
        assert_eq!(got.shorts.len(), 1);

        let mut wrong = answer(vec![one(2, 8)]);
        wrong.format = SHORTS_FORMAT + 1;
        assert_eq!(
            validate_asked(wrong, &request.map, &t, &profile, &a),
            Err(ShortsRejected::Format {
                found: SHORTS_FORMAT + 1
            })
        );
    }

    #[test]
    fn no_top_up_an_empty_answer_and_one_kept_short_stay_as_they_are() {
        let (t, profile) = standard(60, &[]);
        let a = asked(8, None);
        let none = kept(&t, &profile, vec![], &a);
        assert_eq!(
            none,
            AskedShorts {
                shorts: vec![],
                dropped: vec![],
                left_out: vec![]
            }
        );
        let single = kept(&t, &profile, vec![one(0, 6)], &a);
        assert_eq!(single.shorts.len(), 1);
        assert!(matches!(
            single.shorts[0].source(),
            PlanSource::Model { .. }
        ));
    }

    #[test]
    fn steps_2_and_3_the_count_left_out_for_length_holds_the_validators_drops_too() {
        let (t, profile) = standard(60, &[]);
        // 3.75 s a sentence: 11 s is under today's least, 22 s under the band, 33 s inside, 78 s over.
        let a = asked(8, Some(WishLength::From30To60));
        let plan = vec![one(0, 3), one(10, 16), one(20, 29), one(30, 51)];
        let got = kept(&t, &profile, plan, &a);
        assert_eq!(ranges_of(&got.shorts[0]), [(20, 29)]);
        assert_eq!(got.shorts.len(), 1);
        assert_eq!(
            got.dropped,
            [
                DroppedShort {
                    index: 0,
                    reason: DropShortReason::TooShort
                },
                DroppedShort {
                    index: 3,
                    reason: DropShortReason::TooLong
                },
            ]
        );
        assert_eq!(
            got.left_out,
            [LeftOut::Length, LeftOut::Length, LeftOut::Length]
        );
        // With no length asked the 22 s short and the 78 s one are kept, as today.
        let any = kept(
            &t,
            &profile,
            vec![one(10, 16), one(30, 51)],
            &asked(8, None),
        );
        assert_eq!(any.shorts.len(), 2);
        assert!(any.left_out.is_empty());
    }

    #[test]
    fn a_short_lengthened_inside_the_length_asked_is_kept_and_one_that_would_pass_it_stays_as_it_was()
     {
        // 3.75 s a sentence. Sentence 6 leaves its thought open; 7 finishes it.
        let (t, profile) = standard(40, &[6]);
        let under = asked(8, Some(WishLength::Under30));
        // 0..7 is about 25.5 s: one more sentence is about 29 s, under 33 s.
        let got = kept(&t, &profile, vec![one(0, 7)], &under);
        assert_eq!(ranges_of(&got.shorts[0]), [(0, 8)]);
        assert!(got.shorts[0].assembly().duration() <= BAND_UNDER_30.longest);

        // Sentences 6 to 8 open, 9 finishes: 0..10 would be about 37 s, over the top.
        let (t, profile) = standard(40, &[6, 7, 8]);
        let got = kept(&t, &profile, vec![one(0, 7)], &under);
        assert_eq!(ranges_of(&got.shorts[0]), [(0, 7)]);
        assert!(got.left_out.is_empty() && got.dropped.is_empty());
        // The same answer with no length asked is lengthened: the cap is the length asked.
        let got = kept(&t, &profile, vec![one(0, 7)], &asked(8, None));
        assert_eq!(ranges_of(&got.shorts[0]), [(0, 10)]);
    }

    #[test]
    fn each_row_of_the_length_asked_at_both_edges() {
        let band = |length| kept_band(Some(&length));
        let ms = |b: Band| (b.shortest.get(), b.longest.get());
        assert_eq!(ms(kept_band(None)), (15_000, 90_000));
        assert_eq!(ms(band(WishLength::Under30)), (15_000, 33_000));
        assert_eq!(ms(band(WishLength::From30To60)), (27_000, 66_000));
        assert_eq!(ms(band(WishLength::From60To90)), (54_000, 90_000));
        assert_eq!(
            ms(band(WishLength::About { seconds: 45 })),
            (36_000, 54_000)
        );
        // N less and plus a fifth, inside 15 to 90 s.
        assert_eq!(
            ms(band(WishLength::About { seconds: 15 })),
            (15_000, 18_000)
        );
        assert_eq!(
            ms(band(WishLength::About { seconds: 90 })),
            (72_000, 90_000)
        );
        assert_eq!(
            ms(band(WishLength::About { seconds: 80 })),
            (64_000, 90_000)
        );

        // Both ends are inside. One short, measured, then asked for "about" its
        // own length a second each way: the lower end is step 3's, the upper step 2's.
        let (t, profile) = standard(60, &[]);
        let total = kept(&t, &profile, vec![one(0, 12)], &asked(8, None)).shorts[0]
            .assembly()
            .duration()
            .get();
        assert!((44_000..46_000).contains(&total), "{total}");
        let about = |seconds: u32| {
            asked(
                8,
                Some(WishLength::About {
                    seconds: u8::try_from(seconds).unwrap(),
                }),
            )
        };
        // "About N" keeps it from N = total / 1.2, rounded up, to N = total / 0.8, rounded down.
        let (least, most) = (total.div_ceil(1_200), total / 800);
        for seconds in [least, 45, most] {
            let got = kept(&t, &profile, vec![one(0, 12)], &about(seconds));
            assert_eq!(got.shorts.len(), 1, "about {seconds}");
        }
        // One second less: the short is over the top, the validator's drop (step 2).
        let over = kept(&t, &profile, vec![one(0, 12)], &about(least - 1));
        assert!(over.shorts.is_empty());
        assert_eq!(over.dropped[0].reason, DropShortReason::TooLong);
        assert_eq!(over.left_out, [LeftOut::Length]);
        // One second more: under the lower end, step 3.
        let under = kept(&t, &profile, vec![one(0, 12)], &about(most + 1));
        assert!(under.shorts.is_empty() && under.dropped.is_empty());
        assert_eq!(under.left_out, [LeftOut::Length]);
    }

    #[test]
    fn step_4_a_short_on_a_place_already_owned_is_left_out() {
        let (t, profile) = standard(60, &[]);
        let all = kept(&t, &profile, vec![one(0, 6), one(20, 26)], &asked(8, None));
        let first = all.shorts[0].assembly().parts()[0].src;
        let (start, len) = (first.start.get(), first.len().get());
        let owning = |have: Vec<Span>| Asked {
            have,
            ..asked(8, None)
        };
        // The person has exactly the first short's place.
        let got = kept(
            &t,
            &profile,
            vec![one(0, 6), one(20, 26)],
            &owning(vec![span(start, start + len)]),
        );
        assert_eq!(ranges_of(&got.shorts[0]), [(20, 26)]);
        assert_eq!(got.shorts.len(), 1);
        assert_eq!(got.left_out, [LeftOut::Have]);
        assert!(got.dropped.is_empty());
        // Exactly a fifth shared is kept; one millisecond more is left out.
        let fifth = len / 5;
        let at = kept(
            &t,
            &profile,
            vec![one(0, 6)],
            &owning(vec![span(0, start + fifth)]),
        );
        assert_eq!(at.shorts.len(), 1);
        let more = kept(
            &t,
            &profile,
            vec![one(0, 6)],
            &owning(vec![span(0, start + fifth + 1)]),
        );
        assert_eq!(more.left_out, [LeftOut::Have]);
        // Two places, each under a fifth: each is one the person has, not their sum.
        let two = owning(vec![
            span(0, start + fifth),
            span(start + len - fifth, start + len),
        ]);
        assert_eq!(kept(&t, &profile, vec![one(0, 6)], &two).shorts.len(), 1);
    }

    #[test]
    fn steps_5_and_6_the_first_want_are_kept_with_ids_from_first_id() {
        let (t, profile) = standard(60, &[]);
        let plan = || {
            vec![
                one(0, 6),
                one(10, 16),
                one(20, 26),
                one(30, 36),
                one(40, 46),
            ]
        };
        let a = Asked {
            first_id: 12,
            ..asked(3, None)
        };
        let got = kept(&t, &profile, plan(), &a);
        let ids: Vec<u32> = got.shorts.iter().map(|s| s.id().get()).collect();
        assert_eq!(ids, [12, 13, 14]);
        assert_eq!(ranges_of(&got.shorts[2]), [(20, 26)]);
        assert!(got.dropped.is_empty() && got.left_out.is_empty());
        // What was left out before the count does not use a place of it.
        let first = got.shorts[0].assembly().parts()[0].src;
        let a = Asked {
            first_id: 12,
            have: vec![span(first.start.get(), first.end.get())],
            ..asked(3, None)
        };
        let got = kept(&t, &profile, plan(), &a);
        let ids: Vec<u32> = got.shorts.iter().map(|s| s.id().get()).collect();
        assert_eq!(ids, [12, 13, 14]);
        assert_eq!(ranges_of(&got.shorts[0]), [(10, 16)]);
        assert_eq!(got.left_out, [LeftOut::Have]);
    }

    #[test]
    fn the_rules_batch_no_wish_no_part_and_a_summary_of_six_parts() {
        let (t, profile) = standard(60, &[]);
        // No wish: today's limits, the places owned, the ids.
        let first = kept(&t, &profile, vec![one(0, 6)], &asked(8, None)).shorts[0]
            .assembly()
            .parts()[0]
            .src;
        let a = Asked {
            part: None,
            want: 10,
            wish: None,
            have: vec![span(first.start.get(), first.end.get())],
            first_id: 5,
        };
        let got = kept(&t, &profile, vec![one(0, 6), one(10, 16)], &a);
        assert_eq!(got.shorts.len(), 1);
        assert_eq!(got.shorts[0].id().get(), 5);
        assert_eq!(got.left_out, [LeftOut::Have]);

        // Six parts: a moment has at most four, a summary six.
        let six = || parts(&[(0, 3), (5, 8), (10, 13), (15, 18), (20, 23), (25, 28)]);
        let moments = kept(&t, &profile, vec![six()], &asked(8, None));
        assert_eq!(moments.dropped[0].reason, DropShortReason::TooManyParts);
        let got = kept(&t, &profile, vec![six()], &summary(None));
        assert_eq!(got.shorts.len(), 1);
        assert_eq!(got.shorts[0].assembly().parts().len(), 6);
        // Seven parts are too many for a summary too.
        let seven = parts(&[
            (0, 3),
            (5, 8),
            (10, 13),
            (15, 18),
            (20, 23),
            (25, 28),
            (30, 33),
        ]);
        let got = kept(&t, &profile, vec![seven], &summary(None));
        assert!(got.shorts.is_empty());
        assert_eq!(got.dropped[0].reason, DropShortReason::TooManyParts);
    }

    /// A wish of the kind `summary` for one short.
    fn summary(length: Option<WishLength>) -> Asked {
        Asked {
            wish: Some(ShortsWish {
                kind: WishKind::Summary,
                ..wish(length)
            }),
            ..asked(1, None)
        }
    }

    #[test]
    fn a_summary_is_kept_from_45_to_90_seconds_whatever_length_the_wish_names() {
        assert_eq!(BAND_SUMMARY.shortest.get(), 45_000);
        assert_eq!(BAND_SUMMARY.longest.get(), 90_000);
        let (t, profile) = standard(60, &[]);
        let seconds = |got: &AskedShorts| got.shorts[0].assembly().duration().get() / 1000;

        // Eleven sentences are about 41 s: a moment of that length is kept, a summary is left out.
        let short = || parts(&[(0, 4), (10, 14), (20, 23)]);
        let moments = kept(&t, &profile, vec![short()], &asked(1, None));
        assert!((38..45).contains(&seconds(&moments)));
        let got = kept(&t, &profile, vec![short()], &summary(None));
        assert!(got.shorts.is_empty());
        assert_eq!(got.left_out, [LeftOut::Length]);

        // Thirteen sentences are inside the band.
        let inside = || parts(&[(0, 5), (10, 14), (20, 24)]);
        let got = kept(&t, &profile, vec![inside()], &summary(None));
        assert_eq!(got.shorts.len(), 1);
        assert!((45..=90).contains(&seconds(&got)));

        // The band is the summary's own: "Under 30 s" in the wish neither drops it nor keeps a short one.
        let under = summary(Some(WishLength::Under30));
        assert_eq!(kept(&t, &profile, vec![inside()], &under).shorts.len(), 1);
        assert!(kept(&t, &profile, vec![short()], &under).shorts.is_empty());
        let brief = parts(&[(0, 3), (10, 13)]);
        assert!(kept(&t, &profile, vec![brief], &under).shorts.is_empty());

        // Over 90 s it is dropped by the validator, as every short is.
        let long = parts(&[(0, 9), (10, 19), (20, 29)]);
        let got = kept(&t, &profile, vec![long], &summary(None));
        assert!(got.shorts.is_empty());
        assert_eq!(got.left_out, [LeftOut::Length]);

        // And the first `want` is kept: a summary is one short.
        let two = vec![inside(), parts(&[(30, 35), (40, 44), (50, 54)])];
        assert_eq!(kept(&t, &profile, two, &summary(None)).shorts.len(), 1);
    }

    #[test]
    fn asked_reads_the_pages_object() {
        let a: Asked = serde_json::from_str(r#"{"want":4,"first_id":7}"#).unwrap();
        assert_eq!(
            a,
            Asked {
                part: None,
                want: 4,
                wish: None,
                have: vec![],
                first_id: 7
            }
        );
        let full = r#"{"part":{"start":3,"end":9},"want":2,"wish":{"kind":"moments","topic":"a topic"},
            "have":[{"start":1000,"end":2000}],"first_id":0}"#;
        let a: Asked = serde_json::from_str(full).unwrap();
        assert_eq!(a.part, Some(range(3, 9)));
        assert_eq!(a.have, [span(1_000, 2_000)]);
        assert_eq!(
            serde_json::to_string(&[LeftOut::Length, LeftOut::Have]).unwrap(),
            r#"["length","have"]"#
        );
    }
}
