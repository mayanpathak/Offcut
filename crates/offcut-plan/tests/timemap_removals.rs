//! (V6.4) `timemap::build_with_removals` (D-587, F-10): every part of every
//! fixture short is removable and none ends `NoQuietJoin`; the removed part's
//! words leave the program (at most `CUT_SNAP` of its first and last word may
//! stay, as `snap_word` reaches into a filler), every kept word stays clear of
//! the join, the map lasts the clip less what was applied, the cuts before
//! the part are placed as `build` places them, and restoring gives back
//! `build`'s map. Fixture shorts: the 12-minute fixture's first loop (the
//! reference clip's real word times) and synthetic talks, as multi-part
//! shorts through `validate_shorts`, with the rules' cuts on the short.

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

use offcut_plan::heard::{is_quiet, quiet_db};
use offcut_plan::timemap::{
    BuildInput, BuiltMap, CUT_SNAP, CutKind, RemovedPart, build, build_with_removals, removed_parts,
};
use offcut_plan::{PlanConfig, ShortsConfig, from_rules_cuts, validate_clip, validate_shorts};
use offcut_text::{RawWord, normalize_transcript, rebase_transcript};
use offcut_types::{
    CUT_XFADE, CutKey, DurMs, Label, PartDraft, PartRole, PlanSource, SHORTS_FORMAT, ShortDraft,
    ShortSpec, ShortStyle, ShortsPlan, SilenceProfile, Span, TimeMs, Transcript,
};
use talk::{Pace, Talk, plain, range, talk, talk_at};

const HALF_FADE: u32 = CUT_XFADE.get() / 2;

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

/// The first loop of `long_12min.mp4`'s fake transcription: the reference
/// clip's real Groq words at `0.960 s + t`, the profile sounding over them.
fn long_first_loop() -> Talk {
    let path = root().join("web/tests-e2e/fixtures/cloud/speech_60s_portrait.json");
    let answer: serde_json::Value = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    let raw: Vec<RawWord> = answer["words"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|w| w["end_ms"].as_u64().unwrap() <= 60_000)
        .map(|w| RawWord {
            text: w["text"].as_str().unwrap().to_owned(),
            start_ms: 960 + w["start_ms"].as_u64().unwrap() as u32,
            end_ms: 960 + w["end_ms"].as_u64().unwrap() as u32,
            confidence: 1.0,
        })
        .collect();
    let duration = 62_000u32;
    let mut rms = vec![-90.0f32; (duration / 10) as usize];
    for w in &raw {
        for k in (w.start_ms / 10)..(w.end_ms / 10) {
            rms[k as usize] = -20.0;
        }
    }
    Talk {
        t: normalize_transcript(raw, "groq:test"),
        profile: SilenceProfile { rms_db_10ms: rms },
        duration: DurMs::new(duration),
    }
}

fn plan(shorts: &[&[(u32, u32, PartRole)]]) -> ShortsPlan {
    ShortsPlan {
        format: SHORTS_FORMAT,
        source: PlanSource::Model {
            provider: "deepseek".to_owned(),
            model: "test".to_owned(),
        },
        shorts: shorts
            .iter()
            .map(|parts| ShortDraft {
                title: Label::new("A title".to_owned()),
                style: ShortStyle::Story,
                parts: parts
                    .iter()
                    .map(|(a, b, role)| PartDraft {
                        sentences: range(*a, *b),
                        role: *role,
                    })
                    .collect(),
                why: Label::new("A clear point.".to_owned()),
            })
            .collect(),
    }
}

/// The kept shorts of `p` on `talk`; every one asked for is kept.
fn shorts_of(talk: &Talk, p: ShortsPlan) -> Vec<ShortSpec> {
    let want = p.shorts.len();
    let cfg = ShortsConfig {
        min_shorts: 1,
        ..ShortsConfig::new(talk.duration)
    };
    let none = || ShortsPlan {
        format: SHORTS_FORMAT,
        source: PlanSource::Rules,
        shorts: Vec::new(),
    };
    let (kept, dropped) = validate_shorts(p, &talk.t, &talk.profile, &cfg, none).unwrap();
    assert!(dropped.is_empty(), "{dropped:?}");
    assert_eq!(kept.len(), want);
    kept
}

/// A short as the editor holds it: its recording's transcript, its profile
/// (the source's windows over each part, end to end) and its duration.
struct Short {
    spec: ShortSpec,
    t: Transcript,
    profile: SilenceProfile,
    duration: DurMs,
}

fn short_of(talk: &Talk, spec: ShortSpec) -> Short {
    let assembly = spec.assembly();
    // Each 10 ms window of the recording reads the source's window at the
    // same place in its part (as the short's own audio would measure).
    let mut starts = Vec::new();
    let mut offset = 0u32;
    for part in assembly.parts() {
        starts.push((offset, part.src.start.get()));
        offset += part.src.len().get();
    }
    let rms = (0..offset / 10)
        .map(|k| {
            let t = k * 10;
            let (at, src) = starts.iter().rev().find(|(o, _)| *o <= t).copied().unwrap();
            let s = src + (t - at);
            talk.profile
                .rms_db_10ms
                .get((s / 10) as usize)
                .copied()
                .unwrap_or(-90.0)
        })
        .collect();
    Short {
        t: rebase_transcript(&talk.t, assembly),
        profile: SilenceProfile { rms_db_10ms: rms },
        duration: assembly.duration(),
        spec,
    }
}

/// Every fixture short with at least two parts.
fn fixture_shorts() -> Vec<Short> {
    use PartRole::{Body, Cta, Hook, Payoff, Setup};
    let mut out = Vec::new();
    let long = long_first_loop();
    let long_plan = plan(&[
        &[(0, 2, Hook), (3, 5, Body), (6, 7, Payoff)],
        &[(7, 9, Hook), (10, 14, Body), (15, 16, Payoff)],
    ]);
    out.extend(
        shorts_of(&long, long_plan)
            .into_iter()
            .map(|s| short_of(&long, s)),
    );
    let standard = talk(&plain(60, 10));
    let standard_plan = plan(&[
        &[(0, 2, Hook), (4, 6, Body), (8, 10, Payoff)],
        &[
            (12, 14, Hook),
            (16, 18, Setup),
            (20, 22, Body),
            (24, 26, Cta),
        ],
        &[(30, 33, Body), (33, 36, Payoff)],
    ]);
    out.extend(
        shorts_of(&standard, standard_plan)
            .into_iter()
            .map(|s| short_of(&standard, s)),
    );
    let tight = talk_at(
        &plain(60, 10),
        Pace {
            word: 250,
            gap: 20,
            pause: 60,
        },
    );
    let tight_plan = plan(&[
        &[(0, 2, Hook), (5, 8, Body), (9, 11, Payoff)],
        &[(20, 23, Hook), (23, 26, Body)],
    ]);
    out.extend(
        shorts_of(&tight, tight_plan)
            .into_iter()
            .map(|s| short_of(&tight, s)),
    );
    // Long pauses between sentences: the rules' cuts shorten them, inside
    // the parts and at their joins, beside the removals.
    let slow = talk_at(
        &plain(40, 10),
        Pace {
            word: 250,
            gap: 50,
            pause: 1_200,
        },
    );
    let slow_plan = plan(&[
        &[(0, 2, Hook), (3, 5, Body), (6, 8, Payoff)],
        &[(10, 12, Hook), (13, 16, Body)],
    ]);
    out.extend(
        shorts_of(&slow, slow_plan)
            .into_iter()
            .map(|s| short_of(&slow, s)),
    );
    assert!(out.iter().all(|s| s.spec.assembly().parts().len() >= 2));
    out
}

/// The index of the first slow-paced short in `fixture_shorts()`.
const SLOW: usize = 7;

/// The rules' cuts on the short, valid on it.
fn cuts_of(s: &Short) -> offcut_plan::validate::ValidPlan {
    let plan = from_rules_cuts(&[], &s.t, s.duration);
    let (valid, _) = validate_clip(
        plan,
        &s.t,
        &BTreeMap::new(),
        &PlanConfig::default(),
        s.duration,
    )
    .unwrap();
    valid
}

fn input<'a>(
    s: &'a Short,
    cuts: &'a offcut_plan::validate::ValidPlan,
    restores: &'a BTreeSet<CutKey>,
    fillers: bool,
) -> BuildInput<'a> {
    BuildInput {
        cuts: cuts.cuts(),
        restores,
        fillers,
        transcript: &s.t,
        silence: &s.profile,
        duration: s.duration,
    }
}

/// The recording time the map removed, as the length check counts it.
fn removed_ms(built: &BuiltMap) -> u32 {
    let mut spans: Vec<(u32, u32)> = built
        .applied
        .iter()
        .map(|a| (a.removed.start.get(), a.removed.end.get()))
        .collect();
    spans.sort_unstable();
    let (mut removed, mut until) = (0u32, 0u32);
    for (a, b) in spans {
        let from = a.max(until);
        removed += b.saturating_sub(from);
        until = until.max(b);
    }
    removed
}

fn part(s: &Short, i: u32) -> RemovedPart {
    let parts = removed_parts(s.spec.assembly(), &BTreeSet::from([i]), s.duration);
    assert_eq!(parts.len(), 1);
    parts[0]
}

/// The checks of one removal of part `p` on `built`.
fn check_removal(s: &Short, built: &BuiltMap, p: RemovedPart, quiet_expected: bool) {
    let key = CutKey::part(p.index);
    let mine: Vec<_> = built.applied.iter().filter(|a| a.key == key).collect();
    assert_eq!(
        mine.len(),
        1,
        "part {} not applied: {:?}",
        p.index,
        built.unplaced
    );
    assert_eq!(mine[0].kind, CutKind::Part);
    assert!(!built.unplaced.iter().any(|(k, _)| *k == key));
    let (s0, e0) = (mine[0].removed.start.get(), mine[0].removed.end.get());
    let (a, b) = (p.span.start.get(), p.span.end.get());
    let words_of_part: Vec<_> =
        s.t.words
            .iter()
            .filter(|w| w.start_ms.get() >= a && w.start_ms.get() < b)
            .collect();
    assert!(!words_of_part.is_empty());
    // The part's words leave: at most CUT_SNAP of its first and last word stays.
    let first = words_of_part[0].start_ms.get();
    let last = words_of_part[words_of_part.len() - 1].end_ms.get();
    assert!(
        s0 <= first + CUT_SNAP.get(),
        "start {s0} after {first} + snap"
    );
    assert!(e0 + CUT_SNAP.get() >= last, "end {e0} before {last} - snap");
    for w in &words_of_part {
        let (ws, we) = (
            w.start_ms.get() + CUT_SNAP.get(),
            w.end_ms.get().saturating_sub(CUT_SNAP.get()),
        );
        if ws < we {
            assert!(
                built.map.to_out(TimeMs::new((ws + we) / 2)).is_none(),
                "{} still plays",
                w.text
            );
        }
    }
    // Every kept word stays clear of the removal's edges (the kept side's clearance).
    for w in
        s.t.words
            .iter()
            .filter(|w| w.start_ms.get() < a || w.start_ms.get() >= b)
    {
        for edge in [s0, e0] {
            if edge == 0 || edge == s.duration.get() {
                continue;
            }
            assert!(
                edge + HALF_FADE <= w.start_ms.get() || edge >= w.end_ms.get() + HALF_FADE,
                "edge {edge} near kept {}",
                w.text
            );
        }
    }
    if quiet_expected {
        let q = quiet_db(&s.profile);
        for edge in [s0, e0] {
            if edge == 0 || edge == s.duration.get() {
                continue;
            }
            let lo = edge.saturating_sub(HALF_FADE) / 10;
            let hi = (edge + HALF_FADE - 1) / 10;
            let measured = s.profile.rms_db_10ms.len() as u32;
            for w in lo..=hi.min(measured - 1) {
                assert!(
                    is_quiet(&s.profile, q, w * 10),
                    "edge {edge} loud at {}",
                    w * 10
                );
            }
        }
    }
    // On the 30 fps program grid: the program's length is whole frames of the clip less what was removed.
    assert_eq!(
        built.map.out_duration().get(),
        s.duration.get() - removed_ms(built)
    );
}

#[test]
fn every_part_of_every_fixture_short_is_removable_and_none_ends_no_quiet_join() {
    let shorts = fixture_shorts();
    let mut tried = 0;
    for s in &shorts {
        let cuts = cuts_of(s);
        let none = BTreeSet::new();
        for fillers in [false, true] {
            let inp = input(s, &cuts, &none, fillers);
            for i in 0..s.spec.assembly().parts().len() as u32 {
                let p = part(s, i);
                let built = build_with_removals(&inp, &[p]);
                check_removal(s, &built, p, true);
                tried += 1;
            }
        }
    }
    assert!(tried >= 2 * 15, "{tried}");
}

#[test]
fn restoring_gives_back_the_map_without_the_removal() {
    for s in &fixture_shorts() {
        let cuts = cuts_of(s);
        let none = BTreeSet::new();
        let inp = input(s, &cuts, &none, true);
        assert_eq!(build_with_removals(&inp, &[]), build(&inp));
        let nothing = removed_parts(s.spec.assembly(), &BTreeSet::new(), s.duration);
        assert!(nothing.is_empty());
        assert_eq!(build_with_removals(&inp, &nothing), build(&inp));
        // An index the short lacks removes nothing.
        let unknown = removed_parts(s.spec.assembly(), &BTreeSet::from([9]), s.duration);
        assert_eq!(build_with_removals(&inp, &unknown), build(&inp));
    }
}

#[test]
fn the_cuts_before_a_removed_part_are_placed_as_build_places_them() {
    let mut compared = 0;
    for s in &fixture_shorts() {
        let cuts = cuts_of(s);
        let none = BTreeSet::new();
        let inp = input(s, &cuts, &none, false);
        let plain = build(&inp);
        let n = s.spec.assembly().parts().len() as u32;
        let p = part(s, n - 1);
        let built = build_with_removals(&inp, &[p]);
        let before: Vec<_> = plain
            .applied
            .iter()
            .filter(|a| a.removed.end.get() + CUT_SNAP.get() < p.span.start.get())
            .collect();
        for a in before {
            assert!(built.applied.contains(a), "{a:?}");
            compared += 1;
        }
    }
    // The slow talk's shorts have cuts before their last part (3 on these fixtures).
    assert!(compared >= 3, "{compared}");
}

#[test]
fn removing_every_part_removes_nothing_and_two_touching_parts_are_one_removal() {
    for s in &fixture_shorts() {
        let cuts = cuts_of(s);
        let none = BTreeSet::new();
        let inp = input(s, &cuts, &none, false);
        let n = s.spec.assembly().parts().len() as u32;
        let all = removed_parts(s.spec.assembly(), &(0..n).collect(), s.duration);
        assert_eq!(build_with_removals(&inp, &all), build(&inp));
        if n >= 3 {
            let two = removed_parts(s.spec.assembly(), &BTreeSet::from([0, 1]), s.duration);
            let built = build_with_removals(&inp, &two);
            let keys: Vec<&str> = built
                .applied
                .iter()
                .filter(|a| a.kind == CutKind::Part)
                .map(|a| a.key.as_str())
                .collect();
            assert_eq!(keys, ["part:0", "part:1"]);
            // The program starts where part 0 started: at 0, then part 2.
            let first = built
                .applied
                .iter()
                .find(|a| a.key == CutKey::part(0))
                .unwrap();
            assert_eq!(first.removed.start.get(), 0);
            assert_eq!(
                built.map.out_duration().get(),
                s.duration.get() - removed_ms(&built)
            );
        }
    }
}

#[test]
fn a_cut_inside_a_removed_part_is_dropped_and_restores_still_apply_elsewhere() {
    let s = &fixture_shorts()[SLOW];
    let cuts = cuts_of(s);
    let none = BTreeSet::new();
    let inp = input(s, &cuts, &none, false);
    let p = part(s, 1);
    let (a, b) = (p.span.start.get(), p.span.end.get());
    // Without the removal, a cut lies inside part 1.
    let plain = build(&inp);
    assert!(
        plain
            .applied
            .iter()
            .any(|c| c.removed.start.get() >= a && c.removed.end.get() <= b)
    );
    let built = build_with_removals(&inp, &[p]);
    for c in built.applied.iter().filter(|c| c.kind != CutKind::Part) {
        let inside = c.removed.start.get() >= a && c.removed.end.get() <= b;
        assert!(!inside, "{c:?}");
    }
    // A restored cut outside the part stays restored.
    let gap = built
        .applied
        .iter()
        .find(|c| c.kind == CutKind::Gap)
        .unwrap()
        .key
        .clone();
    let restores = BTreeSet::from([gap.clone()]);
    let inp = input(s, &cuts, &restores, false);
    let again = build_with_removals(&inp, &[p]);
    assert!(!again.applied.iter().any(|c| c.key == gap));
    assert!(again.applied.iter().any(|c| c.key == CutKey::part(1)));
}

/// The founder's B6 Q3: with no point quiet over the fade (a noisy room),
/// the quietest allowed point is taken; the removal is still applied.
#[test]
fn in_a_noisy_room_a_removal_takes_the_quietest_allowed_point() {
    let base = talk(&plain(12, 10));
    let noisy: Vec<f32> = base
        .profile
        .rms_db_10ms
        .iter()
        .enumerate()
        .map(|(k, v)| {
            if *v > -50.0 {
                *v
            } else if k % 3 == 0 {
                -40.0
            } else {
                -24.0
            }
        })
        .collect();
    let s = Short {
        spec: shorts_of(
            &base,
            plan(&[&[(0, 4, PartRole::Hook), (6, 10, PartRole::Body)]]),
        )
        .remove(0),
        t: base.t.clone(),
        profile: SilenceProfile { rms_db_10ms: noisy },
        duration: base.duration,
    };
    let cuts = cuts_of(&s);
    let none = BTreeSet::new();
    let inp = input(&s, &cuts, &none, false);
    // Spans of the recording itself, between sentences 3 and 4, and 7 and 8.
    let at = |sentence: u32| {
        let w = s.t.sentences[sentence as usize].words.start.get() as usize;
        s.t.words[w].start_ms.get() - 200
    };
    let p = RemovedPart {
        index: 1,
        span: Span::new(TimeMs::new(at(4)), TimeMs::new(at(8))).unwrap(),
    };
    let built = build_with_removals(&inp, &[p]);
    check_removal(&s, &built, p, false);
}

/// A part whose edges lie exactly on its first word's start and its last
/// word's end: the quiet points are on the kept side, within `CUT_SNAP`, and
/// the part's applied span reaches them, so the length check counts all the
/// removal (found on the capture build, P264).
#[test]
fn edges_moved_to_the_kept_side_are_counted_in_full() {
    let base = talk(&plain(12, 10));
    let s = Short {
        spec: shorts_of(
            &base,
            plan(&[&[(0, 4, PartRole::Hook), (6, 10, PartRole::Body)]]),
        )
        .remove(0),
        t: base.t.clone(),
        profile: base.profile.clone(),
        duration: base.duration,
    };
    let cuts = cuts_of(&s);
    let none = BTreeSet::new();
    let inp = input(&s, &cuts, &none, false);
    let first = s.t.sentences[4].words.start.get() as usize;
    let last = s.t.sentences[7].words.end.get() as usize - 1;
    let (a, b) = (
        s.t.words[first].start_ms.get(),
        s.t.words[last].end_ms.get(),
    );
    let p = RemovedPart {
        index: 1,
        span: Span::new(TimeMs::new(a), TimeMs::new(b)).unwrap(),
    };
    let built = build_with_removals(&inp, &[p]);
    let mine = built
        .applied
        .iter()
        .find(|c| c.key == CutKey::part(1))
        .unwrap();
    assert!(mine.removed.start.get() < a, "{:?} from {a}", mine.removed);
    assert!(mine.removed.end.get() > b, "{:?} to {b}", mine.removed);
    check_removal(&s, &built, p, true);
}
