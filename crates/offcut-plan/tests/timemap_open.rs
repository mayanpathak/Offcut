#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! V6.7 part T (P358, F8a of 14 December; v6.7implementation §13, DC-39):
//! `with_open_at_speech` starts a short with the look within 150 ms of its
//! first word. The live short `0030` spoke 1.24 s in (a laugh before
//! "Supporting", at 957.5 s of `two-80lpa`). The first segment starts later by
//! whole 100 ms steps, so every later join keeps its place on the program
//! grid; nothing else of the map moves, and a map that already opens on its
//! word, opens on a hold, or has no word in its first segment is left as built.

use offcut_plan::timemap::{OPEN_LEAD_MAX, OPEN_STEP_MS, with_open_at_speech};
use offcut_types::{DurMs, FrameIdx, OutMs, Segment, Span, TimeMap, TimeMs, Transcript};

fn src(start: u32, end: u32) -> Segment {
    Segment::Source {
        src: Span {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
        },
    }
}

/// A short's recording whose words start at `starts`, each 300 ms long.
fn said(starts: &[u32]) -> Transcript {
    let words: Vec<_> = starts
        .iter()
        .map(|s| serde_json::json!({ "text": "word", "start_ms": s, "end_ms": s + 300, "confidence": 1.0 }))
        .collect();
    let end = starts.last().copied().unwrap_or(0) + 300;
    serde_json::from_value(serde_json::json!({
        "words": words,
        "sentences": [{ "words": { "start": 0, "end": starts.len() }, "start_ms": starts[0], "end_ms": end }],
        "numbers": [],
        "model_version": "test",
    }))
    .unwrap()
}

/// A map with two cuts, as `build` makes them, on the program grid.
fn cut_map() -> TimeMap {
    TimeMap::from_segments(vec![src(0, 4_000), src(4_600, 9_000), src(9_500, 12_000)]).unwrap()
}

fn first_start(map: &TimeMap) -> u32 {
    match map.segments().first() {
        Some(Segment::Source { src }) => src.start.get(),
        other => panic!("{other:?}"),
    }
}

/// Where the program plays the recording's `at`.
fn out(map: &TimeMap, at: u32) -> u32 {
    let span = Span {
        start: TimeMs::new(at),
        end: TimeMs::new(at + 1),
    };
    map.out_span(span).unwrap().start.get()
}

#[test]
fn the_open_s_numbers() {
    assert_eq!(OPEN_LEAD_MAX, DurMs::new(150));
    // Three frames at 30 fps.
    assert_eq!(OPEN_STEP_MS, 100);
    assert_eq!(FrameIdx::new(3).to_out_ms(), OutMs::new(100));
}

#[test]
fn a_late_first_word_is_brought_within_150_ms_by_whole_steps() {
    // `0030`: the word 1,240 ms in. And the edges of the rule.
    for (word, moved) in [
        (1_240, 1_100),
        (151, 100),
        (250, 100),
        (251, 200),
        (1_830, 1_700),
    ] {
        for map in [TimeMap::identity(DurMs::new(12_000)), cut_map()] {
            let opened = with_open_at_speech(&map, &said(&[word, 2_000, 5_000])).unwrap();
            assert_eq!(first_start(&opened), moved, "{word}");
            let lead = out(&opened, word);
            assert!(lead > 50 && lead <= 150, "{word}: {lead} ms");
            assert_eq!(
                opened.out_duration().get(),
                map.out_duration().get() - moved,
                "{word}"
            );
            // The later segments are the map's own.
            assert_eq!(opened.segments()[1..], map.segments()[1..], "{word}");
        }
    }
}

#[test]
fn every_later_join_stays_on_the_program_grid() {
    let map = cut_map();
    let opened = with_open_at_speech(&map, &said(&[1_240, 2_000, 5_000])).unwrap();
    let grid = |ms: u32| (0..=400u32).any(|k| FrameIdx::new(k).to_out_ms().get() == ms);
    for at in [4_600, 9_500] {
        let (before, after) = (out(&map, at), out(&opened, at));
        assert!(grid(before), "{at}: {before}");
        assert!(grid(after), "{at}: {after} is off the grid");
        assert_eq!(before - after, 1_100);
    }
}

#[test]
fn a_map_that_opens_on_its_word_or_cannot_be_opened_is_left_as_built() {
    let map = cut_map();
    // Within 150 ms, at the start, or before the map's first segment (a word cut away).
    for starts in [[150, 2_000, 5_000], [0, 2_000, 5_000], [90, 2_000, 5_000]] {
        assert_eq!(
            with_open_at_speech(&map, &said(&starts)),
            None,
            "{starts:?}"
        );
    }
    // A first segment with no word in it: the word is after its end.
    let late = TimeMap::from_segments(vec![src(0, 1_000), src(3_000, 12_000)]).unwrap();
    assert_eq!(with_open_at_speech(&late, &said(&[3_500, 5_000])), None);
    // A map that opens on a hold.
    let held = TimeMap::from_segments(vec![
        Segment::Hold {
            at: TimeMs::new(0),
            dur: DurMs::new(500),
        },
        src(0, 12_000),
    ]);
    if let Ok(held) = held {
        assert_eq!(with_open_at_speech(&held, &said(&[1_240])), None);
    }
}

#[test]
fn a_first_segment_that_starts_later_is_opened_from_its_own_start() {
    // A cut already removed the recording's first 600 ms; a word before it is not the first.
    let map = TimeMap::from_segments(vec![src(600, 4_000), src(4_600, 12_000)]).unwrap();
    let opened = with_open_at_speech(&map, &said(&[300, 1_400, 5_000])).unwrap();
    assert_eq!(first_start(&opened), 1_300);
    assert_eq!(out(&opened, 1_400), 100);
}

// V6.7 part T (P358, F8a): `opened_at_speech` reports what the open removed as the lead cut, so
// the scene's length check (the clip less what was removed) and the program's sound agree.

use std::collections::BTreeSet;

use offcut_plan::timemap::{AppliedCut, BuiltMap, CutKind, Unplaced, opened_at_speech};
use offcut_types::{Cut, CutKey};

fn lead_key() -> CutKey {
    CutKey::of(&Cut::Lead {
        keep: DurMs::new(100),
    })
    .unwrap()
}

fn removed(kind: CutKind, key: &str, start: u32, end: u32) -> AppliedCut {
    let key = match key {
        "lead" => lead_key(),
        _ => CutKey::of(&Cut::Trail {
            keep: DurMs::new(100),
        })
        .unwrap(),
    };
    AppliedCut {
        key,
        kind,
        removed: Span {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
        },
    }
}

/// The clip less the union of what `applied` removed, as `set_scene` reads it.
fn program_of(clip: u32, applied: &[AppliedCut]) -> u32 {
    let mut spans: Vec<_> = applied
        .iter()
        .map(|cut| (cut.removed.start.get(), cut.removed.end.get()))
        .collect();
    spans.sort_unstable();
    let (mut gone, mut until) = (0, 0);
    for (start, end) in spans {
        gone += end.saturating_sub(start.max(until));
        until = until.max(end);
    }
    clip - gone
}

#[test]
fn an_unplaced_lead_becomes_the_open_and_the_program_length_agrees() {
    // `0030`: the lead found no quiet join (the laugh), the map opens at 0, the word at 1240.
    let map = TimeMap::from_segments(vec![src(0, 4_000), src(4_600, 12_000)]).unwrap();
    let built = BuiltMap {
        map,
        applied: vec![removed(CutKind::Trail, "trail", 4_000, 4_600)],
        unplaced: vec![(lead_key(), Unplaced::NoQuietJoin)],
    };
    let open = opened_at_speech(built, &said(&[1_240, 2_000]), &BTreeSet::new());
    assert_eq!(first_start(&open.map), 1_100);
    assert_eq!(
        open.applied,
        vec![
            removed(CutKind::Lead, "lead", 0, 1_100),
            removed(CutKind::Trail, "trail", 4_000, 4_600),
        ]
    );
    assert!(open.unplaced.is_empty());
    assert_eq!(
        open.map.out_duration().get(),
        program_of(12_000, &open.applied)
    );
}

#[test]
fn a_placed_lead_grows_to_where_the_open_starts() {
    let map = TimeMap::from_segments(vec![src(500, 6_000)]).unwrap();
    let built = BuiltMap {
        map,
        applied: vec![removed(CutKind::Lead, "lead", 0, 500)],
        unplaced: Vec::new(),
    };
    let open = opened_at_speech(built, &said(&[1_000]), &BTreeSet::new());
    assert_eq!(first_start(&open.map), 900);
    assert_eq!(open.applied, vec![removed(CutKind::Lead, "lead", 0, 900)]);
    assert_eq!(
        open.map.out_duration().get(),
        program_of(6_000, &open.applied)
    );
}

#[test]
fn a_kept_lead_or_an_early_word_leaves_the_built_map() {
    let built = BuiltMap {
        map: cut_map(),
        applied: Vec::new(),
        unplaced: vec![(lead_key(), Unplaced::NoQuietJoin)],
    };
    // The cuts list's "keep" on the lead.
    let kept = BTreeSet::from([lead_key()]);
    assert_eq!(
        opened_at_speech(built.clone(), &said(&[1_240]), &kept),
        built
    );
    // A first word within 150 ms.
    assert_eq!(
        opened_at_speech(built.clone(), &said(&[150]), &BTreeSet::new()),
        built
    );
}
