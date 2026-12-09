//! V6.6b (v6.6bimplementation D-674, D-682; TS §47.4; Prompt 312): the
//! opening reveal. Over `[0, REVEAL_MS)` a Single frame's video is zoomed
//! and a `Frost` of the whole canvas follows it; a stage's pictures are
//! zoomed, with no frost. From `REVEAL_MS` on every list is the list of the
//! same scene without the reveal, value for value. Motion off draws none.
//! Nothing but the picture moves: the duration, the source positions, the
//! captions and what a point of the canvas is on are the scene's own.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/inputs.rs"]
mod inputs;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::reveal::{REVEAL_MS, REVEAL_ZOOM};
use offcut_scene::{
    CropRect, DisplayList, DrawCmd, FontSet, Rect, Scene, SceneInput, Theme, build_scene_framed,
};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, ExportProfile, FaceZone, FrameKey, FrameLayout, FramePath, Hz,
    Look, NormRect, Orientation, OutMs, ProfileKind, Px, Rotation, StyleId, TimeMap, TimeMs,
    WordIdx,
};

use inputs::{INPUTS, case};
use scenes::Case;

/// A look that asks for the reveal and for nothing else.
const REVEAL: Look = Look {
    progress_bar: false,
    reveal: true,
    glass: false,
};

/// The frames a scene is drawn in.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Shape {
    /// A portrait recording: the plain 9:16 frame.
    Single,
    /// A landscape recording shown whole over its blurred fill.
    Fit,
    /// A landscape recording shown as a screen and its speaker.
    Split,
    /// A Single frame with a close face: its texts are moved off it.
    Face,
}

const SHAPES: [Shape; 4] = [Shape::Single, Shape::Fit, Shape::Split, Shape::Face];

/// The NumberReveal input: its first word starts at 500 ms, after the reveal.
fn number() -> Case {
    case(&INPUTS[0], StyleId::Clean, BTreeMap::new())
}

/// One shot over the whole clip, in the layout of `shape` (`staged_look.rs`).
fn path(shape: Shape) -> FramePath {
    let (layout, zone) = match shape {
        Shape::Single => unreachable!("a portrait recording has no path"),
        Shape::Fit => (FrameLayout::Fit, None),
        Shape::Split => (
            FrameLayout::Split {
                top: NormRect {
                    x: 0.0,
                    y: 0.0,
                    w: 1.0,
                    h: 1.0,
                },
                bottom: NormRect {
                    x: 0.70,
                    y: 0.60,
                    w: 0.25,
                    h: 0.35,
                },
                cover: None,
            },
            None,
        ),
        Shape::Face => (
            FrameLayout::Single,
            Some(FaceZone {
                eyes_y: 0.42,
                mouth_y: 0.62,
                height: 0.55,
            }),
        ),
    };
    let path = FramePath::from_stored(vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout,
        zone,
    }]);
    assert_eq!(path.keys().len(), 1, "the key is a valid path");
    path
}

/// The scene of `case` in `shape`, 1080 wide, with the watermark (so that a
/// frame of the opening holds more than its video), without the reveal.
fn scene(case: &Case, shape: Shape) -> Scene {
    if shape == Shape::Single {
        return scenes::build_with(case, 1080, true);
    }
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &ClipInfo {
            duration: DurMs::new(case.length),
            display_width: Px::new(1920),
            display_height: Px::new(1080),
            rotation: Rotation::R0,
            orientation: Orientation::Landscape,
            is_vfr: false,
            video_codec_string: "avc1.640028".to_owned(),
            audio_codec_string: "mp4a.40.2".to_owned(),
            audio_sample_rate: Hz::new(48_000),
            audio_channels: 2,
        },
        profile: &ExportProfile {
            kind: ProfileKind::Free,
            width: Px::new(1080),
            height: Px::new(1920),
            watermark: true,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: &TimeMap::identity(DurMs::new(case.length)),
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    build_scene_framed(input, &path(shape)).unwrap()
}

/// The time of each output frame of `scene`, at 30 a second.
fn frames(scene: &Scene) -> impl Iterator<Item = OutMs> {
    (0..scene.frame_count()).map(|n| OutMs::new(n * 1_000 / 30))
}

fn videos(list: &DisplayList) -> Vec<CropRect> {
    let src = |cmd: &DrawCmd| {
        if let DrawCmd::Video { src, .. } = cmd {
            Some(*src)
        } else {
            None
        }
    };
    list.cmds.iter().filter_map(src).collect()
}

fn frosts(list: &DisplayList) -> Vec<(Rect, f32)> {
    let frost = |cmd: &DrawCmd| {
        if let DrawCmd::Frost { rect, opacity, .. } = cmd {
            Some((*rect, *opacity))
        } else {
            None
        }
    };
    list.cmds.iter().filter_map(frost).collect()
}

fn centre(r: CropRect) -> (f32, f32) {
    (r.x + r.w / 2.0, r.y + r.h / 2.0)
}

fn near(a: f32, b: f32) -> bool {
    (a - b).abs() < 1e-2
}

#[test]
fn from_the_reveals_end_every_frame_is_the_frame_without_it() {
    let case = number();
    for shape in SHAPES {
        let plain = scene(&case, shape);
        let revealed = plain.clone().with_reveal(REVEAL, true);
        assert!(revealed.reveals() && !plain.reveals(), "{shape:?}");
        let mut compared = 0;
        for t in frames(&plain).filter(|t| t.get() >= REVEAL_MS) {
            assert_eq!(
                revealed.frame_at(t),
                plain.frame_at(t),
                "{shape:?} at {t:?}"
            );
            compared += 1;
        }
        assert!(compared > 60, "{shape:?}: {compared} frames");
        // The very millisecond it ends, and each one of the frame after.
        for ms in REVEAL_MS..REVEAL_MS + 34 {
            let t = OutMs::new(ms);
            assert_eq!(revealed.frame_at(t), plain.frame_at(t), "{shape:?} at {ms}");
        }
        // And before it the picture is not the plain one.
        for t in frames(&plain).filter(|t| t.get() < REVEAL_MS) {
            assert_ne!(
                revealed.frame_at(t),
                plain.frame_at(t),
                "{shape:?} at {t:?}"
            );
        }
    }
}

#[test]
fn a_single_frame_opens_zoomed_under_an_opaque_frost_of_the_whole_canvas() {
    let case = number();
    for shape in [Shape::Single, Shape::Face] {
        let plain = scene(&case, shape);
        let revealed = plain.clone().with_reveal(REVEAL, true);
        let (was, now) = (
            plain.frame_at(OutMs::new(0)),
            revealed.frame_at(OutMs::new(0)),
        );
        let (DrawCmd::Video { src: before, .. }, DrawCmd::Video { src: after, .. }) =
            (&was.cmds[0], &now.cmds[0])
        else {
            panic!("{shape:?}: the video first");
        };
        // The video's zoom is multiplied by `REVEAL_ZOOM`, about its centre.
        assert!(near(after.w, before.w / REVEAL_ZOOM), "{after:?}");
        assert!(near(after.h, before.h / REVEAL_ZOOM), "{after:?}");
        let ((ax, ay), (bx, by)) = (centre(*after), centre(*before));
        assert!(near(ax, bx) && near(ay, by), "{after:?} of {before:?}");
        // Right after it, the frost: the whole canvas, opaque, undimmed,
        // with no plain colour for a device without the blur.
        let DrawCmd::Frost {
            rect,
            radius,
            opacity,
            dim,
            plain: panel,
        } = &now.cmds[1]
        else {
            panic!("{shape:?}: the frost after the video: {:?}", now.cmds[1]);
        };
        let canvas = Rect {
            x: 0.0,
            y: 0.0,
            w: 1080.0,
            h: 1920.0,
        };
        assert_eq!((*rect, *radius, *opacity, *dim), (canvas, 0.0, 1.0, 0.0));
        assert_eq!(panel.a, 0, "{shape:?}: no plain panel");
        // Everything over the picture is the frame's own (the watermark).
        assert_eq!(now.cmds[2..], was.cmds[1..], "{shape:?}");
        assert!(
            was.cmds.len() > 1,
            "{shape:?}: the frame holds the watermark"
        );
        // The video's other members are untouched.
        let rest = |list: &DisplayList| {
            let DrawCmd::Video {
                slot,
                dst,
                opacity,
                mask,
                ..
            } = &list.cmds[0]
            else {
                panic!("{shape:?}: the video first");
            };
            (*slot, *dst, *opacity, mask.clone())
        };
        assert_eq!(rest(&now), rest(&was), "{shape:?}");
    }
}

#[test]
fn the_picture_sharpens_and_comes_back_frame_by_frame() {
    let case = number();
    let plain = scene(&case, Shape::Single);
    let revealed = plain.clone().with_reveal(REVEAL, true);
    let mut last = (0.0, 2.0);
    let mut drawn = 0;
    for t in frames(&plain).filter(|t| t.get() < REVEAL_MS) {
        let list = revealed.frame_at(t);
        let (width, frost) = (videos(&list)[0].w, frosts(&list));
        assert_eq!(frost.len(), 1, "one frost at {t:?}");
        assert!(width > last.0 && frost[0].1 < last.1, "{t:?}: {width}");
        assert!(
            width < videos(&plain.frame_at(t))[0].w,
            "{t:?}: still zoomed"
        );
        last = (width, frost[0].1);
        drawn += 1;
    }
    // 500 ms at 30 frames a second.
    assert_eq!(drawn, 15);
    assert!(last.1 > 0.0 && last.1 < 0.05, "nearly clear: {}", last.1);
}

#[test]
fn a_stage_opens_with_its_pictures_zoomed_and_no_frost() {
    let case = number();
    for (shape, pictures) in [(Shape::Fit, 1), (Shape::Split, 2)] {
        let plain = scene(&case, shape);
        let revealed = plain.clone().with_reveal(REVEAL, true);
        for t in frames(&plain).filter(|t| t.get() < REVEAL_MS) {
            let (was, now) = (plain.frame_at(t), revealed.frame_at(t));
            assert!(frosts(&now).is_empty(), "{shape:?} at {t:?}: no frost");
            assert_eq!(now.cmds.len(), was.cmds.len(), "{shape:?} at {t:?}");
            let (before, after) = (videos(&was), videos(&now));
            assert_eq!(after.len(), pictures, "{shape:?}");
            let (zoom, _) = offcut_scene::reveal::at(t).unwrap();
            for (after, before) in after.iter().zip(&before) {
                assert!(near(after.w, before.w / zoom), "{shape:?} at {t:?}");
                assert!(near(after.h, before.h / zoom), "{shape:?} at {t:?}");
                // A stage's picture never shows more of the source than it did.
                assert!(after.x >= before.x && after.y >= before.y);
                assert!(after.x + after.w <= before.x + before.w + 1e-3);
            }
            // Everything but the pictures' sources is the frame's own.
            for (after, before) in now.cmds.iter().zip(&was.cmds) {
                if !matches!(after, DrawCmd::Video { .. }) {
                    assert_eq!(after, before, "{shape:?} at {t:?}");
                }
            }
        }
        let (zoom, _) = offcut_scene::reveal::at(OutMs::new(0)).unwrap();
        assert_eq!(zoom, REVEAL_ZOOM);
    }
}

#[test]
fn motion_off_or_a_look_without_it_draws_no_reveal() {
    let case = number();
    for shape in SHAPES {
        let plain = scene(&case, shape);
        // D-674: the reveal belongs to Motion.
        let still = plain.clone().with_reveal(REVEAL, false);
        let unasked = plain.clone().with_reveal(Look::none(), true);
        assert_eq!(still, plain, "{shape:?}: Motion off");
        assert_eq!(unasked, plain, "{shape:?}: the look does not ask");
        assert!(!still.reveals() && !unasked.reveals());
        for t in frames(&plain).take(14) {
            assert_eq!(still.frame_at(t), plain.frame_at(t), "{shape:?} at {t:?}");
        }
        // And Motion switched off takes a reveal away again.
        let revealed = plain.clone().with_reveal(REVEAL, true);
        assert_eq!(revealed.with_reveal(REVEAL, false), plain, "{shape:?}");
    }
}

#[test]
fn only_the_picture_moves() {
    let case = number();
    for shape in SHAPES {
        let plain = scene(&case, shape);
        let revealed = plain.clone().with_reveal(REVEAL, true);
        assert_eq!(revealed.duration(), plain.duration(), "{shape:?}");
        assert_eq!(revealed.frame_count(), plain.frame_count(), "{shape:?}");
        assert_eq!(revealed.video_crop(), plain.video_crop(), "{shape:?}");
        assert_eq!(revealed.chunk_ranges(), plain.chunk_ranges(), "{shape:?}");
        assert_eq!(revealed.caption_block(), plain.caption_block());
        for ms in [0, 33, 200, REVEAL_MS - 1, REVEAL_MS, 1_905] {
            let t = OutMs::new(ms);
            assert_eq!(revealed.source_at(t), plain.source_at(t), "{shape:?}");
            assert_eq!(revealed.caption_words(t), plain.caption_words(t));
            // What a point of the canvas is on: the first frames' too.
            for y in (0..1_920).step_by(96) {
                for x in (0..1_080).step_by(108) {
                    let at = (x as f32, y as f32);
                    assert_eq!(
                        revealed.hit(t, at.0, at.1),
                        plain.hit(t, at.0, at.1),
                        "{shape:?} at {ms}: {at:?}"
                    );
                }
            }
            for word in 0..6 {
                let word = WordIdx::new(word);
                assert_eq!(revealed.word_box(t, word), plain.word_box(t, word));
            }
        }
        // A poster is taken after the first spoken word's first 500 ms
        // (`short-poster.ts`): the frame it draws there is the plain one.
        let poster = OutMs::new(1_000);
        assert_eq!(revealed.poster_frame(poster), plain.poster_frame(poster));
    }
}

/// P327c (CP 3): the shape frame's 2 seconds are counted from the reveal's
/// end (`offcut-plan/src/validate_shape.rs`, which cannot read this crate):
/// its constant is the reveal's length.
#[test]
fn the_plan_s_opening_is_the_reveal_s_length() {
    assert_eq!(offcut_plan::validate_shape::SHAPE_OPEN_MS, REVEAL_MS);
}
