//! V6.8 (Prompt 389): the kinds of shot a B-roll stands over, and a B-roll, as
//! test inputs. `layers_goldens.rs` and `layers_lists.rs` draw these.
//! Needs `scenes.rs` as the module `scenes`.

use offcut_scene::{FontSet, Scene, SceneInput, Theme, build_scene, build_scene_framed};
use offcut_types::{
    AssetRef, BitsPerSec, Broll, BrollAt, BrollFit, ClipInfo, Cover, DurMs, ExportProfile,
    FrameKey, FrameLayout, FramePath, Hz, NormRect, Orientation, PlacedBy, ProfileKind, Px,
    Rotation, TimeMap, TimeMs, WordIdx,
};

use crate::scenes::Case;

/// The kinds of shot a B-roll can stand over; "covered" is a split whose
/// speaker's window is painted over in the screen.
pub const SHOTS: [&str; 5] = ["plain", "moved", "whole", "split", "covered"];

fn key(at: u32, cx: f32, cut: bool, layout: FrameLayout) -> FrameKey {
    FrameKey {
        at: TimeMs::new(at),
        cx,
        cut,
        layout,
        zone: None,
    }
}

fn path_of(shot: &str) -> Option<FramePath> {
    let keys = match shot {
        "plain" => return None,
        "moved" => vec![
            key(0, 0.3, true, FrameLayout::Single),
            key(4_000, 0.7, false, FrameLayout::Single),
        ],
        "whole" => vec![key(0, 0.5, true, FrameLayout::Fit)],
        "split" | "covered" => vec![key(
            0,
            0.5,
            true,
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
                cover: (shot == "covered").then_some(Cover {
                    rect: NormRect {
                        x: 0.70,
                        y: 0.60,
                        w: 0.25,
                        h: 0.35,
                    },
                    rgb: [30, 60, 90],
                }),
            },
        )],
        other => panic!("no shot {other}"),
    };
    let path = FramePath::from_stored(keys.clone());
    assert_eq!(path.keys().len(), keys.len(), "the keys are a valid path");
    Some(path)
}

/// The scene of `case`, a 1920 x 1080 recording drawn 1080 wide, in `shot`.
pub fn scene(case: &Case, shot: &str) -> Scene {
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
            kind: ProfileKind::Creator,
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
    match path_of(shot) {
        Some(path) => build_scene_framed(input, &path).unwrap(),
        None => build_scene(input).unwrap(),
    }
}

pub fn asset((width, height): (u32, u32), picture: bool) -> AssetRef {
    AssetRef {
        id: "0123456789abcdef".to_owned(),
        picture,
        width: Px::new(width),
        height: Px::new(height),
        rotation: Rotation::R0,
        duration: DurMs::new(if picture { 0 } else { 60_000 }),
        start: DurMs::new(0),
    }
}

/// A person's B-roll of `size` on the words `range`.
pub fn row(range: (u32, u32), size: (u32, u32), fit: BrollFit) -> Broll {
    Broll {
        id: "00ff00ff00ff00ff".to_owned(),
        at: BrollAt::Words {
            start: WordIdx::new(range.0),
            end: WordIdx::new(range.1),
        },
        asset: asset(size, false),
        fit,
        by: PlacedBy::Person,
        off: false,
    }
}
