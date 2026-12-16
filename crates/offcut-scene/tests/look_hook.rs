//! V6.7 part T (P359, F8b of 14 December; v6.7implementation §13): under a
//! look, the hook title is clear of the eyes. `0005` opened framed on the
//! face and its title sat across the glasses for 1.2 s. `Scene::with_hook_off_eyes`
//! moves the video's title once, for its whole time, clear of the face, as the
//! poster's title moves (P288c); `Look::none()`, a scene with no face and a
//! title already clear are drawn as before.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/hook.rs"]
mod hook;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::events::hook_title::HOOK_DUR_MS;
use offcut_scene::{DrawCmd, FontSet, Scene, SceneInput, Theme, build_scene_framed};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, ExportProfile, FaceZone, FrameKey, FrameLayout, FramePath, Hz,
    Look, Orientation, OutMs, ProfileKind, Px, Rotation, StyleId, TimeMap, TimeMs,
};

const SENTENCES: [&str; 2] = [
    "The first week felt brutal for everyone.",
    "Thanks for watching, and see you next week.",
];
const HOOK: &str = "There is no linear path";

/// `0005`'s framing: the face big, its eyes high in the picture.
const HIGH: FaceZone = FaceZone {
    eyes_y: 0.20,
    mouth_y: 0.40,
    height: 0.45,
};
/// The drills' framing (`face_zones.rs`): the eyes below the title.
const CLOSE: FaceZone = FaceZone {
    eyes_y: 0.42,
    mouth_y: 0.62,
    height: 0.55,
};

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

fn single(zone: FaceZone) -> FramePath {
    FramePath::from_stored(vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout: FrameLayout::Single,
        zone: Some(zone),
    }])
}

fn hooked() -> scenes::Case {
    let plain = scenes::written("hook", &SENTENCES, BTreeMap::new(), |edit, _| {
        edit.style = StyleId::Clean;
    });
    hook::with_hook(plain, HOOK, 4, Vec::new())
}

/// The scene of `case` on a 1920 x 1080 recording, 1080 wide, framed by `zone`.
fn framed(case: &scenes::Case, zone: FaceZone) -> Scene {
    let input = SceneInput {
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
        time_map: &TimeMap::identity(DurMs::new(case.length)),
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    build_scene_framed(input, &single(zone)).unwrap()
}

fn over_eyes(scene: &Scene) -> bool {
    scene.face_text().unwrap().hook_over_eyes
}

/// The hook's glyph runs drawn at `t`: their text and where they are placed.
fn hook_runs(scene: &Scene, t: u32) -> Vec<(String, f32, f32)> {
    let words: Vec<&str> = HOOK.split_whitespace().collect();
    scene
        .frame_at(OutMs::new(t))
        .cmds
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::GlyphRun {
                text, transform, ..
            } = cmd
                && words.iter().any(|w| w.eq_ignore_ascii_case(text.trim()))
            {
                Some((text.clone(), transform.m[4], transform.m[5]))
            } else {
                None
            }
        })
        .collect()
}

#[test]
fn under_a_look_a_title_across_the_eyes_moves_clear_of_the_face_for_its_whole_time() {
    let case = hooked();
    let before = framed(&case, HIGH);
    assert!(over_eyes(&before), "the case: the title across the eyes");
    let after = before.clone().with_hook_off_eyes(Look::defaults(false));
    assert!(!over_eyes(&after), "moved clear of the eyes");
    // The same title, every run moved by the same amount, and only up or down.
    let (was, now) = (hook_runs(&before, 500), hook_runs(&after, 500));
    assert!(!was.is_empty());
    assert_eq!(was.len(), now.len());
    let dy = now[0].2 - was[0].2;
    assert!(dy.abs() > 1.0, "moved: {dy}");
    for ((text, x, y), (moved, mx, my)) in was.iter().zip(&now) {
        assert_eq!(text, moved);
        assert!((x - mx).abs() < 0.01 && (my - y - dy).abs() < 0.01);
    }
    // Every frame after the title's time, and the frames of its time but for the title, as before.
    for t in (0..HOOK_DUR_MS).step_by(100) {
        let count = |scene: &Scene| scene.frame_at(OutMs::new(t)).cmds.len();
        assert_eq!(count(&before), count(&after), "at {t} ms");
    }
    for t in (HOOK_DUR_MS..case.length).step_by(250) {
        assert_eq!(
            before.frame_at(OutMs::new(t)),
            after.frame_at(OutMs::new(t)),
            "at {t} ms"
        );
    }
}

#[test]
fn without_a_look_or_with_the_title_already_clear_the_scene_is_as_before() {
    let case = hooked();
    let high = framed(&case, HIGH);
    assert_eq!(high.clone().with_hook_off_eyes(Look::none()), high);
    let close = framed(&case, CLOSE);
    assert!(!over_eyes(&close));
    assert_eq!(
        close.clone().with_hook_off_eyes(Look::defaults(false)),
        close
    );
    // A scene with no hook title.
    let plain = scenes::written("plain", &SENTENCES, BTreeMap::new(), |edit, _| {
        edit.style = StyleId::Clean;
    });
    let scene = framed(&plain, HIGH);
    assert_eq!(
        scene.clone().with_hook_off_eyes(Look::defaults(false)),
        scene
    );
}
