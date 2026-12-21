//! V6.8 (v6.8implementation §9, D-874, DC-54; Prompt 409): the join zoom on
//! finished scenes. Without it every list is the one given. With it, a join
//! between two moments zooms the picture and frosts the canvas from 130 ms
//! before the cut to 170 ms after it, and nothing else of the list changes;
//! none near a wipe, a shape, the hook, the end card or a B-roll, and none
//! where a side is shown whole or split. The goldens: the picture and the
//! frost before it, at 25, 50 and 75% of it, and after it.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/layers.rs"]
mod layers;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use offcut_scene::layers::SceneLayers;
use offcut_scene::layers::config::{ZOOM_AFTER_MS, ZOOM_BEFORE_MS};
use offcut_scene::{CropRect, DisplayList, DrawCmd, Rect, Scene};
use offcut_types::{BrollFit, OutMs, StyleId, TimeMs};

use layers::{row, scene};
use look::{SHAPE_FRAME, TRANSITION, build_held, hooked_case, look_case};
use scenes::Case;

/// Where the `nth` sentence of `case` starts, in ms.
fn sentence_start(case: &Case, nth: usize) -> u32 {
    let first = case.transcript.sentences[nth].words.start.get() as usize;
    case.transcript.words[first].start_ms.get()
}

/// The first word of the `nth` sentence.
fn first_word(case: &Case, nth: usize) -> u32 {
    case.transcript.sentences[nth].words.start.get()
}

/// `scene` of `case` in `shot`, with one join at `join` ms.
fn joined(case: &Case, shot: &str, join: u32) -> Scene {
    scene(case, shot).with_join_points(&[TimeMs::new(join)])
}

fn zooming(case: &Case, scene: &Scene) -> SceneLayers {
    SceneLayers::of(scene, &case.transcript.words, &[], true, true)
}

/// The list at `t` as the render door draws it: the scene's, then the layers'.
fn drawn(layers: &SceneLayers, scene: &Scene, t: u32) -> DisplayList {
    layers.over(scene, scene.frame_at(OutMs::new(t)), OutMs::new(t))
}

fn video_src(list: &DisplayList) -> CropRect {
    match list.cmds.first() {
        Some(DrawCmd::Video { src, .. }) => *src,
        other => panic!("a list that starts with its video, not {other:?}"),
    }
}

fn frost(list: &DisplayList) -> Option<(Rect, f32)> {
    match list.cmds.get(1) {
        Some(DrawCmd::Frost { rect, opacity, .. }) => Some((*rect, *opacity)),
        _ => None,
    }
}

/// The plain case: a wipe on the second sentence's first word, the join at the third's start.
fn plain() -> (Case, u32) {
    let case = look_case(&TRANSITION, StyleId::Clean);
    let join = sentence_start(&case, 2);
    (case, join)
}

#[test]
fn without_it_or_without_motion_every_list_is_the_one_given() {
    let (case, join) = plain();
    let scene = joined(&case, "plain", join);
    let words = &case.transcript.words;
    for layers in [
        SceneLayers::of(&scene, words, &[], false, true),
        SceneLayers::of(&scene, words, &[], true, false),
        SceneLayers::none(),
    ] {
        assert!(!layers.zooms());
        for t in (0..case.length).step_by(10) {
            assert_eq!(
                drawn(&layers, &scene, t),
                scene.frame_at(OutMs::new(t)),
                "{t}"
            );
        }
    }
    // A short of one moment has no join: nothing zooms.
    assert!(!zooming(&case, &layers::scene(&case, "plain")).zooms());
}

#[test]
fn the_goldens_before_at_25_50_and_75_percent_and_after() {
    let (case, join) = plain();
    let scene = joined(&case, "plain", join);
    let layers = zooming(&case, &scene);
    assert_eq!(layers.joins(), [OutMs::new(join)]);
    let whole = ZOOM_BEFORE_MS + ZOOM_AFTER_MS;
    let start = join - ZOOM_BEFORE_MS;
    let instants = [
        ("before", start - 1),
        ("25%", start + whole / 4),
        ("50%", start + whole / 2),
        ("75%", start + whole * 3 / 4),
        ("after", join + ZOOM_AFTER_MS),
    ];
    let mut goldens = Vec::new();
    for (name, t) in instants {
        let list = drawn(&layers, &scene, t);
        let src = video_src(&list);
        let into = i64::from(t) - i64::from(start);
        goldens.push((name, into, src, frost(&list).map(|(_, opacity)| opacity)));
    }
    insta::assert_debug_snapshot!("join_zoom_goldens", goldens);
    // Outside it, the list given.
    for (_, t) in [instants[0], instants[4]] {
        assert_eq!(drawn(&layers, &scene, t), scene.frame_at(OutMs::new(t)));
    }
}

#[test]
fn only_the_picture_moves_only_closer_about_its_middle_under_a_frost_of_the_canvas() {
    let (case, join) = plain();
    let scene = joined(&case, "plain", join);
    let layers = zooming(&case, &scene);
    let mut peak = (0.0_f32, 0.0_f32);
    for t in join - ZOOM_BEFORE_MS..join + ZOOM_AFTER_MS {
        let given = scene.frame_at(OutMs::new(t));
        let list = drawn(&layers, &scene, t);
        let (was, now) = (video_src(&given), video_src(&list));
        assert!(now.w <= was.w && now.h <= was.h, "{t}: only closer");
        assert!(
            (now.x + now.w / 2.0 - (was.x + was.w / 2.0)).abs() < 0.01,
            "{t}"
        );
        assert!(
            (now.y + now.h / 2.0 - (was.y + was.h / 2.0)).abs() < 0.01,
            "{t}"
        );
        let (rect, opacity) = frost(&list).unwrap();
        assert_eq!(
            (rect.x, rect.y, rect.w, rect.h),
            (0.0, 0.0, 1_080.0, 1_920.0)
        );
        // Every command after the picture is the scene's own, value for value.
        let Some(DrawCmd::Video { dst, .. }) = list.cmds.first() else {
            panic!()
        };
        let Some(DrawCmd::Video { dst: was_dst, .. }) = given.cmds.first() else {
            panic!()
        };
        assert_eq!(dst, was_dst, "{t}");
        assert_eq!(list.cmds[2..], given.cmds[1..], "{t}");
        let zoom = was.w / now.w;
        peak = (peak.0.max(zoom), peak.1.max(opacity));
    }
    // Strongest at the cut: §9's 1.18 and 0.9.
    let at_cut = drawn(&layers, &scene, join);
    let zoom = video_src(&scene.frame_at(OutMs::new(join))).w / video_src(&at_cut).w;
    assert!(
        (zoom - 1.18).abs() < 0.001 && (frost(&at_cut).unwrap().1 - 0.9).abs() < 0.001,
        "{zoom}"
    );
    assert!(
        (peak.0 - zoom).abs() < 0.001 && (peak.1 - 0.9).abs() < 0.001,
        "{peak:?}"
    );
}

#[test]
fn none_near_a_wipe_a_shape_the_hook_the_end_card_or_a_b_roll() {
    // The wipe on the second sentence's first word.
    let wiped = look_case(&TRANSITION, StyleId::Clean);
    let at_wipe = sentence_start(&wiped, 1);
    assert!(
        !zooming(&wiped, &joined(&wiped, "plain", at_wipe)).zooms(),
        "a wipe"
    );
    // Inside the shape's words.
    let shaped = look_case(&SHAPE_FRAME, StyleId::Clean);
    let in_shape = shaped.transcript.words[10].start_ms.get();
    assert!(
        !zooming(&shaped, &joined(&shaped, "plain", in_shape)).zooms(),
        "a shape"
    );
    // Its third sentence is clear of both: there it zooms.
    let clear = sentence_start(&shaped, 2);
    assert!(
        zooming(&shaped, &joined(&shaped, "plain", clear)).zooms(),
        "clear of the shape"
    );
    // Under the hook title, its wipe far away on the last sentence (word 16); without the hook the same join zooms.
    let hooked = hooked_case(&TRANSITION, "How I edit a week in an hour", 16);
    assert!(
        !zooming(&hooked, &joined(&hooked, "plain", 1_000)).zooms(),
        "the hook"
    );
    let (case, _) = plain();
    assert!(
        zooming(&case, &joined(&case, "plain", 1_000)).zooms(),
        "no hook"
    );
    // Within 200 ms of the end card.
    let (case, _) = plain();
    let held = build_held(&case, 1_080, false);
    let until = case.length;
    let near_end = held.clone().with_join_points(&[TimeMs::new(until - 100)]);
    assert!(!zooming(&case, &near_end).zooms(), "the end card");
    // A B-roll that ends 100 ms before the join.
    let (case, _) = plain();
    let words = &case.transcript.words;
    let last = first_word(&case, 2);
    let broll = [row((last - 4, last), (1_920, 1_080), BrollFit::Cover)];
    let alone = SceneLayers::of(&layers::scene(&case, "plain"), words, &broll, false, true);
    let join = alone.placed()[0].span.end.get() + 100;
    let scene = joined(&case, "plain", join);
    let layers = SceneLayers::of(&scene, words, &broll, true, true);
    assert_eq!(layers.placed().len(), 1, "{:?}", layers.refused());
    assert!(!layers.zooms(), "a B-roll");
    // The same B-roll switched off is no B-roll: the join zooms.
    let off = broll.clone().map(|mut b| {
        b.off = true;
        b
    });
    assert!(SceneLayers::of(&scene, words, &off, true, true).zooms());
}

#[test]
fn a_side_shown_whole_or_split_keeps_the_bare_cut_and_a_moved_shot_zooms() {
    let (case, join) = plain();
    for shot in ["whole", "split", "covered"] {
        let scene = joined(&case, shot, join);
        let layers = zooming(&case, &scene);
        assert!(!layers.zooms(), "{shot}");
        for t in join - ZOOM_BEFORE_MS..join + ZOOM_AFTER_MS {
            assert_eq!(
                drawn(&layers, &scene, t),
                scene.frame_at(OutMs::new(t)),
                "{shot} {t}"
            );
        }
    }
    assert!(zooming(&case, &joined(&case, "moved", join)).zooms());
}
