//! V6.5.1 (D-637 as changed): a shot shown whole (Fit) or split draws what a
//! Single shot of the same scene draws, in its own places. Every frame of a
//! Fit or a Split scene has as many texts and visuals as the same frame of
//! the scene with no path (nothing is hidden by the layout), and each picture
//! is zoomed by the scale the Single frame's crop has then: the camera's
//! drift, the plan's `PunchIn` and the jump zoom at the time map's joins;
//! in a Split (the founder's V651-A6) the plan's zoom is the speaker's alone,
//! the screen keeping the drift and the jump zoom. Every visual of the event
//! zone is drawn above the caption block on screen, inside the safe area, and
//! in a Split inside the screen's picture, its words on a panel (V651-A7).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/all_kinds.rs"]
mod all_kinds;
#[allow(dead_code)]
#[path = "common/hook.rs"]
mod hook;
#[allow(dead_code)]
#[path = "common/inputs.rs"]
mod inputs;
#[allow(dead_code)]
#[path = "common/labeled.rs"]
mod labeled;
#[allow(dead_code)]
#[path = "common/model.rs"]
mod model;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::{
    CropRect, DisplayList, DrawCmd, FontSet, Rect, Scene, SceneInput, Theme, build_scene,
    build_scene_framed, zone_panel,
};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, EventId, EventKind, ExportProfile, FrameKey, FrameLayout,
    FramePath, Hz, ItemParams, Label, ListPoint, NormRect, Orientation, OutMs, PlanItem,
    ProfileKind, Px, QuantityRef, Rotation, Segment, Span, StyleId, TimeMap, TimeMs, WordIdx,
    WordRange, ZoomMotion, ZoomScale,
};

use inputs::{INPUTS, case};
use scenes::Case;

fn clip(width: u32, height: u32, length: u32) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(length),
        display_width: Px::new(width),
        display_height: Px::new(height),
        rotation: Rotation::R0,
        orientation: Orientation::Landscape,
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

fn scene(case: &Case, map: &TimeMap, frame: Option<&FramePath>) -> Scene {
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &clip(1920, 1080, case.length),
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
    };
    match frame {
        Some(frame) => build_scene_framed(input, frame).unwrap(),
        None => build_scene(input).unwrap(),
    }
}

fn whole_clip(layout: FrameLayout) -> FramePath {
    let key = FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout,
        zone: None,
    };
    FramePath::from_stored(vec![key])
}

/// The screen is the whole frame; the speaker's window low on its right.
fn split_layout() -> FrameLayout {
    let part = |x, y, w, h| NormRect { x, y, w, h };
    FrameLayout::Split {
        top: part(0.0, 0.0, 1.0, 1.0),
        bottom: part(0.70, 0.60, 0.25, 0.35),
        cover: None,
    }
}

fn words(start: u32, end: u32) -> WordRange {
    WordRange {
        start: WordIdx::new(start),
        end: WordIdx::new(end),
    }
}

fn label(text: &str) -> Label {
    serde_json::from_value(serde_json::json!(text)).unwrap()
}

fn item(id: u64, kind: EventKind, (start, end): (u32, u32), params: ItemParams) -> PlanItem {
    PlanItem {
        id: EventId::new(id),
        kind,
        anchors: words(start, end),
        params,
        confidence: None,
    }
}

/// A strong snap zoom on the words `at`.
fn zoom(at: (u32, u32)) -> PlanItem {
    let params = ItemParams::PunchIn {
        scale: ZoomScale::Strong,
        motion: ZoomMotion::Snap,
    };
    item(9_200, EventKind::PunchIn, at, params)
}

/// `input`'s transcript with Motion on and a model's plan of `items`, every
/// one kept.
fn with_items(input: usize, items: Vec<PlanItem>) -> Case {
    let mut case = case(&INPUTS[input], StyleId::Clean, BTreeMap::new());
    case.edit.enhance.motion = true;
    let count = items.len();
    let case = model::with_model_items(case, items);
    assert_eq!(
        case.plan.items().len(),
        count,
        "{}: every item kept",
        case.name
    );
    case
}

/// "We crossed 3,000 users last month.": "3,000" counted up.
fn number_item() -> PlanItem {
    let params = ItemParams::NumberReveal {
        value: QuantityRef { words: words(2, 3) },
        label: Some(label("users")),
    };
    item(9_201, EventKind::NumberReveal, (2, 4), params)
}

/// The number, the list and the from-to, each with a zoom, Motion on; the
/// reference transcript's hook, emphases, emoji, icons and two zooms.
fn cases() -> Vec<Case> {
    cases_with(true)
}

/// `cases()`, without their zooms when `zooms` is false.
fn cases_with(zooms: bool) -> Vec<Case> {
    let kept = |items: Vec<PlanItem>| -> Vec<PlanItem> {
        items
            .into_iter()
            .filter(|item| zooms || item.kind != EventKind::PunchIn)
            .collect()
    };
    let list = ItemParams::ListReveal {
        header: Some(label("3 reasons")),
        items: [(6, "Fast"), (10, "Cheap"), (14, "Simple")]
            .iter()
            .map(|&(at, text)| ListPoint {
                at: WordIdx::new(at),
                label: label(text),
            })
            .collect(),
    };
    let from_to = ItemParams::FromTo {
        from: QuantityRef { words: words(4, 6) },
        to: QuantityRef { words: words(7, 9) },
        label: Some(label("build")),
    };
    let reference = if zooms {
        all_kinds::reference(StyleId::Clean)
    } else {
        let case = labeled::case("a01-scriptA", |edit, _| {
            edit.style = StyleId::Clean;
            edit.enhance.motion = true;
        });
        let (text, accent) = all_kinds::HOOK;
        hook::with_hook(case, text, accent, kept(all_kinds::items()))
    };
    vec![
        with_items(0, kept(vec![number_item(), zoom((0, 2))])),
        with_items(
            1,
            kept(vec![
                item(9_202, EventKind::ListReveal, (2, 18), list),
                zoom((18, 20)),
            ]),
        ),
        with_items(
            2,
            kept(vec![
                item(9_203, EventKind::FromTo, (3, 9), from_to),
                zoom((0, 2)),
            ]),
        ),
        reference,
    ]
}

/// The recording with 600 ms removed after its first second: one join.
fn one_join(length: u32) -> TimeMap {
    let span = |start: u32, end: u32| Span {
        start: TimeMs::new(start),
        end: TimeMs::new(end),
    };
    TimeMap::from_segments(vec![
        Segment::Source {
            src: span(0, 1_000),
        },
        Segment::Source {
            src: span(1_600, length),
        },
    ])
    .unwrap()
}

/// Every 100 ms of the program.
fn times(scene: &Scene) -> impl Iterator<Item = OutMs> {
    (0..scene.duration().get()).step_by(100).map(OutMs::new)
}

fn src_of(cmd: &DrawCmd) -> CropRect {
    let DrawCmd::Video { src, .. } = cmd else {
        panic!("a picture: {cmd:?}");
    };
    *src
}

/// The commands of `staged` after its fill, pictures and cover, without the
/// visuals' panels (`panels`).
fn texts(staged: &Scene, list: &DisplayList, t: OutMs) -> Vec<DrawCmd> {
    let stage = staged.stage_at(t).expect("a staged frame");
    let skip = 1 + stage.pictures.len() + usize::from(stage.cover.is_some());
    list.cmds[skip..]
        .iter()
        .filter(|cmd| !zone_panel::is_panel(cmd))
        .cloned()
        .collect()
}

/// The visuals' panels in `list`.
fn panels(list: &DisplayList) -> Vec<Rect> {
    list.cmds
        .iter()
        .filter(|cmd| zone_panel::is_panel(cmd))
        .filter_map(|cmd| {
            if let DrawCmd::FillRect { rect, .. } = cmd {
                Some(*rect)
            } else {
                None
            }
        })
        .collect()
}

fn near(a: f32, b: f32) -> bool {
    (a - b).abs() < 0.01
}

#[test]
fn a_fit_or_split_frame_draws_every_text_and_visual_of_the_single_frame() {
    for case in cases() {
        let map = one_join(case.length);
        let plain = scene(&case, &map, None);
        for layout in [FrameLayout::Fit, split_layout()] {
            let staged = scene(&case, &map, Some(&whole_clip(layout)));
            let mut visuals = 0;
            for t in times(&plain) {
                let (was, now) = (plain.frame_at(t), staged.frame_at(t));
                let drawn = texts(&staged, &now, t);
                assert_eq!(
                    drawn.len(),
                    was.cmds.len() - 1,
                    "{} {layout:?} at {t:?}: every text and visual drawn",
                    case.name
                );
                visuals += usize::from(was.cmds.len() > 1);
            }
            assert!(visuals > 0, "{}", case.name);
        }
    }
}

#[test]
fn a_fit_or_split_picture_moves_as_the_single_frame_does() {
    for (case, unzoomed) in cases().into_iter().zip(cases_with(false)) {
        let map = one_join(case.length);
        let plain = scene(&case, &map, None);
        // The same Single frame without the plan's zooms: the drift and the
        // jump zoom, a Split's screen's scale (V651-A6).
        let drift = scene(&unzoomed, &map, None);
        let crop = plain.video_crop();
        for layout in [FrameLayout::Fit, split_layout()] {
            let staged = scene(&case, &map, Some(&whole_clip(layout)));
            let (mut zoomed, mut speaker_only) = (0, 0);
            for t in times(&plain) {
                let full = crop.w / src_of(&plain.frame_at(t).cmds[0]).w;
                let screen = crop.w / src_of(&drift.frame_at(t).cmds[0]).w;
                zoomed += usize::from(full > 1.0);
                let stage = staged.stage_at(t).unwrap();
                let list = staged.frame_at(t);
                let split = stage.pictures.len() > 1;
                speaker_only += usize::from(split && full > screen + 0.01);
                for (i, picture) in stage.pictures.iter().enumerate() {
                    let scale = if split && i == 0 { screen } else { full };
                    let src = src_of(&list.cmds[1 + i]);
                    let base = picture.src;
                    assert!(
                        (src.w - base.w / scale).abs() < 0.05
                            && (src.h - base.h / scale).abs() < 0.05,
                        "{} {layout:?} picture {i} at {t:?}: {src:?} is {base:?} zoomed {scale}",
                        case.name
                    );
                    assert!(
                        src.x >= base.x - 0.01
                            && src.y >= base.y - 0.01
                            && src.x + src.w <= base.x + base.w + 0.01
                            && src.y + src.h <= base.y + base.h + 0.01,
                        "{} {layout:?} picture {i} at {t:?}: inside its part",
                        case.name
                    );
                }
            }
            assert!(zoomed > 10, "{}: the Single frame zooms", case.name);
            if layout != FrameLayout::Fit {
                assert!(
                    speaker_only > 0,
                    "{}: the plan's zoom is the speaker's",
                    case.name
                );
            }
        }
    }
}

/// The top and bottom of each glyph run's baseline and of each filled
/// rectangle in `cmds`.
fn spans(cmds: &[DrawCmd]) -> Vec<(f32, f32)> {
    cmds.iter()
        .filter_map(|cmd| match cmd {
            DrawCmd::GlyphRun { transform, .. } => Some((transform.m[5], transform.m[5])),
            DrawCmd::FillRect { rect, .. } => Some((rect.y, rect.y + rect.h)),
            DrawCmd::FillPath { .. }
            | DrawCmd::PushLayer { .. }
            | DrawCmd::PopLayer
            | DrawCmd::Video { .. }
            | DrawCmd::Image { .. }
            | DrawCmd::Frost { .. }
            | DrawCmd::Backdrop { .. } => None,
        })
        .collect()
}

/// The places in the commands over the video of the Single frame at `t`
/// (its list after the video) of the event zone's visuals: what is drawn
/// above its caption block. A Fit or Split frame draws them at the same
/// places of its own list after the pictures (every text and visual drawn,
/// in the same order).
fn zone_visuals(plain: &Scene, t: OutMs) -> Vec<usize> {
    let top = plain.caption_block().y;
    let list = plain.frame_at(t);
    list.cmds[1..]
        .iter()
        .enumerate()
        .filter(|(_, cmd)| {
            let span = spans(std::slice::from_ref(*cmd));
            span.first().is_some_and(|(_, to)| *to <= top + 0.5)
        })
        .map(|(i, _)| i)
        .collect()
}

fn picked(cmds: &[DrawCmd], at: &[usize]) -> Vec<DrawCmd> {
    at.iter().map(|i| cmds[*i].clone()).collect()
}

#[test]
fn a_zone_visual_is_above_the_captions_on_screen_and_in_the_screen_of_a_split() {
    // The number, the list and the from-to (no hook).
    for case in &cases()[..3] {
        let map = one_join(case.length);
        let plain = scene(case, &map, None);
        for layout in [FrameLayout::Fit, split_layout()] {
            let staged = scene(case, &map, Some(&whole_clip(layout)));
            let mut checked = 0;
            for t in times(&plain) {
                let list = staged.frame_at(t);
                let visual = &picked(&texts(&staged, &list, t), &zone_visuals(&plain, t));
                let block: Rect = staged.caption_block_at(t);
                // The safe area's top: a Fit's band, a Split's screen.
                let top = offcut_scene::frame_layout::STAGE_TOP;
                for (from, to) in spans(visual) {
                    checked += 1;
                    assert!(
                        from >= top - 0.5 && to <= block.y + 0.5,
                        "{} {layout:?} at {t:?}: {from}..{to} not between {top} and {}",
                        case.name,
                        block.y
                    );
                }
            }
            assert!(checked > 0, "{} {layout:?}: a visual is drawn", case.name);
        }
    }
}

#[test]
fn the_same_zone_visual_is_as_large_in_a_split_as_in_a_single_frame() {
    // The list (its panel's height) in a 16:9 screen: room at full size.
    let case = &cases()[1];
    let map = one_join(case.length);
    let plain = scene(case, &map, None);
    let split = scene(case, &map, Some(&whole_clip(split_layout())));
    let height = |list: &[DrawCmd]| {
        let all = spans(list);
        let top = all.iter().map(|s| s.0).fold(f32::MAX, f32::min);
        let bottom = all.iter().map(|s| s.1).fold(f32::MIN, f32::max);
        bottom - top
    };
    let mut compared = 0;
    for t in times(&plain) {
        let (was, now) = (plain.frame_at(t), split.frame_at(t));
        let at = zone_visuals(&plain, t);
        let single = &picked(&was.cmds[1..], &at);
        let staged = &picked(&texts(&split, &now, t), &at);
        if spans(single).is_empty() || spans(staged).is_empty() {
            continue;
        }
        compared += 1;
        assert!(
            near(height(single), height(staged)),
            "{t:?}: {} is {}",
            height(staged),
            height(single)
        );
    }
    assert!(compared > 0, "the list is drawn in the split");
}

#[test]
fn the_words_of_a_zone_visual_sit_on_a_panel_in_a_split_and_on_none_in_a_fit() {
    // The number, the list and the from-to (V651-A7).
    for case in &cases()[..3] {
        let map = one_join(case.length);
        let plain = scene(case, &map, None);
        for layout in [FrameLayout::Fit, split_layout()] {
            let staged = scene(case, &map, Some(&whole_clip(layout)));
            let split = layout != FrameLayout::Fit;
            let mut backed = 0;
            for t in times(&plain) {
                let list = staged.frame_at(t);
                let visual = picked(&texts(&staged, &list, t), &zone_visuals(&plain, t));
                let on = panels(&list);
                if !split || visual.is_empty() {
                    assert!(on.is_empty(), "{} {layout:?} at {t:?}: no panel", case.name);
                    continue;
                }
                assert_eq!(on.len(), 1, "{} at {t:?}: one panel", case.name);
                let panel = on[0];
                for (from, to) in spans(&visual) {
                    assert!(
                        panel.y <= from && to <= panel.y + panel.h,
                        "{} at {t:?}: {from}..{to} on {panel:?}",
                        case.name
                    );
                }
                backed += 1;
            }
            assert_eq!(backed > 0, split, "{} {layout:?}", case.name);
        }
    }
}
