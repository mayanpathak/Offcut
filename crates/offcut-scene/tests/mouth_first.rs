//! V6.6b (QT25; Night 2, issue 6; the founder's Q3, 2026-12-12: "under the
//! mouth first"): under a look, a stretch's captions that are under the lips
//! stay at the clip's own place, where V6.5's rule took them above the eyes;
//! a face whose lips reach the captions is placed as V6.5 places it; and a
//! scene without a look is the scene it was.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/hook.rs"]
mod hook;
#[allow(dead_code)]
#[path = "common/inputs.rs"]
mod inputs;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::face_zones::{Band, Bands, bands};
use offcut_scene::mouth_first::{LIP_BELOW, lips, under_mouth};
use offcut_scene::{FontSet, Rect, Scene, SceneInput, Theme, build_scene, styles};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, ExportProfile, FaceZone, FrameKey, FrameLayout, FramePath, Hz,
    Look, Orientation, OutMs, ProfileKind, Px, Rotation, StyleId, TimeMap, TimeMs, WordIdx,
};

use inputs::{INPUTS, case};
use scenes::Case;

fn clip(length: u32) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(length),
        display_width: Px::new(1920),
        display_height: Px::new(1080),
        rotation: Rotation::R0,
        orientation: Orientation::Landscape,
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

/// The founder's short of 2026-12-12 at zoom 1.0, read off its frames: eyes
/// at 800 lp, mouth at 1,075, a face 0.36 of the height.
const FOUNDER: FaceZone = FaceZone {
    eyes_y: 0.417,
    mouth_y: 0.56,
    height: 0.36,
};
/// The same face where the punch-ins of 57 s on hold it, zoom 1.31 (eyes at
/// 750 lp, mouth at 1,110), as a frame at 1.0: the bands it has there.
const ZOOMED: FaceZone = FaceZone {
    eyes_y: 0.39,
    mouth_y: 0.578,
    height: 0.47,
};
/// The drills' framing (`face_zones.rs`): a face 0.55 of the height.
const CLOSE: FaceZone = FaceZone {
    eyes_y: 0.42,
    mouth_y: 0.62,
    height: 0.55,
};

/// A look as a clip of a flag build has it: the reveal on.
const LOOK: Look = Look {
    reveal: true,
    ..Look::none()
};

fn one_shot(zone: FaceZone) -> FramePath {
    FramePath::from_stored(vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout: FrameLayout::Single,
        zone: Some(zone),
    }])
}

/// `case` on a 1920 x 1080 recording whose one shot follows `zone`, with
/// `look` given before the path, as `scene_api` gives it.
fn scene(case: &Case, zone: FaceZone, look: Option<Look>) -> Scene {
    let length = case.length;
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &clip(length),
        profile: &ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(1080),
            height: Px::new(1920),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: &TimeMap::identity(DurMs::new(length)),
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    let built = build_scene(input).unwrap();
    let looked = match look {
        Some(look) => built.with_look(look),
        None => built,
    };
    let offset = offcut_types::CropOffset::new(0.0).unwrap();
    looked.with_frame_path(&one_shot(zone), &clip(length), offset)
}

fn silk() -> Case {
    case(&INPUTS[1], StyleId::Silk, BTreeMap::new())
}

fn words_at(scene: &Scene, case: &Case, t: u32) -> Vec<Rect> {
    let words = u32::try_from(case.transcript.words.len()).unwrap();
    (0..words)
        .filter_map(|word| scene.word_box(OutMs::new(t), WordIdx::new(word)))
        .collect()
}

fn close(a: f32, b: f32) -> bool {
    (a - b).abs() < 0.5
}

#[test]
fn the_lips_are_the_mouth_band_to_the_lower_lip_read_through_the_zoom() {
    let landscape = clip(10_000);
    // At 1.0: 0.05 face heights over the mouth's line, 0.04 under it.
    let still = lips(FOUNDER, &landscape, 1.0);
    let (mouth, face) = (0.56 * 1_920.0, 0.36 * 1_920.0);
    assert!(close(still.top, mouth - 0.05 * face), "{still:?}");
    assert!(close(still.bottom, mouth + LIP_BELOW * face), "{still:?}");
    // The mouth band reaches lower: the lips are inside it.
    let band = bands(FOUNDER, &landscape, 1.0).mouth;
    assert!(close(band.top, still.top) && still.bottom < band.bottom);
    // Zoomed to 1.31 about the canvas's middle: every place between.
    let zoomed = lips(FOUNDER, &landscape, 1.31);
    assert!(close(zoomed.top, still.top), "{zoomed:?}");
    assert!(close(zoomed.bottom, 960.0 + (still.bottom - 960.0) * 1.31));
    // The founder's frames: the lips end at 1,147, the band at 1,174.
    assert!(close(zoomed.bottom, 1_147.1), "{zoomed:?}");
    assert!(close(
        bands(FOUNDER, &landscape, 1.31).mouth.bottom,
        1_174.3
    ));
}

#[test]
fn a_block_is_under_the_mouth_when_every_box_is_below_the_lips_and_clear_of_the_eyes() {
    let face = Bands {
        eyes: Band {
            top: 700.0,
            bottom: 800.0,
        },
        mouth: Band {
            top: 1_040.0,
            bottom: 1_175.0,
        },
    };
    let lip = Band {
        top: 1_040.0,
        bottom: 1_147.0,
    };
    let at = |y: f32| Rect {
        x: 280.0,
        y,
        w: 520.0,
        h: 60.0,
    };
    // Into the mouth band's margin, under the lips: under the mouth.
    assert!(under_mouth(&[at(1_160.0), at(1_300.0)], face, lip));
    assert!(under_mouth(&[at(1_147.0)], face, lip));
    // One box on the lips: not.
    assert!(!under_mouth(&[at(1_300.0), at(1_120.0)], face, lip));
    // A box on the eyes, though below the lips (a face that moved): not.
    let low_eyes = Bands {
        eyes: Band {
            top: 1_200.0,
            bottom: 1_260.0,
        },
        ..face
    };
    assert!(!under_mouth(&[at(1_220.0)], low_eyes, lip));
    // No caption: nothing is under the mouth, and nothing moves.
    assert!(!under_mouth(&[], face, lip));
}

#[test]
fn under_a_look_silk_stays_under_the_mouth_of_the_zoomed_face() {
    let case = silk();
    let before = scene(&case, ZOOMED, None);
    let looked = scene(&case, ZOOMED, Some(LOOK));
    // V6.5's rule (no look): the stack's top is in the mouth band, so the
    // stretch goes above the eyes, onto the forehead.
    let own = 1_164.0;
    let moved = before.face_text().unwrap();
    assert_eq!(moved.captions_moved, 1, "{moved:?}");
    assert!(before.caption_block_at(OutMs::new(2_000)).y < own - 400.0);
    // Under the look: the clip's own place, every word under the lips and
    // clear of the eyes, for the whole clip.
    let report = looked.face_text().unwrap();
    assert_eq!(report.captions_moved, 0, "{report:?}");
    let face = bands(ZOOMED, &clip(case.length), 1.0);
    let lip = lips(ZOOMED, &clip(case.length), 1.0);
    let mut words = 0;
    for t in (0..case.length).step_by(50) {
        assert!(close(looked.caption_block_at(OutMs::new(t)).y, own), "{t}");
        for r in words_at(&looked, &case, t) {
            words += 1;
            assert!(r.y >= lip.bottom, "{t}: {r:?} on the lips {lip:?}");
            assert!(face.eyes.over(r) == 0.0, "{t}: {r:?}");
        }
    }
    assert!(words > 0);
    // Some line, with Silk's glow above it, is in the mouth band's margin:
    // what V6.5 moved the stretch for.
    let around = styles::spec(StyleId::Silk).decoration_height();
    let in_margin = (0..case.length).step_by(50).any(|t| {
        words_at(&looked, &case, t).iter().any(|r| {
            let lit = Rect {
                y: r.y - around,
                h: r.h + 2.0 * around,
                ..*r
            };
            face.mouth.over(lit) > 0.0
        })
    });
    assert!(in_margin, "the case reaches the mouth band");
}

#[test]
fn a_face_whose_lips_reach_the_captions_is_placed_as_v6_5_places_it() {
    // The close face's lips end at 1,232: a Silk stack starts above that.
    {
        let zone = CLOSE;
        let case = silk();
        let before = scene(&case, zone, None);
        let looked = scene(&case, zone, Some(LOOK));
        assert_eq!(looked.face_text(), before.face_text());
        for t in (0..case.length).step_by(50) {
            let t = OutMs::new(t);
            assert_eq!(looked.caption_block_at(t), before.caption_block_at(t));
            assert_eq!(looked.frame_at(t), before.frame_at(t), "{t:?}");
        }
    }
}

#[test]
fn without_a_look_and_with_captions_already_clear_nothing_changes() {
    // `Look::none()`: the scene is the scene V6.5 placed, value for value.
    let case = silk();
    let before = scene(&case, ZOOMED, None);
    assert_eq!(scene(&case, ZOOMED, Some(Look::none())), before);
    // Clean's lines start under the mouth band already: both rules keep
    // them, and the frames agree.
    let clean = case_in(StyleId::Clean);
    let (was, now) = (
        scene(&clean, ZOOMED, None),
        scene(&clean, ZOOMED, Some(LOOK)),
    );
    assert_eq!(was.face_text().unwrap().captions_moved, 0);
    assert_eq!(now.face_text(), was.face_text());
    for t in (0..clean.length).step_by(50) {
        let t = OutMs::new(t);
        assert_eq!(now.caption_block_at(t), was.caption_block_at(t));
    }
}

#[test]
fn a_look_given_after_the_path_places_the_texts_again() {
    let case = silk();
    let first = scene(&case, ZOOMED, Some(LOOK));
    let after = scene(&case, ZOOMED, None).with_look(LOOK);
    assert_eq!(after.face_text(), first.face_text());
    for t in (0..case.length).step_by(50) {
        let t = OutMs::new(t);
        assert_eq!(after.caption_block_at(t), first.caption_block_at(t));
    }
    // And back: `Look::none()` after a look is V6.5's placement again.
    let back = after.with_look(Look::none());
    assert_eq!(back.face_text(), scene(&case, ZOOMED, None).face_text());
}

fn case_in(style: StyleId) -> Case {
    case(&INPUTS[1], style, BTreeMap::new())
}
