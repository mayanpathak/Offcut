//! `timemap::build` (v6.3 plan §8, D-510, D-511, INV-5): validated cuts
//! become a map with every join on the 30 fps grid, at an allowed quiet
//! point, never in or near a kept word, with no drift; restores and the
//! filler switch honoured; `NoQuietJoin` and `TooShort`; and the grep test
//! that `TimeMap::from_segments` is called only by `build`.

#[path = "common/labelled.rs"]
mod labelled;

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use labelled::{labelled, root};
use offcut_detect::{DetectorConfig, detect};
use offcut_plan::timemap::{BuildInput, BuiltMap, CutKind, Unplaced, build};
use offcut_plan::{CATALOG_VERSION, PlanConfig, ValidCut, from_rules_cuts, validate_clip};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    CUT_XFADE, Cut, CutKey, CutWhy, DurMs, EditPlan, FrameIdx, OutMs, PlanSource, SilenceProfile,
    Span, SrcPos, TimeMap, TimeMs, Transcript, WordIdx, WordRange,
};

/// Words from (text, start, end).
fn words(list: &[(&str, u32, u32)]) -> Transcript {
    let raw = list
        .iter()
        .map(|(text, start, end)| RawWord {
            text: (*text).to_owned(),
            start_ms: *start,
            end_ms: *end,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(raw, "test")
}

/// `n` words of `len` ms with `pause` ms between them, from 1 s.
fn even(n: u32, len: u32, pause: u32) -> Transcript {
    let raw = (0..n)
        .map(|i| RawWord {
            text: format!("word{i}"),
            start_ms: 1_000 + i * (len + pause),
            end_ms: 1_000 + i * (len + pause) + len,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(raw, "test")
}

/// A level for every 10 ms: -20 dB inside a word, -60 dB between words.
fn silence_of(t: &Transcript, d: u32) -> SilenceProfile {
    let rms_db_10ms = (0..d.div_ceil(10))
        .map(|i| {
            let at = i * 10 + 5;
            let speaking = t
                .words
                .iter()
                .any(|w| w.start_ms.get() <= at && at < w.end_ms.get());
            if speaking { -20.0 } else { -60.0 }
        })
        .collect();
    SilenceProfile { rms_db_10ms }
}

fn flat(d: u32) -> SilenceProfile {
    SilenceProfile {
        rms_db_10ms: vec![-60.0; d.div_ceil(10) as usize],
    }
}

fn model(cuts: Vec<Cut>) -> EditPlan {
    EditPlan {
        source: PlanSource::Model {
            provider: "test".to_owned(),
            model: "test".to_owned(),
        },
        cuts,
        ..EditPlan::empty_rules(CATALOG_VERSION)
    }
}

/// The plan's cuts through V-7; `None` when any is dropped.
fn valid(plan: EditPlan, t: &Transcript, d: u32) -> Option<Vec<ValidCut>> {
    let (valid, dropped) = validate_clip(
        plan,
        t,
        &BTreeMap::new(),
        &PlanConfig::default(),
        DurMs::new(d),
    )
    .ok()?;
    dropped.is_empty().then(|| valid.cuts().to_vec())
}

struct Run<'a> {
    cuts: &'a [ValidCut],
    t: &'a Transcript,
    silence: &'a SilenceProfile,
    d: u32,
}

impl Run<'_> {
    fn with(&self, restores: &BTreeSet<CutKey>, fillers: bool) -> BuiltMap {
        build(&BuildInput {
            cuts: self.cuts,
            restores,
            fillers,
            transcript: self.t,
            silence: self.silence,
            duration: DurMs::new(self.d),
        })
    }

    fn all(&self) -> BuiltMap {
        self.with(&BTreeSet::new(), true)
    }
}

fn on_grid(t: OutMs) -> bool {
    let k = u64::from(t.get()) * 30 / 1_000;
    [k, k + 1]
        .iter()
        .any(|k| u32::try_from(*k).is_ok_and(|k| FrameIdx::new(k).to_out_ms() == t))
}

fn removed(built: &BuiltMap) -> u32 {
    // Merged spans share their keys' spans: sum the union.
    let mut spans: Vec<(u32, u32)> = built
        .applied
        .iter()
        .map(|a| (a.removed.start.get(), a.removed.end.get()))
        .collect();
    spans.sort_unstable();
    let (mut total, mut until) = (0, 0);
    for (s, e) in spans {
        let s = s.max(until);
        if e > s {
            total += e - s;
            until = e;
        }
    }
    total
}

fn keys(built: &BuiltMap) -> Vec<String> {
    built
        .applied
        .iter()
        .map(|a| a.key.as_str().to_owned())
        .collect()
}

/// D-511 over the applied spans: each edge that makes a join (not 0, not the
/// end) is inside no kept word and at least `CUT_XFADE / 2` from each.
fn edges_clear_of_kept_words(built: &BuiltMap, t: &Transcript, d: u32) -> Result<(), String> {
    let half = CUT_XFADE.get() / 2;
    for a in &built.applied {
        let own = if a.kind == CutKind::Words {
            t.words
                .iter()
                .enumerate()
                .filter(|(_, w)| {
                    a.removed.start <= w.start_ms && w.end_ms <= a.removed.end
                        || (w.start_ms < a.removed.end && a.removed.start < w.end_ms)
                })
                .map(|(i, _)| i)
                .collect()
        } else {
            Vec::new()
        };
        for edge in [a.removed.start.get(), a.removed.end.get()] {
            if edge == 0 || edge == d {
                continue;
            }
            for (i, w) in t.words.iter().enumerate() {
                if own.contains(&i) {
                    continue;
                }
                let clear = edge + half <= w.start_ms.get() || edge >= w.end_ms.get() + half;
                if !clear {
                    return Err(format!("{:?} edge {edge} near word {i} {w:?}", a.key));
                }
            }
        }
    }
    Ok(())
}

#[test]
fn no_cut_is_the_identity() {
    let t = even(5, 500, 2_000);
    let silence = flat(14_000);
    let run = Run {
        cuts: &[],
        t: &t,
        silence: &silence,
        d: 14_000,
    };
    let built = run.all();
    assert_eq!(built.map, TimeMap::identity(DurMs::new(14_000)));
    assert!(built.map.is_identity());
    assert_eq!((built.applied.len(), built.unplaced.len()), (0, 0));
}

#[test]
fn every_join_is_on_the_grid_and_the_map_has_the_kept_spans() {
    let t = even(8, 1_200, 1_400);
    let d = t.words.last().unwrap().end_ms.get() + 1_000;
    let mut cuts: Vec<Cut> = (0..7)
        .map(|k| Cut::Gap {
            after: WordIdx::new(k),
            keep: DurMs::new(400),
        })
        .collect();
    cuts.push(Cut::Lead {
        keep: DurMs::new(250),
    });
    cuts.push(Cut::Trail {
        keep: DurMs::new(400),
    });
    let cuts = valid(model(cuts), &t, d).unwrap();
    let silence = silence_of(&t, d);
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d,
    };
    let built = run.all();
    assert_eq!(built.unplaced, []);
    assert_eq!(built.applied.len(), 9);
    // Lead and Trail make no join; each Gap makes one.
    let joins = built.map.joins();
    assert_eq!(joins.len(), 7);
    assert!(joins.iter().all(|j| on_grid(*j)), "{joins:?}");
    assert_eq!(built.map.out_duration().get(), d - removed(&built));
    edges_clear_of_kept_words(&built, &t, d).unwrap();
    // A pause keeps at least MIN_KEEP_GAP after snapping.
    for a in built.applied.iter().filter(|a| a.kind == CutKind::Gap) {
        let k: usize = a.key.as_str()[4..].parse().unwrap();
        let (w, next) = (&t.words[k], &t.words[k + 1]);
        let kept =
            (a.removed.start.get() - w.end_ms.get()) + (next.start_ms.get() - a.removed.end.get());
        assert!(kept >= 150, "{kept}");
    }
    // Kept times map there and back.
    for w in &t.words {
        let out = built.map.to_out(w.start_ms).unwrap();
        assert_eq!(built.map.to_src(out), SrcPos::At(w.start_ms));
        let out = built.map.to_out(w.end_ms).unwrap();
        assert!(built.map.to_out(w.start_ms).unwrap() < out);
    }
}

#[test]
fn fifty_cuts_have_no_drift() {
    // 51 words of 1.2 s, pauses of 1.4 s: 50 gaps 1.6 s apart, 38% removed.
    let t = even(51, 1_200, 1_400);
    let d = t.words.last().unwrap().end_ms.get() + 300;
    let cuts: Vec<Cut> = (0..50)
        .map(|k| Cut::Gap {
            after: WordIdx::new(k),
            keep: DurMs::new(400),
        })
        .collect();
    let cuts = valid(model(cuts), &t, d).unwrap();
    assert_eq!(cuts.len(), 50);
    let silence = silence_of(&t, d);
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d,
    };
    let built = run.all();
    assert_eq!(built.applied.len(), 50);
    let joins = built.map.joins();
    assert_eq!(joins.len(), 50);
    assert!(joins.iter().all(|j| on_grid(*j)));
    // Each join's program time is its start less everything removed before
    // it, exactly, and the last frame lands in the last kept span.
    let mut before = 0;
    for (a, j) in built.applied.iter().zip(&joins) {
        assert_eq!(j.get(), a.removed.start.get() - before);
        before += a.removed.end.get() - a.removed.start.get();
    }
    let out = built.map.out_duration().get();
    assert_eq!(out, d - before);
    // INV-5: ceil(out × 30 / 1000) frames; the last one plays the last kept span.
    let frames = (u64::from(out) * 30).div_ceil(1_000);
    let last = FrameIdx::new(u32::try_from(frames - 1).unwrap()).to_out_ms();
    assert!(last.get() < out);
    let last_cut_end = built.applied.last().unwrap().removed.end.get();
    assert_eq!(
        built.map.to_src(last),
        SrcPos::At(TimeMs::new(
            last_cut_end + (last.get() - joins.last().unwrap().get())
        ))
    );
}

#[test]
fn no_join_in_or_near_a_kept_word_over_the_labelled_set() {
    let files = labelled().unwrap();
    assert_eq!(files.len(), 31);
    let mut applied = 0;
    for file in &files {
        let d = file.t.words.last().map_or(0, |w| w.end_ms.get()) + 1_000;
        let events = detect(&file.t, &file.p, &file.edits, &DetectorConfig::default());
        let plan = from_rules_cuts(&events, &file.t, DurMs::new(d));
        let (valid, dropped) = validate_clip(
            plan,
            &file.t,
            &file.edits,
            &PlanConfig::default(),
            DurMs::new(d),
        )
        .unwrap();
        assert_eq!(dropped, [], "{}", file.name);
        let cuts = valid.cuts().to_vec();
        let silence = silence_of(&file.t, d);
        let run = Run {
            cuts: &cuts,
            t: &file.t,
            silence: &silence,
            d,
        };
        let built = run.all();
        edges_clear_of_kept_words(&built, &file.t, d)
            .unwrap_or_else(|e| panic!("{}: {e}", file.name));
        assert!(
            built.map.joins().iter().all(|j| on_grid(*j)),
            "{}",
            file.name
        );
        assert_eq!(
            built.map.out_duration().get(),
            d - removed(&built),
            "{}",
            file.name
        );
        applied += built.applied.len();
    }
    assert!(applied >= 62, "{applied}");
}

#[test]
fn a_filler_touching_both_neighbours_is_placed_inside_it() {
    let t = words(&[
        ("so", 1_000, 1_300),
        ("um", 1_300, 1_500),
        ("right.", 1_500, 1_900),
    ]);
    let d = 2_500;
    let filler = Cut::Words {
        range: WordRange {
            start: WordIdx::new(1),
            end: WordIdx::new(2),
        },
        why: CutWhy::Filler,
    };
    let cuts = valid(model(vec![filler]), &t, d).unwrap();
    let silence = flat(d);
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d,
    };
    let built = run.all();
    assert_eq!(built.unplaced, []);
    let a = built.applied.first().unwrap();
    assert_eq!(a.kind, CutKind::Words);
    // Both edges inside the filler, at least 10 ms from "so" and "right.".
    assert!(
        a.removed.start.get() >= 1_310 && a.removed.end.get() <= 1_490,
        "{a:?}"
    );
    assert!(built.map.joins().iter().all(|j| on_grid(*j)));
    edges_clear_of_kept_words(&built, &t, d).unwrap();
    // With the filler switch off, nothing is cut.
    let off = run.with(&BTreeSet::new(), false);
    assert!(off.map.is_identity());
    assert_eq!(off.applied, []);
}

#[test]
fn restoring_a_key_drops_only_it_and_joins_stay_on_the_grid() {
    let t = even(8, 1_200, 1_400);
    let d = t.words.last().unwrap().end_ms.get() + 1_000;
    let cuts: Vec<Cut> = (0..7)
        .map(|k| Cut::Gap {
            after: WordIdx::new(k),
            keep: DurMs::new(400),
        })
        .collect();
    let cuts = valid(model(cuts), &t, d).unwrap();
    let silence = silence_of(&t, d);
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d,
    };
    let before = run.all();
    let restored = before.applied.get(2).unwrap().key.clone();
    let after = run.with(&BTreeSet::from([restored.clone()]), true);
    let mut want = keys(&before);
    want.retain(|k| k != restored.as_str());
    assert_eq!(keys(&after), want);
    assert!(after.map.joins().iter().all(|j| on_grid(*j)));
    assert_eq!(after.map.joins().len(), 6);
}

#[test]
fn no_allowed_point_is_no_quiet_join() {
    // A span inside one long kept word: every grid point within 40 ms is in it.
    let t = words(&[
        ("a", 500, 900),
        ("loooong", 1_000, 3_000),
        ("b.", 3_100, 3_400),
    ]);
    let cut = ValidCut {
        key: CutKey::of(&Cut::Gap {
            after: WordIdx::new(1),
            keep: DurMs::new(400),
        })
        .unwrap(),
        cut: Cut::Gap {
            after: WordIdx::new(1),
            keep: DurMs::new(400),
        },
        removes: Span::new(TimeMs::new(1_800), TimeMs::new(1_900)).unwrap(),
    };
    let silence = flat(4_000);
    let cuts = [cut];
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d: 4_000,
    };
    let built = run.all();
    assert_eq!(
        built.unplaced,
        [(cuts[0].key.clone(), Unplaced::NoQuietJoin)]
    );
    assert!(built.map.is_identity());
    // Through V-7 too: a pause the minimum keep leaves no grid point for.
    let t = words(&[("a", 1_000, 1_300), ("b.", 1_460, 1_800)]);
    let cuts = valid(
        model(vec![Cut::Gap {
            after: WordIdx::new(0),
            keep: DurMs::new(150),
        }]),
        &t,
        2_500,
    )
    .unwrap();
    let silence = flat(2_500);
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d: 2_500,
    };
    let built = run.all();
    assert_eq!(
        built.unplaced.first().map(|u| u.1),
        Some(Unplaced::NoQuietJoin)
    );
}

#[test]
fn a_span_under_the_fade_is_too_short() {
    // The trail's start: 966 is louder than 1000, so 1000 wins; 10 ms remain.
    let t = words(&[("one.", 300, 595)]);
    let d = 1_010;
    let cuts = valid(
        model(vec![Cut::Trail {
            keep: DurMs::new(400),
        }]),
        &t,
        d,
    )
    .unwrap();
    let mut silence = flat(d);
    silence.rms_db_10ms[96] = -20.0;
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d,
    };
    let built = run.all();
    assert_eq!(built.unplaced, [(cuts[0].key.clone(), Unplaced::TooShort)]);
    assert!(built.map.is_identity());
}

#[test]
fn the_quietest_point_wins_and_ties_go_to_the_earlier() {
    let t = even(2, 800, 2_000);
    let d = 5_600;
    let cuts = valid(
        model(vec![Cut::Gap {
            after: WordIdx::new(0),
            keep: DurMs::new(400),
        }]),
        &t,
        d,
    )
    .unwrap();
    // Removes [2000, 3600): start candidates 1966, 2000, 2033.
    let flat_run = flat(d);
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &flat_run,
        d,
    };
    assert_eq!(run.all().applied[0].removed.start.get(), 1_966);
    let mut quiet = flat(d);
    quiet.rms_db_10ms[203] = -90.0;
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &quiet,
        d,
    };
    assert_eq!(run.all().applied[0].removed.start.get(), 2_033);
}

/// Every `.rs` file under `dir`, recursively.
fn sources(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            if !path.ends_with("target") && !path.ends_with("node_modules") {
                sources(&path, out);
            }
        } else if path.extension().is_some_and(|e| e == "rs") {
            out.push(path);
        }
    }
}

#[test]
fn from_segments_is_called_only_by_build() {
    let root = root();
    let mut files = Vec::new();
    for dir in ["crates", "server"] {
        sources(&root.join(dir), &mut files);
    }
    let callers: Vec<String> = files
        .iter()
        .filter(|f| std::fs::read_to_string(f).is_ok_and(|text| text.contains("from_segments(")))
        .filter_map(|f| f.strip_prefix(&root).ok())
        .map(|f| f.to_string_lossy().replace('\\', "/"))
        .filter(|f| !f.contains("/tests/"))
        .collect();
    // The definition, and `build`; tests aside, nothing else.
    let allowed = [
        "crates/offcut-plan/src/timemap.rs",
        "crates/offcut-types/src/timemap.rs",
    ];
    assert!(
        callers.iter().all(|c| allowed.contains(&c.as_str())),
        "{callers:?}"
    );
    assert!(callers.iter().any(|c| c == allowed[0]), "{callers:?}");
}

/// V6.3 (P239a, the founder's CP 4 answer): a `Words` cut whose edges are
/// the heard word edges, with a pause on each side, but no grid point in the
/// 10 ms where the old 40 ms reach met a fade quiet throughout (30 to 40 ms
/// before "um" starts at 1,780 and after it ends at 1,925). It is placed now,
/// in each pause at the grid point nearest the word that is quiet over the
/// whole fade, never past the pause's middle.
#[test]
fn a_word_cut_reaches_into_the_pauses_beside_it_nearest_the_word() {
    let t = words(&[
        ("so", 1_000, 1_300),
        ("um", 1_780, 1_925),
        ("right.", 2_400, 2_800),
    ]);
    let d = 3_200;
    let filler = Cut::Words {
        range: WordRange {
            start: WordIdx::new(1),
            end: WordIdx::new(2),
        },
        why: CutWhy::Filler,
    };
    let cuts = valid(model(vec![filler]), &t, d).unwrap();
    let silence = silence_of(&t, d);
    let run = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d,
    };
    let built = run.all();
    assert_eq!(built.unplaced, []);
    let a = built.applied.first().unwrap();
    assert_eq!(a.kind, CutKind::Words);
    // The nearest grid points quiet over the fade: 1,733 (before "um") and
    // 1,966 (after it, frame 59); the pauses' middles are 1,540 and 2,162.
    assert_eq!((a.removed.start.get(), a.removed.end.get()), (1_733, 1_966));
    assert!(built.map.joins().iter().all(|j| on_grid(*j)));
    edges_clear_of_kept_words(&built, &t, d).unwrap();
}

/// V6.3 (P239a): a pause too short to hold a quiet fade beside the word
/// still leaves the cut unplaced, so nothing is cut into a kept word.
#[test]
fn a_word_cut_with_no_quiet_room_beside_it_is_still_unplaced() {
    let t = words(&[
        ("so", 1_000, 1_740),
        ("um", 1_780, 1_925),
        ("right.", 1_960, 2_400),
    ]);
    let d = 3_000;
    let filler = Cut::Words {
        range: WordRange {
            start: WordIdx::new(1),
            end: WordIdx::new(2),
        },
        why: CutWhy::Filler,
    };
    let cuts = valid(model(vec![filler]), &t, d).unwrap();
    let silence = silence_of(&t, d);
    let built = Run {
        cuts: &cuts,
        t: &t,
        silence: &silence,
        d,
    }
    .all();
    assert_eq!(built.applied, []);
    assert_eq!(built.unplaced.len(), 1);
    assert!(built.map.is_identity());
}
