//! (V6.9) The rules of a pick (v6.9implementation §6.2, §8.4, D-931, D-932):
//! picked words become a short's spec, or a reason why not. A hand-picked
//! short starts and ends on any word; its edges are placed by the sound, as
//! a part's are, and then held between the middles of the words they stand
//! between, so the short's words are exactly the picked ones. No request
//! leaves the device. Deterministic.

use offcut_types::{
    Assembly, DurMs, MAX_SHORT_DURATION, MIN_SHORT_DURATION, Part, PartRole, Sentence, SentenceIdx,
    SentenceRange, ShortId, ShortSpec, SilenceProfile, SourceMs, SourceSpan, Transcript, Word,
    WordIdx, WordRange,
};
use serde::{Deserialize, Serialize};

use crate::part_edges::last_part_span;
use crate::shorts::spec_from_pick;

/// §8.4: a pick lasts at least this long by its word times.
pub const PICK_MIN: DurMs = MIN_SHORT_DURATION;
/// §8.4: and at most this long.
pub const PICK_MAX: DurMs = MAX_SHORT_DURATION;
/// §8.4: a pick holds at least this many words.
pub const PICK_MIN_WORDS: usize = 5;

/// What the person picked: words of the master (half-open), a title if they
/// typed one, and the id the short takes (D-928).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Pick {
    pub words: WordRange,
    #[serde(default)]
    pub title: Option<String>,
    pub id: u32,
}

/// Why a pick makes no short. The picker shows it; never a text here.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PickRefused {
    /// Under `PICK_MIN` by the word times.
    TooShort,
    /// Over `PICK_MAX` by the word times.
    TooLong,
    /// Fewer than `PICK_MIN_WORDS` words.
    TooFewWords,
    /// The words are not in the transcript, or no span can be placed there.
    Outside,
}

/// The middle of a word: the rebase keeps a word in the part that holds it.
fn middle(w: &Word) -> u32 {
    let sum = u64::from(w.start_ms.get()) + u64::from(w.end_ms.get());
    u32::try_from(sum / 2).unwrap_or(u32::MAX)
}

/// The short of `pick` on `t` (the master transcript, on source time), with
/// `profile` the whole source's and `source` its length. In this order:
///
/// 1. The pick grows by a neighbour whose middle is the same millisecond as
///    the edge word's: the rebase could not tell the two apart.
/// 2. `PICK_MIN` to `PICK_MAX` and `PICK_MIN_WORDS` are checked on the word
///    times (the last word's end less the first word's start: the number the
///    picker shows).
/// 3. The edges are placed by the sound: `last_part_span` on a copy of the
///    transcript that keeps the whole word list and has one sentence, the
///    picked words. Each is then held between the middles of the two words
///    it stands between, the end at most `source`.
/// 4. A placed span over `PICK_MAX` is pulled in at both ends until it fits;
///    one under `PICK_MIN` is set to the word times. So a pick that passed
///    step 2 is never refused for its length. Step 3's hold is applied once
///    more: it changes nothing unless a word time lies past a neighbour's
///    middle, and then the words win.
pub fn pick_short(
    t: &Transcript,
    pick: &Pick,
    profile: &SilenceProfile,
    source: DurMs,
) -> Result<ShortSpec, PickRefused> {
    let (mut a, end) = (
        pick.words.start.get() as usize,
        pick.words.end.get() as usize,
    );
    let mut b = end.checked_sub(1).ok_or(PickRefused::Outside)?;
    if a > b || b >= t.words.len() {
        return Err(PickRefused::Outside);
    }
    let word = |i: usize| t.words.get(i).ok_or(PickRefused::Outside);
    // Step 1.
    while a > 0 && middle(word(a - 1)?) == middle(word(a)?) {
        a -= 1;
    }
    while b + 1 < t.words.len() && middle(word(b + 1)?) == middle(word(b)?) {
        b += 1;
    }
    let (first, last) = (word(a)?, word(b)?);
    // Step 2.
    let (said_from, said_to) = (first.start_ms.get(), last.end_ms.get());
    let said = said_to.saturating_sub(said_from);
    if said < PICK_MIN.get() {
        return Err(PickRefused::TooShort);
    }
    if said > PICK_MAX.get() {
        return Err(PickRefused::TooLong);
    }
    if b - a + 1 < PICK_MIN_WORDS {
        return Err(PickRefused::TooFewWords);
    }
    // Step 3.
    let (first_idx, past_idx) = (
        u32::try_from(a).map_err(|_| PickRefused::Outside)?,
        u32::try_from(b + 1).map_err(|_| PickRefused::Outside)?,
    );
    let copy = Transcript {
        words: t.words.clone(),
        sentences: vec![Sentence {
            words: WordRange {
                start: WordIdx::new(first_idx),
                end: WordIdx::new(past_idx),
            },
            start_ms: first.start_ms,
            end_ms: last.end_ms,
        }],
        numbers: t.numbers.clone(),
        model_version: t.model_version.clone(),
    };
    let one = SentenceRange {
        start: SentenceIdx::new(0),
        end: SentenceIdx::new(1),
    };
    let placed = last_part_span(one, &copy, profile).ok_or(PickRefused::Outside)?;
    let start_low = match a.checked_sub(1) {
        Some(before) => middle(word(before)?).saturating_add(1),
        None => 0,
    };
    let end_high = match t.words.get(b + 1) {
        Some(after) => middle(after).min(source.get()),
        None => source.get(),
    };
    let (start_high, end_low) = (middle(first), middle(last).saturating_add(1));
    let between = |start: u32, end: u32| {
        (
            start.max(start_low).min(start_high),
            end.min(end_high).max(end_low),
        )
    };
    let (start, end) = between(placed.start.get(), placed.end.get());
    // Step 4.
    let (start, end) = held(start, end, said_from, said_to);
    let (start, end) = between(start, end);
    let src = SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end),
    };
    let assembly = Assembly::from_parts(
        vec![Part {
            src,
            role: PartRole::Body,
        }],
        source,
    )
    .map_err(|_| PickRefused::Outside)?;
    let range = covering(t, first_idx, past_idx).ok_or(PickRefused::Outside)?;
    let said: Vec<&Word> = t.words.get(a..=b).unwrap_or_default().iter().collect();
    Ok(spec_from_pick(
        ShortId::new(pick.id),
        pick.title.as_deref(),
        &said,
        assembly,
        range,
    ))
}

/// Step 4: the span `start..end` held to `PICK_MIN` and `PICK_MAX`, given the
/// word times `said_from..said_to` (which lie inside both). Over the longest:
/// each end moves toward its word time, the start by half of what is over
/// where it has that much, the end by the rest. Under the shortest: the word
/// times.
fn held(start: u32, end: u32, said_from: u32, said_to: u32) -> (u32, u32) {
    let len = end.saturating_sub(start);
    if len < PICK_MIN.get() {
        return (said_from, said_to);
    }
    let over = len.saturating_sub(PICK_MAX.get());
    if over == 0 {
        return (start, end);
    }
    let lead = said_from.saturating_sub(start);
    let tail = end.saturating_sub(said_to);
    let from_start = lead.min(over.div_ceil(2));
    let from_end = tail.min(over - from_start);
    let from_start = from_start + (lead - from_start).min(over - from_start - from_end);
    (start + from_start, end - from_end)
}

/// The sentences of `t` that hold the words `first..past`: what a pick's
/// `ranges` is. It is not used to find the words; its readers count parts.
fn covering(t: &Transcript, first: u32, past: u32) -> Option<SentenceRange> {
    let holds = |s: &Sentence, w: u32| s.words.start.get() <= w && w < s.words.end.get();
    let last = past.checked_sub(1)?;
    let from = t.sentences.iter().position(|s| holds(s, first))?;
    let to = t.sentences.iter().position(|s| holds(s, last))?;
    Some(SentenceRange {
        start: SentenceIdx::new(u32::try_from(from).ok()?),
        end: SentenceIdx::new(u32::try_from(to).ok()?.checked_add(1)?),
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
    use offcut_text::rebase_transcript;
    use offcut_types::{Confidence, PlanSource, ShortStyle, TimeMs};

    use super::*;

    /// A talk from word times: word `i` is `w{i}` (every eighth ends its
    /// sentence), sounding (-20 dB) over its own time and quiet (-90 dB)
    /// elsewhere; the source ends 1 s after the last word.
    fn talk(times: &[(u32, u32)]) -> (Transcript, SilenceProfile, DurMs) {
        let words: Vec<Word> = times
            .iter()
            .enumerate()
            .map(|(i, (start, end))| Word {
                text: if i % 8 == 7 {
                    format!("w{i}.")
                } else {
                    format!("w{i}")
                },
                start_ms: TimeMs::new(*start),
                end_ms: TimeMs::new(*end),
                confidence: Confidence::new(1.0).unwrap(),
            })
            .collect();
        let count = u32::try_from(words.len()).unwrap();
        let sentences = (0..count)
            .step_by(8)
            .map(|first| {
                let past = (first + 8).min(count);
                Sentence {
                    words: WordRange {
                        start: WordIdx::new(first),
                        end: WordIdx::new(past),
                    },
                    start_ms: words[first as usize].start_ms,
                    end_ms: words[past as usize - 1].end_ms,
                }
            })
            .collect();
        let duration = times.last().unwrap().1 + 1_000;
        let mut rms = vec![-90.0f32; (duration / 10) as usize];
        for (start, end) in times {
            for k in (start / 10)..(end.div_ceil(10)) {
                rms[k as usize] = -20.0;
            }
        }
        let t = Transcript {
            words,
            sentences,
            numbers: vec![],
            model_version: "test".into(),
        };
        (t, SilenceProfile { rms_db_10ms: rms }, DurMs::new(duration))
    }

    /// `count` words of 240 ms, 60 ms apart, from 1 s in.
    fn steady(count: u32) -> Vec<(u32, u32)> {
        (0..count)
            .map(|i| (1_000 + i * 300, 1_240 + i * 300))
            .collect()
    }

    fn pick(first: u32, past: u32) -> Pick {
        Pick {
            words: WordRange {
                start: WordIdx::new(first),
                end: WordIdx::new(past),
            },
            title: None,
            id: 7,
        }
    }

    /// The words the made short holds after the rebase, as the page reads them.
    fn heard(t: &Transcript, spec: &ShortSpec) -> Vec<String> {
        rebase_transcript(t, spec.assembly())
            .words
            .iter()
            .map(|w| w.text.clone())
            .collect()
    }

    fn texts(t: &Transcript, first: usize, past: usize) -> Vec<String> {
        t.words[first..past]
            .iter()
            .map(|w| w.text.clone())
            .collect()
    }

    /// Makes the pick `first..past` of `times` and checks that the short holds exactly those words.
    fn exact(times: &[(u32, u32)], first: u32, past: u32) -> ShortSpec {
        let (t, profile, source) = talk(times);
        let spec = pick_short(&t, &pick(first, past), &profile, source).unwrap();
        assert_eq!(heard(&t, &spec), texts(&t, first as usize, past as usize));
        let part = spec.assembly().parts()[0].src;
        assert!(part.end.get() <= source.get());
        spec
    }

    #[test]
    fn a_pick_from_the_middle_of_a_sentence_to_the_middle_of_another_keeps_exactly_those_words() {
        // Words 12..=83: from the fifth word of the second sentence to the fourth of the eleventh.
        let spec = exact(&steady(200), 12, 84);
        assert_eq!(spec.id().get(), 7);
        assert_eq!(spec.assembly().parts().len(), 1);
        assert_eq!(spec.assembly().parts()[0].role, PartRole::Body);
        assert_eq!(spec.style(), ShortStyle::Story);
        assert_eq!(spec.why().as_str(), "");
        assert_eq!(*spec.source(), PlanSource::Rules);
        // The sentences that cover the words: 1 to 10.
        let r = spec.ranges()[0];
        assert_eq!((r.start.get(), r.end.get()), (1, 11));
        // The title is the first words, as the rules make one.
        assert!(spec.title().as_str().starts_with("w12 w13 w14"));
        assert!(spec.title().as_str().chars().count() <= 60);
    }

    #[test]
    fn a_typed_title_stands_and_one_with_an_unspoken_number_or_too_long_is_the_first_words() {
        let (t, profile, source) = talk(&steady(200));
        let typed = |title: &str| Pick {
            title: Some(title.to_owned()),
            ..pick(12, 84)
        };
        let made = |p: &Pick| pick_short(&t, p, &profile, source).unwrap();
        assert_eq!(
            made(&typed("My own title")).title().as_str(),
            "My own title"
        );
        assert!(
            made(&typed("The 5 rules"))
                .title()
                .as_str()
                .starts_with("w12")
        );
        assert!(
            made(&typed(&"x".repeat(61)))
                .title()
                .as_str()
                .starts_with("w12")
        );
        assert!(made(&typed("  ")).title().as_str().starts_with("w12"));
    }

    #[test]
    fn touching_words_keep_exactly_the_picked_ones() {
        // No quiet between any two words: each ends where the next starts.
        let times: Vec<(u32, u32)> = (0..200)
            .map(|i| (1_000 + i * 300, 1_300 + i * 300))
            .collect();
        exact(&times, 12, 84);
    }

    #[test]
    fn words_that_overlap_by_200_ms_keep_exactly_the_picked_ones() {
        // The recogniser's words overlap their neighbours by 200 ms, also at both edges of the pick.
        let times: Vec<(u32, u32)> = (0..200)
            .map(|i| (1_000 + i * 300, 1_500 + i * 300))
            .collect();
        exact(&times, 12, 84);
    }

    #[test]
    fn a_one_letter_word_at_each_edge_is_kept() {
        let mut times = steady(200);
        // Words 12 and 83 last 40 ms.
        times[12].1 = times[12].0 + 40;
        times[83].1 = times[83].0 + 40;
        exact(&times, 12, 84);
    }

    #[test]
    fn the_sources_first_word_and_its_last_are_kept() {
        let times = steady(100);
        let first = exact(&times, 0, 60);
        assert!(first.assembly().parts()[0].src.start.get() <= 1_120);
        let last = exact(&times, 40, 100);
        let (_, _, source) = talk(&times);
        assert!(last.assembly().parts()[0].src.end.get() <= source.get());
    }

    #[test]
    fn a_word_of_zero_length_whose_middle_is_a_neighbours_makes_the_pick_grow() {
        let mut times = steady(200);
        // Word 11 has no length and sits on the middle of word 12; word 84 on the middle of 83.
        let m12 = (times[12].0 + times[12].1) / 2;
        times[11] = (m12, m12);
        let m83 = (times[83].0 + times[83].1) / 2;
        times[84] = (m83, m83);
        let (t, profile, source) = talk(&times);
        let spec = pick_short(&t, &pick(12, 84), &profile, source).unwrap();
        // The pick grew by both neighbours: the short holds words 11..=84.
        assert_eq!(heard(&t, &spec), texts(&t, 11, 85));
    }

    #[test]
    fn the_end_never_passes_the_sources_length() {
        let (t, profile, _) = talk(&steady(100));
        // The source ends inside the quiet 100 ms after the last word.
        let last_end = t.words[99].end_ms.get();
        let source = DurMs::new(last_end + 100);
        let short = SilenceProfile {
            rms_db_10ms: profile.rms_db_10ms[..(source.get() / 10) as usize].to_vec(),
        };
        let spec = pick_short(&t, &pick(40, 100), &short, source).unwrap();
        assert!(spec.assembly().parts()[0].src.end.get() <= source.get());
        assert_eq!(heard(&t, &spec), texts(&t, 40, 100));
    }

    #[test]
    fn a_pick_of_89_9_s_by_its_words_is_made_and_its_span_is_at_most_90_s() {
        // 300 words: 299 x 300 + 240 = 89,940 ms by the word times.
        let (t, profile, source) = talk(&steady(400));
        let said = t.words[309].end_ms.get() - t.words[10].start_ms.get();
        assert_eq!(said, 89_940);
        let spec = pick_short(&t, &pick(10, 310), &profile, source).unwrap();
        // The sound places it at 3,945 to 93,995 ms, 50 ms over: 25 ms come off each end.
        let part = spec.assembly().parts()[0].src;
        assert_eq!((part.start.get(), part.end.get()), (3_970, 93_970));
        assert_eq!(spec.assembly().duration(), PICK_MAX);
        assert_eq!(heard(&t, &spec), texts(&t, 10, 310));
        // One word more is over 90 s by the word times.
        assert_eq!(
            pick_short(&t, &pick(10, 311), &profile, source),
            Err(PickRefused::TooLong)
        );
    }

    #[test]
    fn a_pick_of_15_0_s_by_its_words_is_made_and_its_span_is_at_least_15_s() {
        // 50 words: 49 x 300 + 240 = 14,940 ms; the last one made 60 ms longer: 15,000.
        let mut times = steady(200);
        times[59].1 += 60;
        // The first word's sound starts 200 ms after its recogniser time and
        // the last word's ends 100 ms before: the sound places a span under 15 s.
        let (t, mut profile, source) = talk(&times);
        for k in (times[10].0 / 10)..(times[10].0 / 10 + 20) {
            profile.rms_db_10ms[k as usize] = -90.0;
        }
        for k in (times[59].1 / 10 - 10)..(times[59].1 / 10) {
            profile.rms_db_10ms[k as usize] = -90.0;
        }
        let said = t.words[59].end_ms.get() - t.words[10].start_ms.get();
        assert_eq!(said, 15_000);
        let spec = pick_short(&t, &pick(10, 60), &profile, source).unwrap();
        // Placed at 4,075 to 18,995 ms (14,920): set to the word times.
        let part = spec.assembly().parts()[0].src;
        assert_eq!((part.start.get(), part.end.get()), (4_000, 19_000));
        assert_eq!(spec.assembly().duration(), PICK_MIN);
        assert_eq!(heard(&t, &spec), texts(&t, 10, 60));
    }

    #[test]
    fn a_placed_span_is_held_to_the_length_the_word_times_passed() {
        // Inside 15 to 90 s: as placed.
        assert_eq!(held(1_000, 31_000, 1_100, 30_800), (1_000, 31_000));
        // 600 ms over: 300 from each end.
        assert_eq!(held(10_000, 100_600, 10_400, 100_300), (10_300, 100_300));
        // The start has only 100 ms to give: the end gives the rest.
        assert_eq!(held(10_000, 100_600, 10_100, 100_000), (10_100, 100_100));
        // The start lies after its word's time: all from the end.
        assert_eq!(held(10_050, 100_250, 10_000, 99_990), (10_050, 100_050));
        // Under 15 s: the word times.
        assert_eq!(held(10_120, 25_010, 10_000, 25_000), (10_000, 25_000));
    }

    #[test]
    fn each_refusal_once() {
        let (t, profile, source) = talk(&steady(400));
        let refused = |p: Pick| pick_short(&t, &p, &profile, source).unwrap_err();
        // 49 words: 14,640 ms.
        assert_eq!(refused(pick(10, 59)), PickRefused::TooShort);
        assert_eq!(refused(pick(10, 311)), PickRefused::TooLong);
        assert_eq!(refused(pick(10, 500)), PickRefused::Outside);
        assert_eq!(refused(pick(10, 10)), PickRefused::Outside);
        assert_eq!(refused(pick(20, 10)), PickRefused::Outside);
        // No profile: no span can be placed.
        let none = SilenceProfile {
            rms_db_10ms: vec![],
        };
        assert_eq!(
            pick_short(&t, &pick(10, 100), &none, source),
            Err(PickRefused::Outside)
        );
        // Four words that last 20 s.
        let slow: Vec<(u32, u32)> = (0..40)
            .map(|i| (1_000 + i * 6_000, 6_000 + i * 6_000))
            .collect();
        let (t, profile, source) = talk(&slow);
        assert_eq!(
            pick_short(&t, &pick(8, 12), &profile, source),
            Err(PickRefused::TooFewWords)
        );
        assert!(pick_short(&t, &pick(8, 13), &profile, source).is_ok());
        assert_eq!(
            serde_json::to_string(&PickRefused::TooFewWords).unwrap(),
            r#""too_few_words""#
        );
        let read: Pick = serde_json::from_str(r#"{"words":{"start":3,"end":9},"id":4}"#).unwrap();
        assert_eq!(
            read,
            Pick {
                id: 4,
                ..pick(3, 9)
            }
        );
    }
}
