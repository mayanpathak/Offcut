//! (V6.4) `validate_shorts`: one case per rule S-1 to S-10 and S-6b (TS §45.5,
//! v6.4implementation §8.3, D-575, D-578, D-597), the stitched, hook-first,
//! touching, overlapping and repeated-passage cases, and the properties of
//! every kept short.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/talk.rs"]
mod talk;

use offcut_plan::{ShortsConfig, ShortsRejected, validate_shorts};
use offcut_text::rebase_transcript;
use offcut_types::{
    DropShortReason, DroppedShort, DurMs, Label, PartDraft, PartRole, PlanSource, SHORTS_FORMAT,
    SentenceRange, ShortDraft, ShortSpec, ShortStyle, ShortsPlan,
};
use proptest::prelude::*;
use talk::{Pace, Talk, plain, range, talk, talk_at, token, words_in};

fn model() -> PlanSource {
    PlanSource::Model {
        provider: "deepseek".to_owned(),
        model: "test".to_owned(),
    }
}

fn draft(title: &str, parts: &[(SentenceRange, PartRole)]) -> ShortDraft {
    ShortDraft {
        title: Label::new(title.to_owned()),
        style: ShortStyle::Story,
        parts: parts
            .iter()
            .map(|(sentences, role)| PartDraft {
                sentences: *sentences,
                role: *role,
            })
            .collect(),
        why: Label::new("A clear point.".to_owned()),
    }
}

/// A one-part short of sentences `start..end`.
fn one(start: u32, end: u32) -> ShortDraft {
    draft("A title", &[(range(start, end), PartRole::Body)])
}

fn plan(shorts: Vec<ShortDraft>) -> ShortsPlan {
    ShortsPlan {
        format: SHORTS_FORMAT,
        source: model(),
        shorts,
    }
}

fn none() -> ShortsPlan {
    ShortsPlan {
        format: SHORTS_FORMAT,
        source: PlanSource::Rules,
        shorts: Vec::new(),
    }
}

/// The config of `talk`, with no top-up needed (min 1).
fn cfg(talk: &Talk) -> ShortsConfig {
    ShortsConfig {
        min_shorts: 1,
        ..ShortsConfig::new(talk.duration)
    }
}

fn run(talk: &Talk, p: ShortsPlan, cfg: &ShortsConfig) -> (Vec<ShortSpec>, Vec<DroppedShort>) {
    validate_shorts(p, &talk.t, &talk.profile, cfg, none).unwrap()
}

fn drop_of(talk: &Talk, d: ShortDraft) -> DropShortReason {
    let (kept, dropped) = run(talk, plan(vec![d]), &cfg(talk));
    assert!(kept.is_empty(), "kept {kept:?}");
    assert_eq!(dropped.len(), 1);
    dropped[0].reason
}

/// 60 sentences of 10 words: 3.35 s a sentence.
fn standard() -> Talk {
    talk(&plain(60, 10))
}

#[test]
fn s1_another_format_rejects_the_whole_plan() {
    let talk = standard();
    let mut p = plan(vec![one(0, 6)]);
    p.format = SHORTS_FORMAT + 1;
    let got = validate_shorts(p, &talk.t, &talk.profile, &cfg(&talk), none);
    assert_eq!(
        got,
        Err(ShortsRejected::Format {
            found: SHORTS_FORMAT + 1
        })
    );
}

#[test]
fn s2_a_range_outside_the_transcript_or_no_part_is_dropped() {
    let talk = standard();
    assert_eq!(
        drop_of(&talk, one(56, 61)),
        DropShortReason::OutsideTranscript
    );
    assert_eq!(
        drop_of(&talk, draft("No parts", &[])),
        DropShortReason::Empty
    );
    // A range built in Rust (its fields are public) can be empty; reading refuses one.
    assert_eq!(drop_of(&talk, one(5, 5)), DropShortReason::Empty);
}

#[test]
fn s3_a_kept_short_holds_exactly_its_sentences_words() {
    let talk = standard();
    let (kept, _) = run(&talk, plan(vec![one(10, 16)]), &cfg(&talk));
    let spec = &kept[0];
    let rebased = rebase_transcript(&talk.t, spec.assembly());
    let got: Vec<String> = rebased.words.iter().map(|w| w.text.clone()).collect();
    assert_eq!(got, words_in(&talk.t, range(10, 16)));
}

#[test]
fn s4_durations_and_parts_are_measured_on_the_part_spans() {
    let talk = standard();
    // Two sentences: about 6.6 s.
    assert_eq!(drop_of(&talk, one(0, 2)), DropShortReason::TooShort);
    // Thirty sentences: about 100 s.
    assert_eq!(drop_of(&talk, one(0, 30)), DropShortReason::TooLong);
    let five: Vec<(SentenceRange, PartRole)> = (0..5)
        .map(|k| (range(k * 4, k * 4 + 2), PartRole::Body))
        .collect();
    assert_eq!(
        drop_of(&talk, draft("Five", &five)),
        DropShortReason::TooManyParts
    );
    // Five sentences (about 16.6 s by their spans; not the first, which starts at 0) pass at 15 s.
    let (kept, _) = run(&talk, plan(vec![one(1, 6)]), &cfg(&talk));
    let total = kept[0].assembly().duration().get();
    assert!((15_000..=17_000).contains(&total), "{total}");
}

#[test]
fn s5_parts_of_one_short_sharing_a_sentence_are_dropped() {
    let talk = standard();
    let d = draft(
        "Overlap",
        &[
            (range(10, 14), PartRole::Setup),
            (range(12, 16), PartRole::Payoff),
        ],
    );
    assert_eq!(drop_of(&talk, d), DropShortReason::Overlap);
}

#[test]
fn s5_touching_parts_are_kept_and_meet_without_overlap() {
    let talk = standard();
    let d = draft(
        "Touching",
        &[
            (range(10, 13), PartRole::Setup),
            (range(13, 16), PartRole::Payoff),
        ],
    );
    let (kept, dropped) = run(&talk, plan(vec![d]), &cfg(&talk));
    assert!(dropped.is_empty());
    let parts = kept[0].assembly().parts();
    assert!(parts[0].src.end <= parts[1].src.start);
}

#[test]
fn s6_a_later_short_sharing_over_a_fifth_of_its_time_is_dropped() {
    let talk = standard();
    // Two of six sentences shared: a third.
    let (kept, dropped) = run(&talk, plan(vec![one(10, 16), one(14, 20)]), &cfg(&talk));
    assert_eq!(kept.len(), 1);
    assert_eq!(
        dropped,
        vec![DroppedShort {
            index: 1,
            reason: DropShortReason::SharedTooMuch
        }]
    );
    // One of six: about a sixth, kept.
    let (kept, dropped) = run(&talk, plan(vec![one(10, 16), one(15, 21)]), &cfg(&talk));
    assert_eq!((kept.len(), dropped.len()), (2, 0));
}

/// 60 sentences where 40..46 say 10..16 again, with fillers, other case and
/// other punctuation.
fn repeated() -> Talk {
    let mut sentences = plain(60, 10);
    for k in 0..6 {
        let mut again: Vec<String> = sentences[10 + k]
            .iter()
            .map(|w| w.to_uppercase() + ",")
            .collect();
        again.insert(0, "Um".to_owned());
        again.insert(3, "basically".to_owned());
        sentences[40 + k] = again;
    }
    talk(&sentences)
}

#[test]
fn s6b_the_same_passage_said_again_later_is_a_duplicate() {
    let talk = repeated();
    let (kept, dropped) = run(&talk, plan(vec![one(10, 16), one(40, 46)]), &cfg(&talk));
    assert_eq!(kept.len(), 1);
    assert_eq!(kept[0].ranges(), &[range(10, 16)]);
    assert_eq!(
        dropped,
        vec![DroppedShort {
            index: 1,
            reason: DropShortReason::Duplicate
        }]
    );
    // Half the passage again (3 of 6 sentences shared, 30 of 90 words): kept.
    let (kept, _) = run(&talk, plan(vec![one(10, 16), one(43, 49)]), &cfg(&talk));
    assert_eq!(kept.len(), 2);
}

#[test]
fn s7_a_title_with_an_unspoken_number_or_too_long_is_replaced_never_dropped() {
    let mut sentences = plain(60, 10);
    sentences[10][2] = "3".to_owned();
    let talk = talk(&sentences);
    let first: Vec<String> = words_in(&talk.t, range(20, 26));
    let titled =
        |title: &str, start: u32| draft(title, &[(range(start, start + 6), PartRole::Body)]);
    let p = plan(vec![
        titled("The 3 ways", 10),
        titled("The 7 ways", 20),
        titled(&"long ".repeat(13), 30),
        titled("  ", 40),
    ]);
    let (kept, dropped) = run(&talk, p, &cfg(&talk));
    assert!(dropped.is_empty());
    assert_eq!(kept.len(), 4);
    assert_eq!(kept[0].title().as_str(), "The 3 ways");
    let replaced = kept[1].title().as_str();
    assert!(replaced.chars().count() <= 60);
    assert!(first.join(" ").starts_with(replaced), "{replaced}");
    assert!(replaced.starts_with(&first[0]));
    for spec in &kept[2..] {
        assert!(spec.title().as_str().starts_with(&token(0)[..1]));
        assert!(spec.title().as_str().chars().count() <= 60);
    }
}

#[test]
fn s8_a_short_of_too_few_words_is_dropped() {
    // Slow words: 4 a sentence, 1 s each; 5 sentences last over 15 s with 20 words.
    let pace = Pace {
        word: 900,
        gap: 100,
        pause: 600,
    };
    let talk = talk_at(&plain(20, 4), pace);
    assert_eq!(drop_of(&talk, one(0, 5)), DropShortReason::TooFewWords);
}

#[test]
fn s9_eleven_shorts_keep_the_first_ten() {
    let talk = talk(&plain(70, 10));
    let shorts = (0..11).map(|k| one(k * 6, k * 6 + 6)).collect();
    let (kept, dropped) = run(&talk, plan(shorts), &ShortsConfig::new(talk.duration));
    assert_eq!(kept.len(), 10);
    assert_eq!(
        dropped,
        vec![DroppedShort {
            index: 10,
            reason: DropShortReason::OverLimit
        }]
    );
    let ids: Vec<u32> = kept.iter().map(|s| s.id().get()).collect();
    assert_eq!(ids, (0..10).collect::<Vec<u32>>());
}

#[test]
fn s10_fewer_than_three_are_topped_up_from_the_rules_marked_as_theirs() {
    let talk = repeated();
    let rules = ShortsPlan {
        format: SHORTS_FORMAT,
        source: PlanSource::Rules,
        // A duplicate of the kept short, one too short, then two good ones.
        shorts: vec![
            one(40, 46),
            one(0, 2),
            one(20, 26),
            one(30, 36),
            one(50, 56),
        ],
    };
    let cfg = ShortsConfig::new(talk.duration);
    let got = validate_shorts(
        plan(vec![one(10, 16)]),
        &talk.t,
        &talk.profile,
        &cfg,
        || rules,
    );
    let (kept, dropped) = got.unwrap();
    assert!(dropped.is_empty());
    let sources: Vec<(SentenceRange, bool)> = kept
        .iter()
        .map(|s| (s.ranges()[0], *s.source() == PlanSource::Rules))
        .collect();
    assert_eq!(
        sources,
        vec![
            (range(10, 16), false),
            (range(20, 26), true),
            (range(30, 36), true)
        ]
    );
}

#[test]
fn s10_three_kept_shorts_never_ask_the_rules() {
    let talk = standard();
    let p = plan(vec![one(0, 6), one(10, 16), one(20, 26)]);
    let cfg = ShortsConfig::new(talk.duration);
    let got = validate_shorts(p, &talk.t, &talk.profile, &cfg, || {
        panic!("the rules were asked")
    });
    assert_eq!(got.unwrap().0.len(), 3);
}

#[test]
fn an_assembly_from_parts_refuses_is_dropped_as_assembly() {
    let talk = standard();
    // The config allows 200 s; `Assembly::from_parts` refuses over 90 s.
    let wide = ShortsConfig {
        max_duration: DurMs::new(200_000),
        ..cfg(&talk)
    };
    let (kept, dropped) = run(&talk, plan(vec![one(0, 30)]), &wide);
    assert!(kept.is_empty());
    assert_eq!(dropped[0].reason, DropShortReason::Assembly);
}

#[test]
fn a_stitched_short_claim_at_3_min_proof_at_8_min_is_kept() {
    let talk = talk(&plain(160, 10));
    // Sentence 54 starts near 3:00 and sentence 144 near 8:02.
    let start = |s: usize| talk.t.sentences[s].start_ms.get();
    assert!((175_000..185_000).contains(&start(54)), "{}", start(54));
    assert!((475_000..490_000).contains(&start(144)), "{}", start(144));
    let d = draft(
        "Claim and proof",
        &[
            (range(54, 57), PartRole::Setup),
            (range(144, 147), PartRole::Payoff),
        ],
    );
    let (kept, dropped) = run(&talk, plan(vec![d]), &cfg(&talk));
    assert!(dropped.is_empty());
    let parts = kept[0].assembly().parts();
    assert_eq!(parts.len(), 2);
    assert!(parts[1].src.start.get() > parts[0].src.end.get() + 280_000);
}

#[test]
fn a_hook_moved_first_is_kept_in_play_order() {
    let talk = standard();
    let d = draft(
        "Hook first",
        &[
            (range(26, 27), PartRole::Hook),
            (range(20, 26), PartRole::Body),
        ],
    );
    let (kept, dropped) = run(&talk, plan(vec![d]), &cfg(&talk));
    assert!(dropped.is_empty());
    let parts = kept[0].assembly().parts();
    assert_eq!(parts[0].role, PartRole::Hook);
    // The hook follows the body in the source and the two meet, never overlap.
    assert!(parts[0].src.start >= parts[1].src.end);
    let rebased = rebase_transcript(&talk.t, kept[0].assembly());
    let got: Vec<String> = rebased.words.iter().map(|w| w.text.clone()).collect();
    let mut want = words_in(&talk.t, range(26, 27));
    want.extend(words_in(&talk.t, range(20, 26)));
    assert_eq!(got, want);
}

// ── Properties ──────────────────────────────────────────────────────────────

fn talk_strategy() -> impl Strategy<Value = (Vec<u32>, u32, u32, u32)> {
    (
        prop::collection::vec(3u32..15, 30..70),
        150u32..400,
        30u32..120,
        300u32..900,
    )
}

fn plan_strategy() -> impl Strategy<Value = Vec<Vec<(u32, u32)>>> {
    prop::collection::vec(prop::collection::vec((0u32..70, 1u32..9), 1..6), 0..13)
}

fn shared_ms(a: &ShortSpec, b: &ShortSpec) -> u64 {
    let mut shared = 0u64;
    for x in a.assembly().parts() {
        for y in b.assembly().parts() {
            let s = x.src.start.get().max(y.src.start.get());
            let e = x.src.end.get().min(y.src.end.get());
            shared += u64::from(e.saturating_sub(s));
        }
    }
    shared
}

fn word_set(t: &offcut_types::Transcript, spec: &ShortSpec) -> std::collections::BTreeSet<String> {
    let fillers = offcut_detect::config::FILLERS;
    spec.ranges()
        .iter()
        .flat_map(|r| words_in(t, *r))
        .map(|w| {
            w.chars()
                .filter(|c| c.is_alphanumeric())
                .flat_map(char::to_lowercase)
                .collect::<String>()
        })
        .filter(|w| !w.is_empty() && !fillers.contains(&w.as_str()))
        .collect()
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 48, ..ProptestConfig::default() })]

    #[test]
    fn every_kept_short_is_whole_sentences_in_the_gaps_within_limits_and_distinct(
        (lengths, word, gap, pause) in talk_strategy(),
        drafts in plan_strategy(),
    ) {
        let sentences: Vec<Vec<String>> = (0u32..)
            .zip(&lengths)
            .map(|(s, n)| (0..*n).map(|k| token(s * 100 + k)).collect())
            .collect();
        let talk = talk_at(&sentences, Pace { word, gap, pause });
        let count = talk.t.sentences.len() as u32;
        let shorts = drafts
            .iter()
            .map(|parts| {
                let parts: Vec<(SentenceRange, PartRole)> = parts
                    .iter()
                    .map(|(start, len)| (range(*start % count, (*start % count + len).min(count + 1)), PartRole::Body))
                    .filter(|(r, _)| r.start < r.end)
                    .collect();
                draft("Title", &parts)
            })
            .collect();
        let cfg = ShortsConfig::new(talk.duration);
        let (kept, dropped) = validate_shorts(plan(shorts), &talk.t, &talk.profile, &cfg, none).unwrap();
        prop_assert_eq!(kept.len() + dropped.len(), drafts.len());
        prop_assert!(kept.len() <= 10);
        for spec in &kept {
            let parts = spec.assembly().parts();
            prop_assert!(parts.len() <= 4);
            let total = spec.assembly().duration().get();
            prop_assert!((15_000..=90_000).contains(&total));
            let mut words = Vec::new();
            for (r, part) in spec.ranges().iter().zip(parts) {
                let first = talk.t.sentences[r.start.get() as usize].words.start.get() as usize;
                let last = talk.t.sentences[r.end.get() as usize - 1].words.end.get() as usize - 1;
                // Inside the gaps: never in a word of the part's neighbours, never cutting its own.
                prop_assert!(part.src.start.get() <= talk.t.words[first].start_ms.get());
                prop_assert!(part.src.end.get() >= talk.t.words[last].end_ms.get());
                if first > 0 {
                    prop_assert!(part.src.start.get() >= talk.t.words[first - 1].end_ms.get());
                }
                if let Some(next) = talk.t.words.get(last + 1) {
                    prop_assert!(part.src.end.get() <= next.start_ms.get());
                }
                prop_assert!(part.src.end.get() <= talk.duration.get());
                words.extend(words_in(&talk.t, *r));
            }
            prop_assert!(words.len() >= 25);
            // Whole sentences: the short's own transcript holds exactly its words.
            let rebased = rebase_transcript(&talk.t, spec.assembly());
            let got: Vec<String> = rebased.words.iter().map(|w| w.text.clone()).collect();
            prop_assert_eq!(got, words);
        }
        for (i, a) in kept.iter().enumerate() {
            for b in kept.iter().skip(i + 1) {
                let shorter = u64::from(a.assembly().duration().get().min(b.assembly().duration().get()));
                prop_assert!(shared_ms(a, b) * 1000 <= 200 * shorter);
                let (wa, wb) = (word_set(&talk.t, a), word_set(&talk.t, b));
                let both = wa.intersection(&wb).count() as u64;
                let either = wa.union(&wb).count() as u64;
                prop_assert!(both * 1000 < 600 * either);
            }
        }
    }
}

// D-608 (QT4): endings that finish the thought, and the last part's tail.

/// Sentence `s`: nine unique words, then `last` as said (its punctuation, or none).
fn said(s: u32, last: &str) -> Vec<String> {
    (0..9)
        .map(|k| token(s * 1000 + k))
        .chain([last.to_owned()])
        .collect()
}

/// Sentence `s` ending in a full stop.
fn stop(s: u32) -> Vec<String> {
    said(s, &format!("{}.", token(s * 1000 + 9)))
}

/// Sentence `s` ending on a word with no punctuation.
fn open(s: u32) -> Vec<String> {
    said(s, &token(s * 1000 + 9))
}

/// A talk of `sentences` taken as said (no stop added): words of 250 ms,
/// 50 ms apart; 800 ms between sentences, so one with no stop still ends.
fn spoken(sentences: &[Vec<String>]) -> Talk {
    spoken_with(sentences, |_| 50)
}

/// `spoken`, with `gap(text)` ms after each word that does not end a sentence.
fn spoken_with(sentences: &[Vec<String>], gap: impl Fn(&str) -> u32) -> Talk {
    let mut raw = Vec::new();
    let mut at = 1_000u32;
    for sentence in sentences {
        for (k, word) in sentence.iter().enumerate() {
            raw.push(offcut_text::RawWord {
                text: word.clone(),
                start_ms: at,
                end_ms: at + 250,
                confidence: 1.0,
            });
            at += 250
                + if k + 1 == sentence.len() {
                    800
                } else {
                    gap(word)
                };
        }
    }
    let duration = at + 1_000;
    let mut rms = vec![-90.0f32; (duration / 10) as usize];
    for w in &raw {
        for k in (w.start_ms / 10)..(w.end_ms / 10) {
            rms[k as usize] = -20.0;
        }
    }
    Talk {
        t: offcut_text::normalize_transcript(raw, "test"),
        profile: offcut_types::SilenceProfile { rms_db_10ms: rms },
        duration: DurMs::new(duration),
    }
}

/// `count` sentences ending in full stops, except those `changed` gives.
fn talk_with(count: u32, changed: &[(u32, Vec<String>)]) -> Talk {
    let sentences: Vec<Vec<String>> = (0..count)
        .map(|s| {
            changed
                .iter()
                .find(|(i, _)| *i == s)
                .map_or_else(|| stop(s), |(_, v)| v.clone())
        })
        .collect();
    let talk = spoken(&sentences);
    assert_eq!(talk.t.sentences.len(), count as usize);
    talk
}

fn ranges_of(spec: &ShortSpec) -> Vec<(u32, u32)> {
    spec.ranges()
        .iter()
        .map(|r| (r.start.get(), r.end.get()))
        .collect()
}

#[test]
fn d608_a_last_sentence_ending_on_a_connective_is_lengthened_to_a_finished_one() {
    let talk = talk_with(30, &[(5, said(5, "so."))]);
    let (kept, _) = run(&talk, plan(vec![one(0, 6)]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(0, 7)]);
}

#[test]
fn d608_a_last_sentence_with_no_stop_is_lengthened_by_whole_sentences() {
    let talk = talk_with(30, &[(5, open(5)), (6, open(6))]);
    let (kept, _) = run(&talk, plan(vec![one(0, 6)]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(0, 8)]);
    // A short that finishes its thought is kept as drafted.
    let (kept, _) = run(&talk, plan(vec![one(10, 16)]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(10, 16)]);
}

#[test]
fn d608_a_trailing_question_takes_the_next_sentence_its_answer() {
    let mut answer = stop(6);
    answer[0] = "Yes,".to_owned();
    let talk = talk_with(30, &[(5, said(5, "right?")), (6, answer)]);
    let (kept, _) = run(&talk, plan(vec![one(0, 6)]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(0, 7)]);
    let rebased = rebase_transcript(&talk.t, kept[0].assembly());
    assert!(rebased.words.iter().any(|w| w.text == "Yes,"));
}

#[test]
fn d608_a_question_not_answered_by_the_next_sentence_is_kept_as_its_payoff() {
    // The speaker's own rhetorical question, then a new topic: kept as drafted.
    let talk = talk_with(30, &[(5, said(5, "hero?"))]);
    let (kept, _) = run(&talk, plan(vec![one(0, 6)]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(0, 6)]);
    // "That's right." answers it.
    let mut reply = stop(6);
    reply[0] = "That's".to_owned();
    reply[1] = "right".to_owned();
    let talk = talk_with(30, &[(5, said(5, "right?")), (6, reply)]);
    let (kept, _) = run(&talk, plan(vec![one(0, 6)]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(0, 7)]);
}

#[test]
fn d608_a_short_that_cannot_finish_within_finish_max_is_kept_as_it_was() {
    // Sentences 5 to 39 never finish: 75 s is reached first.
    let changed: Vec<(u32, Vec<String>)> = (5..40).map(|s| (s, open(s))).collect();
    let talk = talk_with(40, &changed);
    let (kept, dropped) = run(&talk, plan(vec![one(0, 6)]), &cfg(&talk));
    assert!(dropped.is_empty(), "{dropped:?}");
    assert_eq!(ranges_of(&kept[0]), [(0, 6)]);
    assert!(kept[0].assembly().duration() <= offcut_plan::FINISH_MAX);
    // Close enough to finish inside it: lengthened.
    let changed: Vec<(u32, Vec<String>)> = (5..10).map(|s| (s, open(s))).collect();
    let talk = talk_with(40, &changed);
    let (kept, _) = run(&talk, plan(vec![one(0, 6)]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(0, 11)]);
}

#[test]
fn d608_the_lengthening_never_enters_another_kept_short() {
    let talk = talk_with(30, &[(6, open(6)), (7, open(7))]);
    // Alone, sentences 2..7 finish at sentence 8.
    let (kept, _) = run(&talk, plan(vec![one(2, 7)]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(2, 9)]);
    // After a kept short starting at sentence 8, it stays as it was.
    let (kept, dropped) = run(&talk, plan(vec![one(8, 14), one(2, 7)]), &cfg(&talk));
    assert!(dropped.is_empty(), "{dropped:?}");
    assert_eq!(ranges_of(&kept[0]), [(8, 14)]);
    assert_eq!(ranges_of(&kept[1]), [(2, 7)]);
}

#[test]
fn d608_only_the_last_part_in_play_order_is_lengthened() {
    let talk = talk_with(30, &[(6, open(6))]);
    let hook_first = draft(
        "Hook first",
        &[
            (range(12, 14), PartRole::Hook),
            (range(2, 7), PartRole::Body),
        ],
    );
    let (kept, _) = run(&talk, plan(vec![hook_first]), &cfg(&talk));
    assert_eq!(ranges_of(&kept[0]), [(12, 14), (2, 8)]);
}

/// The end of the last word of sentence `s`, and the start of the next word.
fn around_end(talk: &Talk, s: u32) -> (u32, Option<u32>) {
    let last = talk.t.sentences[s as usize].words.end.get() as usize - 1;
    (
        talk.t.words[last].end_ms.get(),
        talk.t.words.get(last + 1).map(|w| w.start_ms.get()),
    )
}

#[test]
fn d608_the_last_part_ends_250_ms_after_its_last_word_the_others_keep_part_tail() {
    let talk = standard();
    let two = draft(
        "Two",
        &[
            (range(2, 5), PartRole::Body),
            (range(10, 13), PartRole::Body),
        ],
    );
    let (kept, _) = run(&talk, plan(vec![two]), &cfg(&talk));
    let parts = kept[0].assembly().parts();
    let (first_word_end, _) = around_end(&talk, 4);
    let (last_word_end, _) = around_end(&talk, 12);
    let first_tail = parts[0].src.end.get() - first_word_end;
    let last_tail = parts[1].src.end.get() - last_word_end;
    assert!(first_tail <= offcut_types::PART_TAIL.get(), "{first_tail}");
    assert!(
        (240..=260).contains(&last_tail),
        "the last part's tail is {last_tail} ms"
    );
}

#[test]
fn d608_the_last_tail_stops_clear_of_the_next_word_and_never_shortens() {
    // Sentences 200 ms apart: no room for 250 ms.
    let tight = talk_at(
        &plain(20, 10),
        Pace {
            word: 250,
            gap: 50,
            pause: 200,
        },
    );
    for s in 0..18 {
        let r = range(s, s + 2);
        let own = offcut_plan::part_span(r, &tight.t, &tight.profile).unwrap();
        let last = offcut_plan::last_part_span(r, &tight.t, &tight.profile).unwrap();
        let (_, next) = around_end(&tight, s + 1);
        assert_eq!(last.start, own.start);
        assert!(last.end >= own.end, "{r:?}");
        // 30 ms clear of the next word, unless `part_span`'s own end was closer.
        let clear = next.unwrap() - 30;
        assert!(
            last.end.get() <= own.end.get().max(clear),
            "{r:?}: {last:?}"
        );
    }
    // The source's last sentence: 250 ms after it, inside the source.
    let talk = standard();
    let last = offcut_plan::last_part_span(range(55, 60), &talk.t, &talk.profile).unwrap();
    let (word_end, next) = around_end(&talk, 59);
    assert_eq!(next, None);
    assert!(
        (240..=260).contains(&(last.end.get() - word_end)),
        "{last:?}"
    );
}

// D-609 (QT5): a leading connective trimmed at the hook.

/// 30 sentences ending in full stops; sentence 2 opens on `opener`, which is
/// followed by `gap` ms of quiet (the other words by 50 ms).
fn opening(opener: &str, gap: u32) -> Talk {
    let sentences: Vec<Vec<String>> = (0..30)
        .map(|s| {
            let mut words = stop(s);
            if s == 2 {
                words[0] = opener.to_owned();
            }
            words
        })
        .collect();
    let opener = opener.to_owned();
    spoken_with(&sentences, move |w| if w == opener { gap } else { 50 })
}

/// The short of sentences 2..8 with an empty title (S-7 gives its first words).
fn from_two(talk: &Talk) -> ShortSpec {
    let (kept, _) = run(
        talk,
        plan(vec![draft("", &[(range(2, 8), PartRole::Hook)])]),
        &cfg(talk),
    );
    kept.into_iter().next().unwrap()
}

fn first_heard(talk: &Talk, spec: &ShortSpec) -> String {
    rebase_transcript(&talk.t, spec.assembly()).words[0]
        .text
        .clone()
}

#[test]
fn d609_a_leading_and_with_a_clean_edge_starts_at_the_next_word() {
    let talk = opening("And", 200);
    let spec = from_two(&talk);
    let and = &talk.t.words[talk.t.sentences[2].words.start.get() as usize];
    let next = &talk.t.words[talk.t.sentences[2].words.start.get() as usize + 1];
    let start = spec.assembly().parts()[0].src.start.get();
    assert!(
        start >= and.end_ms.get() + 30 && start + 30 <= next.start_ms.get(),
        "{start}"
    );
    // The sentences stay whole (S-3); the captions and the title start at the next word.
    assert_eq!(ranges_of(&spec), [(2, 8)]);
    assert_eq!(first_heard(&talk, &spec), next.text);
    assert!(
        spec.title().as_str().starts_with(next.text.as_str()),
        "{:?}",
        spec.title()
    );
    // "But", "So", "Because" and "Also" likewise.
    for opener in ["But", "So,", "because", "Also"] {
        let talk = opening(opener, 200);
        assert_ne!(first_heard(&talk, &from_two(&talk)), opener);
    }
}

#[test]
fn d609_a_connective_whose_sound_touches_the_next_word_is_kept() {
    for gap in [0, 40] {
        let talk = opening("But", gap);
        let spec = from_two(&talk);
        let own = offcut_plan::part_span(range(2, 8), &talk.t, &talk.profile).unwrap();
        assert_eq!(spec.assembly().parts()[0].src.start, own.start, "gap {gap}");
        assert_eq!(first_heard(&talk, &spec), "But");
        assert!(spec.title().as_str().starts_with("But"));
    }
}

#[test]
fn d609_a_word_outside_the_list_or_a_later_part_is_kept() {
    let talk = opening("Then", 200);
    assert_eq!(first_heard(&talk, &from_two(&talk)), "Then");
    // Only the first part in play order is trimmed.
    let talk = opening("And", 200);
    let hook_first = draft(
        "Hook first",
        &[
            (range(12, 14), PartRole::Hook),
            (range(2, 7), PartRole::Body),
        ],
    );
    let (kept, _) = run(&talk, plan(vec![hook_first]), &cfg(&talk));
    let rebased = rebase_transcript(&talk.t, kept[0].assembly());
    assert!(rebased.words.iter().any(|w| w.text == "And"));
}
