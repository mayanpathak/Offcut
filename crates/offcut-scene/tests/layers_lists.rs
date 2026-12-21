//! V6.8 (v6.8implementation §1.6, D-846; Prompt 389): a render can never fail
//! because of a B-roll. Over every kind of the look, on every kind of shot, on
//! glass and without it, in both fits, at ten instants of its time, the list
//! of a B-roll's frame is one the renderer draws. Its own rules are written
//! here again (`composite::video_of`, `layered::layers_of`,
//! `frost::frosted_of`), because the scene crate does not know the renderer:
//! a list they refuse would be a frame answered with `Unsupported`.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/layers.rs"]
mod layers;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use offcut_scene::layers::SceneLayers;
use offcut_scene::{CropRect, DisplayList, DrawCmd, Rect};
use offcut_types::{BrollFit, Look, OutMs, StyleId};

use layers::{SHOTS, row, scene};
use look::{LookInput, look_case};

const INPUTS: [LookInput; 13] = [
    look::LIST_BUILDER,
    look::NUMBER_MOMENT,
    look::NUMBER_MOMENT_BAR,
    look::QUOTE_CARD,
    look::VERSUS,
    look::BIG_EMOJI,
    look::DEFINITION_CARD,
    look::STEP_TRACKER,
    look::TIMELINE,
    look::CHECKLIST,
    look::KINETIC_MOMENT,
    look::SHAPE_FRAME,
    look::TRANSITION,
];

/// One opaque picture, with no mask, inside the canvas, of a part of its source.
fn is_drawable(cmd: &DrawCmd) -> bool {
    let DrawCmd::Video {
        src: CropRect { x, y, w, h },
        dst,
        opacity,
        mask,
        ..
    } = cmd
    else {
        return false;
    };
    let Rect {
        x: left,
        y: top,
        w: wide,
        h: high,
    } = dst;
    let part =
        *x >= 0.0 && *y >= 0.0 && *w > 0.0 && *h > 0.0 && x + w <= 1_920.0 && y + h <= 1_080.0;
    let inside = *left >= 0.0 && *top >= 0.0 && left + wide <= 1_080.0 && top + high <= 1_920.0;
    *opacity == 1.0 && mask.is_none() && part && inside
}

/// Whether the renderer draws `list`: a picture first, or a fill and then a
/// picture; after them neither, and no glass over a fill.
fn is_drawn(list: &DisplayList) -> bool {
    let fill = matches!(list.cmds.first(), Some(DrawCmd::Backdrop { .. }));
    let (pictures, over) = list.cmds.split_at(1 + usize::from(fill));
    let picture = |cmd: &DrawCmd| matches!(cmd, DrawCmd::Video { .. } | DrawCmd::Backdrop { .. });
    let glass = |cmd: &DrawCmd| matches!(cmd, DrawCmd::Frost { .. });
    pictures.last().is_some_and(is_drawable)
        && !over.iter().any(|cmd| picture(cmd) || fill && glass(cmd))
}

#[test]
fn every_list_with_a_b_roll_is_one_the_renderer_draws() {
    let (mut drawn, mut whole_under_glass) = (0, 0);
    for input in &INPUTS {
        let case = look_case(input, StyleId::Clean);
        let words = u32::try_from(case.transcript.words.len()).unwrap();
        for shot in SHOTS {
            for glass in [false, true] {
                let scene = scene(&case, shot).with_look(Look {
                    glass,
                    ..Look::none()
                });
                for fit in [BrollFit::Cover, BrollFit::Whole] {
                    // The whole clip in stretches of 8 words; placement keeps what fits.
                    let rows: Vec<_> = (0..words.div_ceil(8))
                        .map(|n| row((n * 8, n * 8 + 8), (1920, 1080), fit))
                        .collect();
                    let layers =
                        SceneLayers::of(&scene, &case.transcript.words, &rows, false, true);
                    for b in layers.placed() {
                        let (from, until) = (b.span.start.get(), b.span.end.get());
                        for n in 0..10 {
                            let t = OutMs::new(from + (until - 1 - from) * n / 9);
                            let list = layers.broll_list(&scene, t).unwrap();
                            assert!(is_drawn(&list), "{}, {shot}, {fit:?}, {t:?}", input.name);
                            drawn += 1;
                            whole_under_glass += usize::from(glass && fit == BrollFit::Whole);
                        }
                    }
                }
            }
        }
    }
    assert!(drawn > 1_000 && whole_under_glass > 200, "{drawn}");
}
