//! (V6.4) `shorts_from_rules` (TS §45.6, v6.4implementation §8.4, D-576):
//! `long_12min.mp4`'s fake transcript gives distinct passages only (S-6b),
//! planted lists and numbers are picked, ties go to the earlier start, the
//! same input gives the same plan, and every short passes `validate_shorts`.
//! V6.4 (P253b): runs start and end where a sentence really ends.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/talk.rs"]
mod talk;

use std::collections::{BTreeMap, BTreeSet};
use std::path::PathBuf;

use offcut_detect::{DetectorConfig, detect};
use offcut_plan::{
    RULES_MAX_SHORTS, RULES_WHY, ShortsConfig, rules_top_up, shorts_from_rules, validate_shorts,
};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    DetectedEvent, DurMs, EventKind, PlanSource, Prosody, SHORTS_FORMAT, SentenceRange, ShortStyle,
    ShortsPlan, SilenceProfile, Transcript, WordProsody,
};
use talk::{Talk, plain, talk, words_in};

/// `long_12min.mp4`'s loop length and where the portrait clip starts in the
/// reference clip (`web/tests-e2e/helpers/long-windows.ts`).
const LOOP_MS: u32 = 79_517;
const CUT_AT_MS: u32 = 960;
const LONG_MS: u32 = 720_000;

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// The fake transcription of `long_12min.mp4`: the reference clip's real
/// Groq answer (its words within the 60 s clip) in each of nine loops, at
/// `n × 79.517 s + 0.960 s + t`; the profile sounds over the words.
fn long_12min() -> Talk {
    let path = root().join("web/tests-e2e/fixtures/cloud/speech_60s_portrait.json");
    let answer: serde_json::Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    let words: Vec<(String, u32, u32)> = answer["words"]
        .as_array()
        .unwrap()
        .iter()
        .map(|w| {
            (
                w["text"].as_str().unwrap().to_owned(),
                w["start_ms"].as_u64().unwrap() as u32,
                w["end_ms"].as_u64().unwrap() as u32,
            )
        })
        .filter(|(_, _, end)| *end <= 60_000)
        .collect();
    let mut raw = Vec::new();
    for n in 0..9 {
        for (text, s, e) in &words {
            let at = n * LOOP_MS + CUT_AT_MS;
            raw.push(RawWord {
                text: text.clone(),
                start_ms: at + s,
                end_ms: at + e,
                confidence: 1.0,
            });
        }
    }
    let mut rms = vec![-90.0f32; (LONG_MS / 10) as usize];
    for w in &raw {
        for k in (w.start_ms / 10)..(w.end_ms / 10) {
            rms[k as usize] = -20.0;
        }
    }
    Talk {
        t: normalize_transcript(raw, "groq:test"),
        profile: SilenceProfile { rms_db_10ms: rms },
        duration: DurMs::new(LONG_MS),
    }
}

/// The detector's events with a neutral `Prosody` (D-576 as read).
fn events_of(t: &Transcript) -> Vec<DetectedEvent> {
    let p = Prosody {
        per_word: vec![
            WordProsody {
                energy_z: 0.0,
                pitch_z: 0.0
            };
            t.words.len()
        ],
    };
    detect(t, &p, &BTreeMap::new(), &DetectorConfig::default())
}

fn words(t: &Transcript, r: SentenceRange) -> BTreeSet<String> {
    let fillers = offcut_detect::config::FILLERS;
    words_in(t, r)
        .iter()
        .map(|w| {
            w.chars()
                .filter(|c| c.is_alphanumeric())
                .flat_map(char::to_lowercase)
                .collect::<String>()
        })
        .filter(|w| !w.is_empty() && !fillers.contains(&w.as_str()))
        .collect()
}

fn jaccard_permille(a: &BTreeSet<String>, b: &BTreeSet<String>) -> u64 {
    let both = a.intersection(b).count() as u64;
    let either = a.union(b).count() as u64;
    both * 1000 / either.max(1)
}

fn none() -> ShortsPlan {
    ShortsPlan {
        format: SHORTS_FORMAT,
        source: PlanSource::Rules,
        shorts: Vec::new(),
    }
}

/// `plan` through `validate_shorts`: every short kept, none dropped.
fn all_pass(talk: &Talk, plan: &ShortsPlan) {
    let cfg = ShortsConfig::new(talk.duration);
    let (kept, dropped) =
        validate_shorts(plan.clone(), &talk.t, &talk.profile, &cfg, none).unwrap();
    assert!(dropped.is_empty(), "{dropped:?}");
    assert_eq!(kept.len(), plan.shorts.len());
    for spec in &kept {
        assert_eq!(*spec.source(), PlanSource::Rules);
    }
}

fn ranges(plan: &ShortsPlan) -> Vec<SentenceRange> {
    plan.shorts.iter().map(|s| s.parts[0].sentences).collect()
}

#[test]
fn long_12min_gives_at_most_five_distinct_passages() {
    let talk = long_12min();
    assert_eq!(talk.t.words.len(), 9 * 127);
    let events = events_of(&talk.t);
    let energy = vec![0.0f32; talk.t.sentences.len()];
    let cfg = ShortsConfig::new(talk.duration);
    let plan = shorts_from_rules(&talk.t, &events, &energy, &talk.profile, &cfg);
    assert!(!plan.shorts.is_empty());
    assert!(plan.shorts.len() <= RULES_MAX_SHORTS);
    let sets: Vec<BTreeSet<String>> = ranges(&plan).iter().map(|r| words(&talk.t, *r)).collect();
    for (i, a) in sets.iter().enumerate() {
        for b in sets.iter().skip(i + 1) {
            assert!(
                jaccard_permille(a, b) < 600,
                "two shorts share 60% of their words"
            );
        }
    }
    for short in &plan.shorts {
        assert_eq!(short.why.as_str(), RULES_WHY);
        assert_eq!(short.parts.len(), 1);
        let first = words_in(&talk.t, short.parts[0].sentences).join(" ");
        assert!(first.starts_with(short.title.as_str()));
        assert!(short.title.as_str().chars().count() <= 60);
    }
    all_pass(&talk, &plan);
}

/// 120 sentences of letter words with a list at 40..44, a number at 80 and a
/// from-to at 82 (the detector's own examples, `rules_table.rs`).
fn planted() -> Talk {
    let mut sentences = plain(120, 10);
    let say = |text: &str| -> Vec<String> {
        text.trim_end_matches('.')
            .split_whitespace()
            .map(str::to_owned)
            .collect()
    };
    sentences[40] = say("There are three reasons it worked");
    sentences[41] = say("First, the captions write themselves");
    sentences[42] = say("Second, the numbers animate automatically");
    sentences[43] = say("Third, everything runs on my laptop");
    sentences[80] = say("Last month those clips earned $12,000 in sales");
    sentences[82] = say("Revenue went from $2k to $20k");
    talk(&sentences)
}

fn sentence_of(t: &Transcript, word: u32) -> u32 {
    t.sentences
        .iter()
        .position(|s| s.words.start.get() <= word && word < s.words.end.get())
        .unwrap() as u32
}

#[test]
fn planted_lists_and_numbers_are_picked_first() {
    let talk = planted();
    let events = events_of(&talk.t);
    let found: BTreeSet<(EventKind, u32)> = events
        .iter()
        .filter(|e| {
            matches!(
                e.kind,
                EventKind::ListReveal | EventKind::NumberReveal | EventKind::FromTo
            )
        })
        .map(|e| (e.kind, sentence_of(&talk.t, e.anchors.start.get())))
        .collect();
    assert!(found.contains(&(EventKind::ListReveal, 40)), "{found:?}");
    assert!(found.contains(&(EventKind::NumberReveal, 80)), "{found:?}");
    assert!(found.contains(&(EventKind::FromTo, 82)), "{found:?}");
    let energy = vec![0.0f32; talk.t.sentences.len()];
    let cfg = ShortsConfig::new(talk.duration);
    let plan = shorts_from_rules(&talk.t, &events, &energy, &talk.profile, &cfg);
    let got = ranges(&plan);
    let holds = |r: &SentenceRange, a: u32, b: u32| r.start.get() <= a && b < r.end.get();
    // Number and from-to (+2) first; S-6 lets a second run hold them too when
    // it shares at most 20% of its time. Then the list (+1), before any run
    // holding neither number.
    assert!(holds(&got[0], 80, 82), "{got:?}");
    assert_eq!(plan.shorts[0].style, ShortStyle::Explainer);
    let list = got
        .iter()
        .position(|r| holds(r, 40, 43))
        .expect("the list is picked");
    assert!(got[..list].iter().all(|r| holds(r, 80, 82)), "{got:?}");
    assert_eq!(plan.shorts[list].style, ShortStyle::Listicle);
    assert!(
        plan.shorts[list..]
            .iter()
            .all(|s| s.style != ShortStyle::Explainer)
    );
    all_pass(&talk, &plan);
}

#[test]
fn ties_break_by_earlier_start_and_energy_ranks() {
    let talk = talk(&plain(60, 10));
    let cfg = ShortsConfig::new(talk.duration);
    let flat = vec![0.0f32; 60];
    let plan = shorts_from_rules(&talk.t, &[], &flat, &talk.profile, &cfg);
    let got = ranges(&plan);
    assert_eq!(got[0].start.get(), 0);
    assert!(got.windows(2).all(|w| w[0].start < w[1].start), "{got:?}");
    assert!(plan.shorts.iter().all(|s| s.style == ShortStyle::Story));
    // Loud sentences 30..45 come first.
    let mut loud = flat.clone();
    for z in &mut loud[30..45] {
        *z = 2.0;
    }
    let plan = shorts_from_rules(&talk.t, &[], &loud, &talk.profile, &cfg);
    let first = ranges(&plan)[0];
    assert!(
        first.start.get() >= 30 && first.end.get() <= 45,
        "{first:?}"
    );
    all_pass(&talk, &plan);
}

#[test]
fn the_same_input_gives_the_same_plan() {
    let talk = planted();
    let events = events_of(&talk.t);
    let energy: Vec<f32> = (0..talk.t.sentences.len())
        .map(|i| ((i * 37 % 11) as f32 - 5.0) / 3.0)
        .collect();
    let cfg = ShortsConfig::new(talk.duration);
    let a = shorts_from_rules(&talk.t, &events, &energy, &talk.profile, &cfg);
    let b = shorts_from_rules(&talk.t, &events, &energy, &talk.profile, &cfg);
    assert_eq!(a, b);
    all_pass(&talk, &a);
}

#[test]
fn a_talk_too_short_for_25_s_still_gives_one_short() {
    // Six sentences: about 20 s of speech.
    let talk = talk(&plain(6, 10));
    let cfg = ShortsConfig::new(talk.duration);
    let plan = shorts_from_rules(&talk.t, &[], &[], &talk.profile, &cfg);
    assert_eq!(plan.shorts.len(), 1);
    all_pass(&talk, &plan);
    // No speech: nothing.
    let silent = talk::talk(&[]);
    let plan = shorts_from_rules(
        &silent.t,
        &[],
        &[],
        &silent.profile,
        &ShortsConfig::new(silent.duration),
    );
    assert!(plan.shorts.is_empty());
}

#[test]
fn the_rules_top_up_validate_shorts() {
    let talk = planted();
    let events = events_of(&talk.t);
    let energy = vec![0.0f32; talk.t.sentences.len()];
    let cfg = ShortsConfig::new(talk.duration);
    let model = ShortsPlan {
        format: SHORTS_FORMAT,
        source: PlanSource::Model {
            provider: "deepseek".to_owned(),
            model: "test".to_owned(),
        },
        shorts: Vec::new(),
    };
    let top_up = rules_top_up(&talk.t, &events, &energy, &talk.profile, &cfg);
    let (kept, dropped) = validate_shorts(model, &talk.t, &talk.profile, &cfg, top_up).unwrap();
    assert!(dropped.is_empty());
    assert_eq!(kept.len(), 3);
    assert!(kept.iter().all(|s| *s.source() == PlanSource::Rules));
}

// --- V6.4 P253b: runs at real sentence edges (the founder's B4 answer) ---------

/// `n` sentences of eight letter words, each ending in a full stop; those
/// `capital(i)` names start with a capital letter, and `pause(i)` ms of
/// silence come before sentence `i` (after the first).
fn edged(n: u32, capital: impl Fn(u32) -> bool, pause: impl Fn(u32) -> u32) -> Talk {
    let mut raw = Vec::new();
    let mut at = 1_000u32;
    for (s, words) in (0u32..).zip(plain(n, 8)) {
        if s > 0 {
            at += pause(s);
        }
        let last = words.len() - 1;
        for (k, word) in words.iter().enumerate() {
            let mut text = word.clone();
            if k == 0 && capital(s) {
                text = text.to_uppercase();
            }
            if k == last {
                text.push('.');
            }
            raw.push(RawWord {
                text,
                start_ms: at,
                end_ms: at + 250,
                confidence: 1.0,
            });
            at += if k == last { 250 } else { 300 };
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
        t: normalize_transcript(raw, "test"),
        profile: SilenceProfile { rms_db_10ms: rms },
        duration: DurMs::new(duration),
    }
}

fn rules_of(talk: &Talk) -> ShortsPlan {
    let energy = vec![0.0f32; talk.t.sentences.len()];
    let cfg = ShortsConfig::new(talk.duration);
    shorts_from_rules(&talk.t, &[], &energy, &talk.profile, &cfg)
}

/// Every short starts at a sentence `at(i)` holds and ends before one (or at the end).
fn at_edges(talk: &Talk, plan: &ShortsPlan, at: impl Fn(u32) -> bool) -> bool {
    let n = u32::try_from(talk.t.sentences.len()).unwrap();
    ranges(plan).iter().all(|r| {
        let (start, end) = (r.start.get(), r.end.get());
        at(start) && (end == n || at(end))
    })
}

#[test]
fn rules_runs_start_and_end_where_a_sentence_really_ends() {
    // Every fourth sentence opens with a capital; the others carry on in
    // lower case after a 400 ms pause, as the recogniser's 700 ms splits do.
    let talk = edged(72, |s| s % 4 == 0, |_| 400);
    assert_eq!(talk.t.sentences.len(), 72);
    let plan = rules_of(&talk);
    assert!(plan.shorts.len() >= 3, "{}", plan.shorts.len());
    assert!(
        at_edges(&talk, &plan, |s| s % 4 == 0),
        "{:?}",
        ranges(&plan)
    );
    for short in &plan.shorts {
        let first = short.title.as_str().chars().next().unwrap();
        assert!(first.is_uppercase(), "{}", short.title.as_str());
    }
    all_pass(&talk, &plan);

    // The same talk without the capitals: no edge is real, so the list is as
    // before P253b, and it starts mid-thought somewhere.
    let flat = edged(72, |_| false, |_| 400);
    let before = rules_of(&flat);
    assert!(!before.shorts.is_empty());
    assert!(
        !at_edges(&flat, &before, |s| s % 4 == 0),
        "{:?}",
        ranges(&before)
    );
}

#[test]
fn a_lower_case_sentence_after_a_long_pause_is_an_edge() {
    let talk = edged(72, |_| false, |s| if s % 4 == 0 { 1_200 } else { 400 });
    let plan = rules_of(&talk);
    assert!(plan.shorts.len() >= 3, "{}", plan.shorts.len());
    assert!(
        at_edges(&talk, &plan, |s| s % 4 == 0),
        "{:?}",
        ranges(&plan)
    );
    all_pass(&talk, &plan);
}

#[test]
fn too_few_real_edges_are_filled_to_the_minimum_only() {
    // One real edge inside the talk (before sentence 14): the only run from
    // edge to edge is 0..14; the rest come from any edge, up to S-10's three.
    let talk = edged(72, |s| s == 14, |_| 400);
    let plan = rules_of(&talk);
    let cfg = ShortsConfig::new(talk.duration);
    assert_eq!(
        plan.shorts.len(),
        cfg.min_shorts as usize,
        "{:?}",
        ranges(&plan)
    );
    let first = plan.shorts[0].parts[0].sentences;
    assert_eq!((first.start.get(), first.end.get()), (0, 14));
    all_pass(&talk, &plan);
}
