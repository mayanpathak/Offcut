//! (V6.4, P248) Part edges by the sound (v6.4implementation §9, D-571).
//! Real sound: the reference clip (`speech_60s_portrait.mp4`) with its real
//! Groq answer (`web/tests-e2e/fixtures/cloud/speech_60s_portrait.json`),
//! and the pause fixture (`speech_20s_long_pause.mp4`), whose words are the
//! same answer's at the times its pieces were cut from. The recogniser's
//! times are shifted by −100 to +100 ms at starts and −90 to +130 ms at ends
//! (the audit's measured Groq error, A-7), word by word. For every sentence
//! range, alone and in pairs, the span cuts into no sounding word, lies in
//! its gaps, and `rebase_transcript` over an assembly of such spans holds
//! exactly the ranges' words. Synthetic profiles prove the edge rules.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::path::PathBuf;

use offcut_plan::heard::{heard_words, quiet_db};
use offcut_plan::part_span;
use offcut_text::{RawWord, normalize_transcript, rebase_transcript};
use offcut_types::{
    Assembly, DurMs, MAX_DIRECTOR_PARTS, PART_LEAD, Part, PartRole, SentenceIdx, SentenceRange,
    SilenceProfile, Transcript,
};

const STALE: &str = "the generated fixtures are missing: run `pnpm fixtures`";

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// A speech fixture's PCM (`fixtures/.gen/speech/<name>.pcm48.f32`: mono, 48 kHz, f32 LE).
fn pcm48(name: &str) -> Vec<f32> {
    let dir = std::env::var_os("OFFCUT_FIXTURES_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| root().join("fixtures/.gen"));
    let bytes = std::fs::read(dir.join("speech").join(format!("{name}.pcm48.f32"))).expect(STALE);
    bytes
        .as_chunks::<4>()
        .0
        .iter()
        .map(|b| f32::from_le_bytes(*b))
        .collect()
}

/// The 10 ms RMS levels the product measures (`offcut_dsp::silence_profile`'s
/// rule: dBFS, at least −100), over the fixture's own sound.
fn profile_of(samples: &[f32]) -> SilenceProfile {
    let rms_db_10ms = samples
        .chunks(480)
        .map(|w| {
            let mean = w.iter().map(|&s| f64::from(s) * f64::from(s)).sum::<f64>() / w.len() as f64;
            if mean > 0.0 {
                ((10.0 * mean.log10()) as f32).max(-100.0)
            } else {
                -100.0
            }
        })
        .collect();
    SilenceProfile { rms_db_10ms }
}

/// The reference clip's real Groq words: text, start, end (ms).
fn groq() -> Vec<(String, u32, u32)> {
    let path = root().join("web/tests-e2e/fixtures/cloud/speech_60s_portrait.json");
    let answer: serde_json::Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    answer["words"]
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
        .collect()
}

/// The pause fixture's words: the reference clip's 9.160-14.160 s at 0 s and
/// its 18.100-28.100 s at 10 s (`fixtures/speech/README.md`); the portrait
/// clip starts at the reference clip's 0.960 s. The pieces were cut inside
/// words: a word with sound in a piece is taken, its times clamped to it, so
/// no sound of the fixture is without its word.
fn pause_words() -> Vec<(String, u32, u32)> {
    let pieces = [(8_200u32, 13_200u32, 0u32), (17_140, 27_140, 10_000)];
    groq()
        .into_iter()
        .filter_map(|(text, s, e)| {
            pieces
                .iter()
                .find(|(from, to, _)| e > *from + 20 && s + 20 < *to)
                .map(|(from, to, at)| (text, s.max(*from) - from + at, e.min(*to) - from + at))
        })
        .collect()
}

/// A small deterministic generator (no new dependency): the shifts of a seed.
struct Lcg(u64);

impl Lcg {
    fn next(&mut self, lo: i32, hi: i32) -> i32 {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        let span = (hi - lo + 1) as u64;
        lo + ((self.0 >> 33) % span) as i32
    }
}

/// How a pattern moves word `i`'s start and end (ms).
type Shift = Box<dyn Fn(usize) -> (i32, i32)>;

/// The shift patterns: the four corners of the measured error, and seeded draws inside it.
fn shift_patterns() -> Vec<Shift> {
    let mut out: Vec<Shift> = vec![
        Box::new(|_| (0, 0)),
        Box::new(|_| (-100, -90)),
        Box::new(|_| (100, 130)),
        Box::new(|_| (-100, 130)),
        Box::new(|_| (100, -90)),
        Box::new(|i| if i % 2 == 0 { (-100, 130) } else { (100, -90) }),
    ];
    for seed in 1..=10u64 {
        out.push(Box::new(move |i| {
            let mut g = Lcg(seed.wrapping_mul(1_000_003).wrapping_add(i as u64));
            g.next(0, 7);
            (g.next(-100, 100), g.next(-90, 130))
        }));
    }
    out
}

/// The transcript the recogniser would give with each word's times moved by `shift`.
fn shifted(words: &[(String, u32, u32)], shift: &dyn Fn(usize) -> (i32, i32)) -> Transcript {
    let mut last_start = 0u32;
    let raw = words
        .iter()
        .enumerate()
        .map(|(i, (text, s, e))| {
            let (ds, de) = shift(i);
            let start = ((*s as i32 + ds).max(0) as u32).max(last_start);
            let end = ((*e as i32 + de).max(0) as u32).max(start + 20);
            last_start = start;
            RawWord {
                text: text.clone(),
                start_ms: start,
                end_ms: end,
                confidence: 1.0,
            }
        })
        .collect();
    normalize_transcript(raw, "groq:test")
}

fn range(start: usize, end: usize) -> SentenceRange {
    SentenceRange {
        start: SentenceIdx::new(start as u32),
        end: SentenceIdx::new(end as u32),
    }
}

/// The first and last word of a sentence range.
fn word_ends(t: &Transcript, r: SentenceRange) -> (usize, usize) {
    let first = t.sentences[r.start.get() as usize].words.start.get() as usize;
    let last = t.sentences[r.end.get() as usize - 1].words.end.get() as usize - 1;
    (first, last)
}

/// The middle of a word of the true answer.
fn middle(words: &[(String, u32, u32)], i: usize) -> u32 {
    (words[i].1 + words[i].2) / 2
}

/// What a check found wrong with a span, or with an assembly of spans.
#[derive(Debug)]
enum Fault {
    /// A span's edge, or the 10 ms inside it, sounds above the quiet line.
    Sounding {
        span: (u32, u32),
        ms: u32,
        db: f32,
    },
    /// A span's edge passes a neighbouring word's middle.
    OutsideGaps {
        span: (u32, u32),
    },
    /// The assembly's transcript is not the ranges' words.
    Rebase {
        got: Vec<String>,
        want: Vec<String>,
    },
    NoSpan,
    NoAssembly,
}

/// The faults the founder pinned at B3 (P248's answer: "pin the 2 cases"),
/// each bounded exactly as measured, and the pause fixture's own cuts.
struct Pinned {
    /// Sounding edges allowed in `[from, to]` ms, at most `over` dB over the line.
    breath: Option<(u32, u32, f32)>,
    /// A rebase allowed to lose exactly this word, in these shift patterns.
    lost_word: Option<(&'static str, &'static [usize])>,
    /// Times (ms) where the fixture itself was cut inside a word: an edge
    /// within `ARTIFACT_MS` of one is not judged.
    cuts_inside_words: &'static [u32],
}

const ARTIFACT_MS: u32 = 150;

impl Pinned {
    fn allows(&self, p: usize, fault: &Fault, loud: f32) -> bool {
        let near_cut = |ms: u32| {
            self.cuts_inside_words
                .iter()
                .any(|c| ms.abs_diff(*c) <= ARTIFACT_MS)
        };
        match fault {
            Fault::Sounding { span, ms, db } => {
                near_cut(span.0) && *ms < span.0 + 20
                    || near_cut(span.1) && *ms + 20 > span.1
                    || self.breath.is_some_and(|(from, to, over)| {
                        (from..=to).contains(ms) && *db <= loud + over
                    })
            }
            Fault::OutsideGaps { span } => near_cut(span.0) || near_cut(span.1),
            Fault::Rebase { got, want } => self.lost_word.is_some_and(|(word, patterns)| {
                patterns.contains(&p) && {
                    let mut lost = want.clone();
                    lost.iter()
                        .position(|w| w == word)
                        .map(|i| lost.remove(i))
                        .is_some()
                        && &lost == got
                }
            }),
            Fault::NoSpan | Fault::NoAssembly => false,
        }
    }
}

/// Checks every sentence range, alone, in pairs and whole, and assemblies of
/// every 2nd and 3rd sentence, in every shift pattern. Gives how many spans
/// were checked and the pinned faults met (each said in the entry); fails on
/// any other fault.
fn check_fixture(name: &str, words: &[(String, u32, u32)], pinned: &Pinned) -> (usize, usize) {
    let profile = profile_of(&pcm48(name));
    let duration = profile.rms_db_10ms.len() as u32 * 10;
    // Groq's answer for the reference clip ends with an invented "Thank you."
    // after the 60 s of sound (P241 left it out too): no word past the source.
    let words: Vec<(String, u32, u32)> =
        words.iter().filter(|w| w.2 <= duration).cloned().collect();
    let words = words.as_slice();
    // "Sounding" is above the line V6.3's joins must be under (`quiet_db`: 30 dB
    // under the speech, at least 6 dB over the room). As read (P248): the
    // plan's "floor + 12 dB" flags the decay of a word that ends cleanly into
    // a breath (0:30.0 of the reference clip, at every pattern).
    let loud = quiet_db(&profile);
    let level = |ms: u32| {
        profile
            .rms_db_10ms
            .get((ms / 10) as usize)
            .copied()
            .unwrap_or(-100.0)
    };
    let mut unexpected = Vec::new();
    let mut met = 0;
    let mut checked = 0;
    for (p, shift) in shift_patterns().iter().enumerate() {
        let t = shifted(words, shift.as_ref());
        let n = t.sentences.len();
        assert!(n >= 3, "{name}: {n} sentences");
        let mut found: Vec<(String, Fault)> = Vec::new();
        let mut ranges: Vec<SentenceRange> = (0..n).map(|i| range(i, i + 1)).collect();
        ranges.extend((0..n - 1).map(|i| range(i, i + 2)));
        ranges.push(range(0, n));
        for r in &ranges {
            let (first, last) = word_ends(&t, *r);
            let Some(span) = part_span(*r, &t, &profile) else {
                found.push((format!("{r:?}"), Fault::NoSpan));
                continue;
            };
            checked += 1;
            let (s, e) = (span.start.get(), span.end.get());
            // No sounding word cut: the edge's window and the one inside it are
            // quiet (an edge clamped to the source's start or end has no outside).
            for (judged, ms) in [
                (s > 0, s),
                (s > 0, s + 10),
                (e < duration, e),
                (e < duration, e.saturating_sub(10)),
            ] {
                if judged && level(ms) > loud {
                    found.push((
                        format!("{r:?}"),
                        Fault::Sounding {
                            span: (s, e),
                            ms,
                            db: level(ms),
                        },
                    ));
                }
            }
            // In its gaps: past the previous word's middle and before the first
            // word's; past the last word's middle and before the next word's.
            let lo = if first == 0 {
                0
            } else {
                middle(words, first - 1)
            };
            let hi = if last + 1 == words.len() {
                duration
            } else {
                middle(words, last + 1)
            };
            if !(lo <= s && s <= middle(words, first)) || !(middle(words, last) <= e && e <= hi) {
                found.push((format!("{r:?}"), Fault::OutsideGaps { span: (s, e) }));
            }
            if first == 0 && t.words[0].start_ms.get() < 60 {
                assert_eq!(s, 0);
            }
            if last + 1 == words.len() {
                assert!(e <= duration);
            }
        }
        // The property: an assembly of such spans (every 2nd or 3rd sentence, at
        // most the Director's 4 parts, in order and reversed) holds exactly the
        // ranges' words, as rebase_transcript reads them.
        for step in [2usize, 3] {
            let every: Vec<SentenceRange> = (0..n).step_by(step).map(|i| range(i, i + 1)).collect();
            for chunk in every.chunks(MAX_DIRECTOR_PARTS as usize) {
                for reversed in [false, true] {
                    let mut list = chunk.to_vec();
                    if reversed {
                        list.reverse();
                    }
                    let parts = list
                        .iter()
                        .map(|r| Part {
                            src: part_span(*r, &t, &profile).unwrap(),
                            role: PartRole::Body,
                        })
                        .collect();
                    let Ok(assembly) = Assembly::from_parts(parts, DurMs::new(duration)) else {
                        found.push((format!("every {step}th"), Fault::NoAssembly));
                        continue;
                    };
                    let got: Vec<String> = rebase_transcript(&t, &assembly)
                        .words
                        .into_iter()
                        .map(|w| w.text)
                        .collect();
                    let want: Vec<String> = list
                        .iter()
                        .flat_map(|r| {
                            let (f, l) = word_ends(&t, *r);
                            t.words[f..=l].iter().map(|w| w.text.clone())
                        })
                        .collect();
                    if got != want {
                        found.push((
                            format!("every {step}th, reversed {reversed}"),
                            Fault::Rebase { got, want },
                        ));
                    }
                }
            }
        }
        for (what, fault) in found {
            if pinned.allows(p, &fault, loud) {
                met += 1;
                println!("{name} p{p} {what}: pinned {fault:?}");
            } else {
                unexpected.push(format!("{name} p{p} {what}: {fault:?} (line {loud:.1} dB)"));
            }
        }
    }
    assert!(
        unexpected.is_empty(),
        "{} fault(s):\n{}",
        unexpected.len(),
        unexpected.join("\n")
    );
    (checked, met)
}

#[test]
fn the_reference_clip_with_shifted_groq_times_cuts_no_word() {
    // Pinned (B3): 0:30.0, "back." into a 350 ms breath, then 80 ms of
    // silence before "And": with the recogniser 100 ms off, an edge lands in
    // the breath or within 15 ms of "And"'s onset, at most 7.1 dB over the line
    // (measured: 7.05, at 30.29 s); and 0:49.4, "result." / "If" with "If" said
    // early (patterns 1 and 7): the cut is in the 40 ms dip, but rebase_transcript
    // (V6.3, by the recogniser's middles) files "If" under the previous part.
    let pinned = Pinned {
        breath: Some((29_990, 30_470, 7.1)),
        lost_word: Some(("If", &[1, 7])),
        cuts_inside_words: &[],
    };
    let (checked, met) = check_fixture("speech_60s_portrait.mp4", &groq(), &pinned);
    println!("reference clip: {checked} spans checked, {met} pinned faults met");
    assert!(checked > 400, "{checked}");
}

#[test]
fn the_pause_fixture_with_shifted_groq_times_cuts_no_word() {
    // The fixture's pieces were cut inside words, at 0 s and 5.0 s (and its
    // second piece at 10.0 s and 20.0 s): an edge there is the fixture's, not
    // the rule's (the founder's B3 answer).
    let pinned = Pinned {
        breath: None,
        lost_word: None,
        cuts_inside_words: &[0, 5_000, 10_000, 20_000],
    };
    let (checked, met) = check_fixture("speech_20s_long_pause.mp4", &pause_words(), &pinned);
    println!("pause fixture: {checked} spans checked, {met} pinned faults met");
    assert!(checked > 80, "{checked}");
}

// --- The rules, on synthetic sound -----------------------------------------------

/// A profile of `ms` long: −90 dB, with `loud` stretches at −20 and `set` windows at their level.
fn synthetic(ms: u32, loud: &[(u32, u32)], set: &[(u32, f32)]) -> SilenceProfile {
    let mut rms: Vec<f32> = (0..ms / 10)
        .map(|k| {
            if loud.iter().any(|(a, b)| k * 10 >= *a && k * 10 < *b) {
                -20.0
            } else {
                -90.0
            }
        })
        .collect();
    for (at, db) in set {
        rms[(at / 10) as usize] = *db;
    }
    SilenceProfile { rms_db_10ms: rms }
}

fn words(list: &[(&str, u32, u32)]) -> Transcript {
    let raw = list
        .iter()
        .map(|(text, s, e)| RawWord {
            text: (*text).to_owned(),
            start_ms: *s,
            end_ms: *e,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(raw, "test")
}

#[test]
fn a_gap_under_60_ms_takes_its_quietest_window_and_touching_words_their_boundary() {
    // "One." 500-1500, a 40 ms gap, "Two." 1540-2500, touching "Three." 2500-3500.
    let t = words(&[
        ("One.", 500, 1_500),
        ("Two.", 1_540, 2_500),
        ("Three.", 2_500, 3_500),
    ]);
    assert_eq!(t.sentences.len(), 3);
    let profile = synthetic(
        4_000,
        &[(500, 1_500), (1_540, 3_500)],
        &[
            (1_500, -30.0),
            (1_510, -38.0),
            (1_520, -33.0),
            (1_530, -30.0),
        ],
    );
    let one = part_span(range(0, 1), &t, &profile).unwrap();
    let two = part_span(range(1, 2), &t, &profile).unwrap();
    let three = part_span(range(2, 3), &t, &profile).unwrap();
    // The tight gap: both parts cut at its quietest window's centre.
    assert_eq!(one.end.get(), 1_515);
    assert_eq!(two.start.get(), 1_515);
    // Touching words: their boundary.
    assert_eq!(two.end.get(), 2_500);
    assert_eq!(three.start.get(), 2_500);
}

#[test]
fn a_wide_gap_takes_the_quietest_window_within_lead_and_tail_clear_of_the_words() {
    // A 600 ms pause between "One." (ends 1500) and "Two." (starts 2100).
    let t = words(&[
        ("One.", 500, 1_500),
        ("Two.", 2_100, 3_000),
        ("Three.", 3_600, 4_500),
    ]);
    let quiet_spot = [
        (1_550, -95.0),
        (1_600, -97.0),
        (2_000, -96.0),
        (2_040, -98.0),
    ];
    let profile = synthetic(
        5_000,
        &[(500, 1_500), (2_100, 3_000), (3_600, 4_500)],
        &quiet_spot,
    );
    let two = part_span(range(1, 2), &t, &profile).unwrap();
    // The start: in [2100 − 120, 2100 − 30], the quietest is 2040's window.
    assert_eq!(two.start.get(), 2_045);
    let one = part_span(range(0, 1), &t, &profile).unwrap();
    // The end: in [1500 + 30, 1500 + 200], the quietest is 1600's window.
    assert_eq!(one.end.get(), 1_605);
    // Ties: the farthest from the word. A flat pause puts the start at the
    // lead's far end and the end at the tail's.
    let flat = synthetic(5_000, &[(500, 1_500), (2_100, 3_000), (3_600, 4_500)], &[]);
    assert_eq!(
        part_span(range(1, 2), &t, &flat).unwrap().start.get(),
        1_985
    );
    assert_eq!(part_span(range(0, 1), &t, &flat).unwrap().end.get(), 1_695);
}

#[test]
fn the_first_and_last_sentences_clamp_to_the_source() {
    // A word from 0 and a word to the end: the span is the whole source.
    let t = words(&[("Start.", 0, 900), ("End.", 1_500, 2_000)]);
    let profile = synthetic(2_000, &[(0, 900), (1_500, 2_000)], &[]);
    let span = part_span(range(0, 2), &t, &profile).unwrap();
    assert_eq!((span.start.get(), span.end.get()), (0, 2_000));
    // With room before and after: inside the lead and the tail, never past 0 or the end.
    let t = words(&[("Start.", 300, 900), ("End.", 1_500, 1_800)]);
    let profile = synthetic(2_100, &[(300, 900), (1_500, 1_800)], &[]);
    let span = part_span(range(0, 2), &t, &profile).unwrap();
    assert!(span.start.get() < 300 && span.start.get() >= 300 - PART_LEAD.get());
    assert!(span.end.get() > 1_800 && span.end.get() <= 2_100);
}

#[test]
fn a_range_outside_the_transcript_or_empty_gives_no_span() {
    let t = words(&[("One.", 500, 1_500), ("Two.", 2_100, 3_000)]);
    let profile = synthetic(3_500, &[(500, 1_500), (2_100, 3_000)], &[]);
    assert_eq!(part_span(range(1, 3), &t, &profile), None);
    assert_eq!(part_span(range(2, 3), &t, &profile), None);
    assert_eq!(part_span(range(1, 1), &t, &profile), None);
}

#[test]
fn late_recogniser_times_still_give_edges_in_the_pause() {
    // The recogniser says "Two." starts 100 ms late and "One." ends 130 ms late;
    // the voice (the profile) says 2100 and 1500. The heard edges are the voice's.
    let t = words(&[("One.", 500, 1_630), ("Two.", 2_200, 3_000)]);
    let profile = synthetic(3_500, &[(500, 1_500), (2_100, 3_000)], &[]);
    assert!(quiet_db(&profile) < -20.0);
    let heard = heard_words(&t, &profile, DurMs::new(3_500));
    assert_eq!(
        (heard.words[0].end_ms.get(), heard.words[1].start_ms.get()),
        (1_500, 2_100)
    );
    let one = part_span(range(0, 1), &t, &profile).unwrap();
    let two = part_span(range(1, 2), &t, &profile).unwrap();
    assert!(one.end.get() >= 1_530 && one.end.get() <= 1_700, "{one:?}");
    assert!(
        two.start.get() >= 1_980 && two.start.get() <= 2_070,
        "{two:?}"
    );
}
