//! The scene on a cut map (v6.3implementation §10, P223; TS §40.5, DC-5,
//! D-542): a removed word is never captioned and a kept one is captioned at
//! its program time; no caption page is shown across a join (half-open: at
//! the join the page after it shows); a number said across a join is shown
//! as its words; an item whose words are all removed is not drawn, one with
//! a word left is drawn on program time; `summary()` counts the applied gaps
//! and the time removed. Two display lists at a join are snapshots
//! (`cut_map_*`), each read in full before it was accepted. V6.3 (P224,
//! D-552): the jump-cut zoom alternates at the map's joins and a short's join
//! points, none on the identity map; the `Video` command either side of two
//! join points is a snapshot (`join_points_*`).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_plan::timemap::{AppliedCut, CutKind};
use offcut_scene::captions::words;
use offcut_scene::{DrawCmd, FontSet, JUMP_ZOOM, Scene, SceneInput, Theme, build_scene};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    Assembly, BitsPerSec, ClipInfo, CutKey, DurMs, EventKind, ExportProfile, FrameIdx, Hz,
    Orientation, OutMs, ProfileKind, Px, Rotation, Segment, Span, SrcPos, TimeMap, TimeMs, WordIdx,
};
use scenes::{Case, written};

const SENTENCES: [&str; 3] = [
    "We crossed 3,000 users last month.",
    "The first week felt *brutal* for everyone.",
    "Thanks for watching, and see you next week.",
];

fn case() -> Case {
    let case = written("cut_map", &SENTENCES, BTreeMap::new(), |_, _| {});
    assert_eq!(case.name, "cut_map");
    case
}

fn span(start: u32, end: u32) -> Span {
    Span {
        start: TimeMs::new(start),
        end: TimeMs::new(end),
    }
}

/// The map of a recording `length` long with `removed` left out (ascending).
fn without(removed: &[Span], length: u32) -> TimeMap {
    let mut segments = Vec::new();
    let mut from = 0;
    for cut in removed {
        if cut.start.get() > from {
            segments.push(Segment::Source {
                src: span(from, cut.start.get()),
            });
        }
        from = cut.end.get();
    }
    if from < length {
        segments.push(Segment::Source {
            src: span(from, length),
        });
    }
    TimeMap::from_segments(segments).unwrap()
}

fn clip(length: u32) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(length),
        display_width: Px::new(1080),
        display_height: Px::new(1920),
        rotation: Rotation::R0,
        orientation: Orientation::Portrait,
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

fn scene_on(case: &Case, map: &TimeMap) -> Scene {
    build_scene(SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &clip(case.length),
        profile: &ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(1080),
            height: Px::new(1920),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: map,
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    })
    .unwrap()
}

/// The index of the first word whose text is `text`.
fn at(case: &Case, text: &str) -> usize {
    let words = &case.transcript.words;
    words.iter().position(|w| w.text == text).unwrap()
}

/// A gap cut keeping 100 ms each side of the pause after "month.", and a
/// words cut taking out "for" (40 ms from each neighbour), as `build` places
/// them; and what it reports applied.
fn cuts(case: &Case) -> (Vec<Span>, Vec<AppliedCut>) {
    let w = &case.transcript.words;
    let month = at(case, "month.");
    let gap = span(
        w[month].end_ms.get() + 100,
        w[month + 1].start_ms.get() - 100,
    );
    let f = at(case, "for");
    let filler = span(w[f - 1].end_ms.get() + 40, w[f + 1].start_ms.get() - 40);
    let key = |k: &str| serde_json::from_value::<CutKey>(serde_json::json!(k)).unwrap();
    let applied = vec![
        AppliedCut {
            key: key(&format!("gap:{month}")),
            kind: CutKind::Gap,
            removed: gap,
        },
        AppliedCut {
            key: key(&format!("words:{f}")),
            kind: CutKind::Words,
            removed: filler,
        },
    ];
    (vec![gap, filler], applied)
}

fn inside(removed: &[Span], s: Span) -> bool {
    removed.iter().any(|r| r.start < s.end && s.start < r.end)
}

#[test]
fn removed_words_are_not_captioned_and_kept_ones_are_on_program_time() {
    let case = case();
    let (removed, _) = cuts(&case);
    let map = without(&removed, case.length);
    let shown = words(&case.transcript, &BTreeMap::new(), &map);
    let f = WordIdx::new(at(&case, "for") as u32);
    assert!(shown.iter().all(|w| w.word != f), "a removed word is shown");
    for word in &shown {
        let spoken = &case.transcript.words[word.word.get() as usize];
        assert!(!inside(
            &removed,
            span(spoken.start_ms.get(), spoken.end_ms.get())
        ));
        assert_eq!(
            Some(word.start),
            map.to_out(spoken.start_ms),
            "{}",
            word.text
        );
    }
    // Every other word is shown (the number is one caption word).
    let identity = words(
        &case.transcript,
        &BTreeMap::new(),
        &TimeMap::identity(DurMs::new(case.length)),
    );
    assert_eq!(shown.len() + 1, identity.len());
    let scene = scene_on(&case, &map);
    let ranges = scene.chunk_ranges();
    assert!(ranges.iter().all(|(r, _)| !(r.start <= f && f < r.end)));
}

#[test]
fn no_caption_page_is_shown_across_a_join() {
    let case = case();
    let (removed, _) = cuts(&case);
    let map = without(&removed, case.length);
    let joins = map.joins();
    assert_eq!(joins.len(), 2);
    let scene = scene_on(&case, &map);
    let shown = words(&case.transcript, &BTreeMap::new(), &map);
    // Every frame: a word on screen is on the frame's side of every join.
    for frame in 0..scene.frame_count() {
        let t = FrameIdx::new(frame).to_out_ms();
        for word in &shown {
            if scene.word_box(t, word.word).is_none() {
                continue;
            }
            for join in &joins {
                assert_eq!(
                    word.start >= *join,
                    t >= *join,
                    "{} at {} ms, join {} ms",
                    word.text,
                    t.get(),
                    join.get()
                );
            }
        }
    }
    // At each join the page after it is shown, from that instant, and the
    // page before it until then: no blank frame at a cut.
    for join in &joins {
        let before = scene.caption_words(OutMs::new(join.get() - 1));
        assert!(
            !before.is_empty(),
            "nothing shown just before {}",
            join.get()
        );
        let after: Vec<WordIdx> = shown
            .iter()
            .filter(|w| w.start >= *join)
            .map(|w| w.word)
            .collect();
        let first = after[0];
        let (_, from) = scene
            .chunk_ranges()
            .into_iter()
            .find(|(r, _)| r.start == first)
            .expect("a page starts at the first word after a join");
        assert!(from >= *join, "{} < {}", from.get(), join.get());
    }
}

#[test]
fn a_number_said_across_a_join_is_shown_as_its_words() {
    let texts = ["It", "made", "two", "hundred", "fifty", "dollars."];
    let raw: Vec<RawWord> = (0u32..)
        .zip(texts)
        .map(|(i, text)| RawWord {
            text: text.to_owned(),
            start_ms: 500 + i * 400,
            end_ms: 800 + i * 400,
            confidence: 1.0,
        })
        .collect();
    let transcript = normalize_transcript(raw, "test");
    assert_eq!(transcript.numbers.len(), 1, "{:?}", transcript.numbers);
    let identity = words(
        &transcript,
        &BTreeMap::new(),
        &TimeMap::identity(DurMs::new(3_500)),
    );
    let number: Vec<bool> = identity.iter().map(|w| w.number).collect();
    assert_eq!(number, [false, false, true], "{identity:?}");
    assert_eq!(identity[2].text, "$250");
    // 40 ms out of the pause between "hundred" (1,700-2,000) and "fifty".
    let map = without(&[span(2_030, 2_070)], 3_500);
    let split = words(&transcript, &BTreeMap::new(), &map);
    let texts: Vec<&str> = split.iter().map(|w| w.text.as_str()).collect();
    assert_eq!(texts, ["It", "made", "two", "hundred", "fifty", "dollars."]);
    assert!(split.iter().all(|w| !w.number));
    // Removed between two numbers' words but not inside one: shown as before.
    let map = without(&[span(1_230, 1_270)], 3_500);
    assert_eq!(
        words(&transcript, &BTreeMap::new(), &map).len(),
        identity.len()
    );
}

/// The kinds of the items the scene draws, as its summary counts them.
fn drawn(scene: &Scene) -> (u32, u32) {
    let summary = scene.summary();
    (summary.visual_moments, summary.captions_emphasized)
}

#[test]
fn an_item_whose_words_are_all_removed_is_not_drawn() {
    let case = case();
    let kinds: Vec<EventKind> = case.plan.items().iter().map(|i| i.kind).collect();
    assert_eq!(kinds, [EventKind::NumberReveal, EventKind::KeywordPop]);
    let number = &case.plan.items()[0];
    let identity = scene_on(&case, &TimeMap::identity(DurMs::new(case.length)));
    assert_eq!(drawn(&identity), (1, 1));
    // All of the number's span removed: not drawn, and no error.
    let all = span(number.span.start.get() - 20, number.span.end.get() + 20);
    assert_eq!(
        drawn(&scene_on(&case, &without(&[all], case.length))),
        (0, 1)
    );
    // "brutal" removed: its pop is not drawn.
    let w = &case.transcript.words;
    let b = at(&case, "brutal");
    let brutal = span(w[b].start_ms.get() - 20, w[b].end_ms.get() + 20);
    assert_eq!(
        drawn(&scene_on(&case, &without(&[brutal], case.length))),
        (1, 0)
    );
}

#[test]
fn an_item_with_a_word_left_is_drawn_on_program_time() {
    let case = case();
    let number = &case.plan.items()[0];
    assert!(
        number.anchors.end.get() - number.anchors.start.get() >= 2,
        "{number:?}"
    );
    // The number's last anchor word removed, and the span's end with it.
    let w = &case.transcript.words;
    let last = &w[number.anchors.end.get() as usize - 1];
    let cut = span(last.start_ms.get() - 20, last.end_ms.get() + 20);
    let map = without(&[cut], case.length);
    let scene = scene_on(&case, &map);
    assert_eq!(drawn(&scene), (1, 1));
    // Everything before the cut is where it was; after it, 40 ms + the word earlier.
    let before = FrameIdx::new(30).to_out_ms();
    assert_eq!(
        scene.source_at(before),
        SrcPos::At(TimeMs::new(before.get()))
    );
}

#[test]
fn the_summary_counts_the_applied_gaps_and_the_time_removed() {
    let case = case();
    let (removed, applied) = cuts(&case);
    let map = without(&removed, case.length);
    let scene = scene_on(&case, &map).with_applied_cuts(&applied);
    let summary = scene.summary();
    assert_eq!(summary.pauses_shortened, 1, "a words cut is not a pause");
    let total: u32 = removed.iter().map(|r| r.end.get() - r.start.get()).sum();
    assert_eq!(summary.time_removed, DurMs::new(total));
    assert_eq!(scene.duration(), DurMs::new(case.length - total));
    // Without the applied cuts, no pause is counted; the time still is.
    let plain = scene_on(&case, &map).summary();
    assert_eq!(
        (plain.pauses_shortened, plain.time_removed),
        (0, DurMs::new(total))
    );
    // On the identity map: zero, whatever is passed.
    let identity = scene_on(&case, &TimeMap::identity(DurMs::new(case.length)));
    let summary = identity.with_applied_cuts(&applied).summary();
    assert_eq!(summary.time_removed, DurMs::new(0));
    assert_eq!(scenes::build(&case, 1080).summary().pauses_shortened, 0);
}

#[test]
fn the_display_lists_either_side_of_the_words_join() {
    let case = case();
    let (removed, _) = cuts(&case);
    let map = without(&removed, case.length);
    let scene = scene_on(&case, &map);
    let join = map.joins()[1];
    let last_frame_before = OutMs::new(join.get() - 1);
    insta::assert_json_snapshot!("cut_map_before_join", scene.frame_at(last_frame_before));
    insta::assert_json_snapshot!("cut_map_at_join", scene.frame_at(join));
}

/// The `Video` command of the frame at `t`.
fn video(scene: &Scene, t: OutMs) -> DrawCmd {
    scene.frame_at(t).cmds[0].clone()
}

#[test]
fn the_jump_zoom_alternates_at_the_maps_joins_and_never_on_the_identity_map() {
    let case = case();
    let identity = scenes::build(&case, 1080);
    let frames = identity.frame_count();
    assert!((0..frames).all(|f| identity.jump_at(FrameIdx::new(f).to_out_ms()) == 1.0));
    assert_eq!(
        (identity.joins(), identity.join_points()),
        (Vec::new(), &[][..])
    );
    let (removed, _) = cuts(&case);
    let map = without(&removed, case.length);
    let scene = scene_on(&case, &map);
    let joins = scene.joins();
    assert_eq!(joins, map.joins());
    let (first, second) = (joins[0], joins[1]);
    let at = |ms: u32| scene.jump_at(OutMs::new(ms));
    assert_eq!(at(first.get() - 1), 1.0);
    assert_eq!(at(first.get()), JUMP_ZOOM);
    assert_eq!(at(second.get() - 1), JUMP_ZOOM);
    assert_eq!(at(second.get()), 1.0);
    // Only `Video.src` changes: the frame before the first join is the
    // identity scene's frame at the same recording time.
    assert_ne!(
        video(&scene, first),
        video(&scene, OutMs::new(first.get() - 1))
    );
    assert_eq!(
        video(&scene, OutMs::new(0)),
        video(&identity, OutMs::new(0))
    );
}

#[test]
fn a_shorts_join_points_join_the_alternation_and_whole_has_none() {
    let case = case();
    let length = DurMs::new(case.length);
    let plain = scenes::build(&case, 1080);
    // `Assembly::whole`: no join point, the scene unchanged.
    let whole = plain
        .clone()
        .with_join_points(&Assembly::whole(length).joins());
    assert_eq!(whole, plain);
    let points = [TimeMs::new(6_000), TimeMs::new(3_000)];
    let short = plain.clone().with_join_points(&points);
    assert_eq!(short.join_points(), [OutMs::new(3_000), OutMs::new(6_000)]);
    let at = |ms: u32| short.jump_at(OutMs::new(ms));
    assert_eq!(
        (at(2_999), at(3_000), at(5_999), at(6_000)),
        (1.0, JUMP_ZOOM, JUMP_ZOOM, 1.0)
    );
    // On a cut map: a join point the map removed is none; one on a map
    // join counts once; the rest are on program time.
    let (removed, _) = cuts(&case);
    let map = without(&removed, case.length);
    let cut = scene_on(&case, &map);
    let inside = TimeMs::new(removed[0].start.get() + 10);
    let on_join = removed[1].end;
    let after = TimeMs::new(8_000);
    let joined = cut.clone().with_join_points(&[inside, on_join, after]);
    let on_join_out = map.to_out(on_join).unwrap();
    let after_out = map.to_out(after).unwrap();
    assert_eq!(joined.join_points(), [on_join_out, after_out]);
    // Map joins at j0 < j1 = on_join_out, then the point: in, out, in.
    assert_eq!(joined.jump_at(OutMs::new(after_out.get() - 1)), 1.0);
    assert_eq!(joined.jump_at(after_out), JUMP_ZOOM);
}

#[test]
fn the_video_either_side_of_two_join_points() {
    let case = case();
    let short =
        scenes::build(&case, 1080).with_join_points(&[TimeMs::new(3_000), TimeMs::new(6_000)]);
    insta::assert_json_snapshot!("join_points_before", video(&short, OutMs::new(2_999)));
    insta::assert_json_snapshot!("join_points_first", video(&short, OutMs::new(3_000)));
    insta::assert_json_snapshot!("join_points_second", video(&short, OutMs::new(6_000)));
}
