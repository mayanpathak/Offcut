//! V6.5 (P288c; the founder at CP 2, 2026-12-05, of posters 3 and 9:
//! "Fix the poster only"): a short's poster draws the hook title off the
//! face; the video's frames keep it where they have it.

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

use offcut_scene::face_zones::bands;
use offcut_scene::poster_title::TITLE_GAP;
use offcut_scene::safe_area::SAFE_AREA;
use offcut_scene::{DrawCmd, FontSet, Scene, SceneInput, Theme, build_scene_framed};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, ExportProfile, FaceZone, FrameKey, FrameLayout, FramePath, Hz,
    Orientation, OutMs, ProfileKind, Px, Rotation, StyleId, TimeMap, TimeMs,
};

use inputs::{INPUTS, case};
use scenes::Case;

fn landscape(length: u32) -> ClipInfo {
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

fn hooked() -> Case {
    hook::with_hook(
        case(&INPUTS[3], StyleId::Clean, BTreeMap::new()),
        "The one thing nobody tells you",
        3,
        Vec::new(),
    )
}

/// `case` on a 1920 x 1080 recording, 1080 wide, framed by one shot of
/// `layout` with `zone`.
fn scene(case: &Case, layout: FrameLayout, zone: Option<FaceZone>) -> Scene {
    let frame = FramePath::from_stored(vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout,
        zone,
    }]);
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &landscape(case.length),
        profile: &ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(1080),
            height: Px::new(1920),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: &TimeMap::identity(DurMs::new(case.length)),
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    build_scene_framed(input, &frame).unwrap()
}

/// The baseline of each glyph run, with its text.
fn baselines(cmds: &[DrawCmd]) -> Vec<(String, f32)> {
    cmds.iter()
        .filter_map(|cmd| {
            if let DrawCmd::GlyphRun {
                text, transform, ..
            } = cmd
            {
                Some((text.clone(), transform.m[5]))
            } else {
                None
            }
        })
        .collect()
}

/// Eyes high in the frame, under the title at the top of the safe area.
const HIGH: FaceZone = FaceZone {
    eyes_y: 0.2,
    mouth_y: 0.4,
    height: 0.55,
};

#[test]
fn a_posters_title_over_the_eyes_goes_under_the_mouth_and_the_video_keeps_it() {
    let case = hooked();
    let framed = scene(&case, FrameLayout::Single, Some(HIGH));
    let t = OutMs::new(500);
    let video = framed.frame_at(t);
    let poster = framed.poster_frame(t);
    // The video's frame is as it was (questions 9 and 10: "Yes, but it is fine").
    assert!(framed.face_text().unwrap().hook_over_eyes);
    assert_ne!(poster, video);
    assert_eq!(poster.cmds.first(), video.cmds.first(), "the same picture");
    assert_eq!(poster.cmds.len(), video.cmds.len());
    // Every line of the title moved down by the same amount, at its own size.
    let (was, now) = (baselines(&video.cmds), baselines(&poster.cmds));
    assert!(!was.is_empty() && was.len() == now.len());
    let dy = now[0].1 - was[0].1;
    assert!(dy > 0.0, "{dy}");
    for ((text, y0), (same, y1)) in was.iter().zip(&now) {
        assert_eq!(text, same);
        assert!((y1 - y0 - dy).abs() < 1e-3, "{text}: {y0} -> {y1}");
    }
    // Under the mouth, with room, inside the safe area.
    let face = bands(HIGH, &landscape(case.length), 1.0);
    for (text, y) in &now {
        assert!(*y > face.mouth.bottom + TITLE_GAP, "{text} at {y}");
        assert!(*y < SAFE_AREA.y + SAFE_AREA.h, "{text} at {y}");
    }
}

#[test]
fn a_poster_is_the_videos_frame_where_the_title_is_clear_or_not_shown() {
    let case = hooked();
    let t = OutMs::new(500);
    // A face low enough that the title is clear of it.
    let low = FaceZone {
        eyes_y: 0.42,
        mouth_y: 0.62,
        height: 0.55,
    };
    let clear = scene(&case, FrameLayout::Single, Some(low));
    assert_eq!(clear.poster_frame(t), clear.frame_at(t));
    // No face in the path.
    let none = scene(&case, FrameLayout::Single, None);
    assert_eq!(none.poster_frame(t), none.frame_at(t));
    // A shot shown whole has its own place for the title.
    let fit = scene(&case, FrameLayout::Fit, Some(HIGH));
    assert_eq!(fit.poster_frame(t), fit.frame_at(t));
    // After the title: the video's frame.
    let framed = scene(&case, FrameLayout::Single, Some(HIGH));
    let late = OutMs::new(case.length - 100);
    assert_eq!(framed.poster_frame(late), framed.frame_at(late));
}
