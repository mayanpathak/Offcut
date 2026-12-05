//! V6.5 (v6.5implementation D-633, DC-9, §10): the framed scene.
//! `build_scene_framed` with no path is `build_scene`'s scene, value for
//! value, for every case `display_list_snapshots.rs` draws; with a path only
//! the main video's `src` moves: still for one key, eased between two, a
//! jump at a `cut` key, on the recording's clock when the map removes a
//! part, shifted by the person's offset and kept inside the frame; and a
//! clip that is not wider than 9:16 is not moved at all.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

// The inputs of `display_list_snapshots.rs`, built as it builds them.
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

use offcut_scene::framing::{crop_rect, crop_rect_at, loses_sides};
use offcut_scene::{
    CropRect, DisplayList, DrawCmd, FontSet, Scene, SceneInput, Theme, build_scene,
    build_scene_framed,
};
use offcut_types::{
    BitsPerSec, CaptionPlacement, ClipInfo, CropOffset, DurMs, EmojiId, EmojiPlace, EmphasisSize,
    EventId, EventKind, ExportProfile, FrameKey, FrameLayout, FramePath, Hz, IconId, ItemParams,
    Orientation, OutMs, PlanItem, ProfileKind, Px, Rotation, Segment, Span, StyleId, TimeMap,
    TimeMs, Treatment, WordIdx, WordRange,
};

use inputs::{INPUTS, STYLES, case};
use scenes::Case;

const ALL_STYLES: [StyleId; 4] = [StyleId::Clean, StyleId::Bold, StyleId::Tech, StyleId::Glow];

fn clip(width: u32, height: u32, length: u32) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(length),
        display_width: Px::new(width),
        display_height: Px::new(height),
        rotation: Rotation::R0,
        orientation: if width > height {
            Orientation::Landscape
        } else {
            Orientation::Portrait
        },
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

fn landscape(length: u32) -> ClipInfo {
    clip(1920, 1080, length)
}

fn profile(watermark: bool) -> ExportProfile {
    ExportProfile {
        kind: ProfileKind::Creator,
        width: Px::new(1080),
        height: Px::new(1920),
        watermark,
        video_bitrate: BitsPerSec::new(8_000_000),
        audio_bitrate: BitsPerSec::new(160_000),
    }
}

/// What a scene of `case` is built from, but for the path.
struct Setup<'a> {
    case: &'a Case,
    clip: ClipInfo,
    watermark: bool,
    map: TimeMap,
}

impl<'a> Setup<'a> {
    fn of(case: &'a Case, clip: ClipInfo) -> Setup<'a> {
        Setup {
            case,
            clip,
            watermark: false,
            map: TimeMap::identity(DurMs::new(case.length)),
        }
    }

    /// The scene of the frozen entry.
    fn plain(&self) -> Scene {
        self.with(|input| build_scene(input).unwrap())
    }

    /// The scene of V6.5's entry, with `frame`.
    fn framed(&self, frame: &FramePath) -> Scene {
        self.with(|input| build_scene_framed(input, frame).unwrap())
    }

    fn with(&self, build: impl FnOnce(SceneInput<'_>) -> Scene) -> Scene {
        build(SceneInput {
            transcript: &self.case.transcript,
            plan: &self.case.plan,
            edit: &self.case.edit,
            clip: &self.clip,
            profile: &profile(self.watermark),
            time_map: &self.map,
            theme: &Theme::default_for(self.case.edit.style),
            fonts: &FontSet::embedded(),
        })
    }
}

fn key(at: u32, cx: f32, cut: bool) -> FrameKey {
    FrameKey {
        at: TimeMs::new(at),
        cx,
        cut,
        layout: FrameLayout::Single,
        zone: None,
    }
}

fn path(keys: &[FrameKey]) -> FramePath {
    let path = FramePath::from_stored(keys.to_vec());
    assert_eq!(path.keys().len(), keys.len(), "the keys are a valid path");
    path
}

/// The main video's `src` of a list: its first command.
fn src(list: &DisplayList) -> CropRect {
    match list.cmds.first() {
        Some(DrawCmd::Video { src, .. }) => *src,
        other => panic!("the first command is not the video: {other:?}"),
    }
}

fn src_at(scene: &Scene, t: u32) -> CropRect {
    src(&scene.frame_at(OutMs::new(t)))
}

/// A model's item on the word `word` of `base`'s transcript.
fn item(word: u32, kind: EventKind, params: ItemParams) -> PlanItem {
    PlanItem {
        id: EventId::new(9_200),
        kind,
        anchors: WordRange {
            start: WordIdx::new(word),
            end: WordIdx::new(word + 1),
        },
        params,
        confidence: None,
    }
}

fn word_of(case: &Case, text: &str) -> u32 {
    case.transcript
        .words
        .iter()
        .position(|w| w.text == text)
        .unwrap() as u32
}

/// Every case `display_list_snapshots.rs` builds a scene of, test by test,
/// and the six labeled clips.
fn snapshot_cases() -> Vec<Case> {
    let mut cases = Vec::new();
    // Each style (and Glow) with each kind.
    for style in ALL_STYLES {
        for input in &INPUTS {
            cases.push(case(input, style, BTreeMap::new()));
        }
    }
    // A word edit that changes a number.
    let edits = BTreeMap::from([(WordIdx::new(2), "5,000".to_owned())]);
    cases.push(case(&INPUTS[0], StyleId::Clean, edits));
    // Every item turned off.
    cases.push(scenes::written(
        INPUTS[0].name,
        INPUTS[0].sentences,
        BTreeMap::new(),
        |edit, plan| {
            for item in plan.items() {
                edit.event_overrides.insert(item.id, false);
            }
        },
    ));
    let input = &INPUTS[3];
    for style in ALL_STYLES {
        let base = case(input, style, BTreeMap::new());
        let (brutal, everyone) = (word_of(&base, "brutal"), word_of(&base, "everyone."));
        // Each treatment of an emphasis, and the punch word.
        let emphases = [
            (Treatment::Colour, EmphasisSize::Normal),
            (Treatment::Underline, EmphasisSize::Normal),
            (Treatment::Highlight, EmphasisSize::Normal),
            (Treatment::Colour, EmphasisSize::Punch),
        ];
        for (treatment, size) in emphases {
            let params = ItemParams::Emphasis {
                word: WordIdx::new(brutal),
                treatment,
                size,
            };
            cases.push(model::with_model_items(
                case(input, style, BTreeMap::new()),
                vec![item(brutal, EventKind::Emphasis, params)],
            ));
        }
        // The emoji in its three places, and the icon.
        let emoji = |word: u32, place| {
            let params = ItemParams::Emoji {
                word: WordIdx::new(word),
                emoji: EmojiId::Fire,
                place,
            };
            item(word, EventKind::Emoji, params)
        };
        let icon = item(
            brutal,
            EventKind::IconPop,
            ItemParams::IconPop {
                word: WordIdx::new(brutal),
                icon: IconId::Lightbulb,
            },
        );
        let shots = [
            (0.55, emoji(brutal, EmojiPlace::Under)),
            (1.0, emoji(brutal, EmojiPlace::Under)),
            (0.55, emoji(everyone, EmojiPlace::Beside)),
            (1.0, icon),
        ];
        for (place, plan) in shots {
            let mut one = case(input, style, BTreeMap::new());
            one.edit.caption_position = CaptionPlacement::new(place).unwrap();
            cases.push(model::with_model_items(one, vec![plan]));
        }
        // The hook.
        cases.push(hook::with_hook(
            case(input, style, BTreeMap::new()),
            "The one thing nobody tells you",
            3,
            Vec::new(),
        ));
    }
    // The reference with all five kinds.
    cases.push(all_kinds::reference(StyleId::Glow));
    cases.extend(labeled::six());
    cases
}

/// A path that moves, cuts and moves again inside any case's length.
fn busy_path() -> FramePath {
    path(&[
        key(0, 0.3, true),
        key(1_500, 0.62, false),
        key(2_400, 0.2, true),
        key(4_000, 0.75, false),
    ])
}

#[test]
fn the_cases_are_those_of_the_snapshots() {
    // 16 + 2 + 4 x (4 + 4 + 1) + 1, and the six labeled clips.
    assert_eq!(snapshot_cases().len(), 16 + 2 + 36 + 1 + 6);
    assert_eq!(STYLES.len() + 1, ALL_STYLES.len());
}

#[test]
fn with_no_path_the_framed_entry_builds_the_scene_of_build_scene_for_every_snapshot_case() {
    let none = FramePath::none();
    for case in snapshot_cases() {
        let mut setups = vec![
            // The snapshots' clip, without the watermark and with it.
            Setup::of(&case, clip(1080, 1920, case.length)),
            Setup {
                watermark: true,
                ..Setup::of(&case, clip(1080, 1920, case.length))
            },
            // The landscape clip of `a_landscape_clip_is_cropped_where_its_offset_says`.
            Setup::of(&case, landscape(case.length)),
        ];
        // And with a part removed, where the zoom of a join is in the frame.
        let third = case.length / 3;
        setups.push(Setup {
            map: cut_map(case.length, third, third + 400),
            ..Setup::of(&case, landscape(case.length))
        });
        for (n, setup) in setups.iter().enumerate() {
            for offset in [-1.0, 0.0, 1.0] {
                // The offset moves only a landscape crop: once is enough for the others.
                if offset != 0.0 && !loses_sides(&setup.clip) {
                    continue;
                }
                let mut moved = Case {
                    name: case.name.clone(),
                    transcript: case.transcript.clone(),
                    plan: case.plan.clone(),
                    edit: case.edit.clone(),
                    length: case.length,
                };
                moved.edit.crop_offset = CropOffset::new(offset).unwrap();
                let setup = Setup {
                    case: &moved,
                    clip: setup.clip.clone(),
                    watermark: setup.watermark,
                    map: setup.map.clone(),
                };
                let (plain, framed) = (setup.plain(), setup.framed(&none));
                assert_eq!(framed, plain, "{} setup {n} offset {offset}", case.name);
                // And so every display list, at the frames of each third of a second.
                for t in (0..case.length).step_by(333) {
                    assert_eq!(
                        framed.frame_at(OutMs::new(t)),
                        plain.frame_at(OutMs::new(t)),
                        "{} setup {n} offset {offset} at {t}",
                        case.name
                    );
                }
            }
        }
    }
}

#[test]
fn a_path_changes_no_command_but_the_main_videos_src() {
    let frame = busy_path();
    let mut moved_somewhere = 0;
    for case in snapshot_cases() {
        for motion in [false, true] {
            let mut case = Case {
                name: case.name.clone(),
                transcript: case.transcript.clone(),
                plan: case.plan.clone(),
                edit: case.edit.clone(),
                length: case.length,
            };
            case.edit.enhance.motion = motion;
            let setup = Setup {
                watermark: true,
                ..Setup::of(&case, landscape(case.length))
            };
            let (plain, framed) = (setup.plain(), setup.framed(&frame));
            assert_eq!(framed.duration(), plain.duration());
            assert_eq!(framed.summary(), plain.summary());
            assert_eq!(framed.chunk_ranges(), plain.chunk_ranges());
            for t in (0..case.length).step_by(250) {
                let (was, now) = (
                    plain.frame_at(OutMs::new(t)),
                    framed.frame_at(OutMs::new(t)),
                );
                assert_eq!(now.cmds.len(), was.cmds.len(), "{} at {t}", case.name);
                assert_eq!(now.cmds[1..], was.cmds[1..], "{} at {t}", case.name);
                let (
                    DrawCmd::Video {
                        slot,
                        src: now_src,
                        dst,
                        opacity,
                        mask,
                    },
                    DrawCmd::Video {
                        slot: was_slot,
                        src: was_src,
                        dst: was_dst,
                        opacity: was_opacity,
                        mask: was_mask,
                    },
                ) = (&now.cmds[0], &was.cmds[0])
                else {
                    panic!("{}: the first command is the video", case.name);
                };
                assert_eq!(
                    (slot, dst, opacity, mask),
                    (was_slot, was_dst, was_opacity, was_mask)
                );
                // The strip keeps its shape and stays inside the frame.
                assert!(
                    (now_src.w / now_src.h - 9.0 / 16.0).abs() < 1e-4,
                    "{now_src:?}"
                );
                // The same zoom at the same time: the strip's size is today's.
                assert_eq!(
                    (now_src.w, now_src.h),
                    (was_src.w, was_src.h),
                    "{} at {t}",
                    case.name
                );
                assert!(
                    now_src.x >= 0.0 && now_src.x + now_src.w <= 1920.0 + 1e-3,
                    "{now_src:?}"
                );
                assert!(
                    now_src.y >= 0.0 && now_src.y + now_src.h <= 1080.0 + 1e-3,
                    "{now_src:?}"
                );
                if now_src != was_src {
                    moved_somewhere += 1;
                }
            }
        }
    }
    assert!(
        moved_somewhere > 100,
        "the path moved {moved_somewhere} frames"
    );
}

#[test]
fn a_still_path_gives_one_src_for_the_whole_clip() {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    let setup = Setup::of(&case, landscape(case.length));
    let scene = setup.framed(&path(&[key(0, 0.3, true)]));
    // 1920 x 1080: the strip is 607.5 wide, centred at 0.3 x 1920 = 576.
    let expected = CropRect {
        x: 272.25,
        y: 0.0,
        w: 607.5,
        h: 1080.0,
    };
    for t in (0..case.length).step_by(100) {
        assert_eq!(src_at(&scene, t), expected, "at {t}");
    }
    assert_eq!(src_at(&scene, case.length + 5_000), expected);
    // The centre itself is not today's crop.
    assert_ne!(src_at(&setup.plain(), 0), expected);
    // A path at the centre is today's centred crop.
    let centred = setup.framed(&path(&[key(0, 0.5, true)]));
    assert_eq!(src_at(&centred, 0), src_at(&setup.plain(), 0));
}

#[test]
fn a_moving_path_eases_from_one_key_to_the_next() {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    assert!(case.length > 4_000);
    let setup = Setup::of(&case, landscape(case.length));
    let scene = setup.framed(&path(&[key(1_000, 0.3, true), key(3_000, 0.7, false)]));
    let x = |t: u32| src_at(&scene, t).x;
    let (from, to) = (0.3 * 1920.0 - 303.75, 0.7 * 1920.0 - 303.75);
    // Held before the first key and after the last.
    assert_eq!(x(0), from);
    assert_eq!(x(1_000), from);
    assert_eq!(x(3_000), to);
    assert_eq!(x(case.length - 1), to);
    // Half way in time is half way across.
    assert!((x(2_000) - (from + to) / 2.0).abs() < 0.01, "{}", x(2_000));
    // Never back, never past a key.
    let steps: Vec<f32> = (1_000..=3_000).step_by(100).map(x).collect();
    for pair in steps.windows(2) {
        assert!(pair[1] >= pair[0], "{steps:?}");
    }
    // Slow out of the first key and into the last, fastest between.
    let (first, middle, last) = (
        x(1_100) - x(1_000),
        x(2_050) - x(1_950),
        x(3_000) - x(2_900),
    );
    assert!(first > 0.0 && last > 0.0, "{first} {last}");
    assert!(
        middle > 5.0 * first && middle > 5.0 * last,
        "{first} {middle} {last}"
    );
    // A frame apart, the crop moves by less than a hundredth of the width.
    for t in (1_000..3_000).step_by(33) {
        assert!((x(t + 33) - x(t)).abs() < 19.2, "at {t}");
    }
}

#[test]
fn a_cut_key_jumps_between_two_frames() {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    let setup = Setup::of(&case, landscape(case.length));
    let scene = setup.framed(&path(&[key(0, 0.25, true), key(2_000, 0.8, true)]));
    let (left, right) = (0.25 * 1920.0 - 303.75, 0.8 * 1920.0 - 303.75);
    // Still up to the frame before the cut, and there from the cut on.
    for t in [0, 1_000, 1_966, 1_999] {
        assert_eq!(src_at(&scene, t).x, left, "at {t}");
    }
    for t in [2_000, 2_033, 3_000] {
        assert_eq!(src_at(&scene, t).x, right, "at {t}");
    }
}

fn cut_map(length: u32, from: u32, to: u32) -> TimeMap {
    let span = |start: u32, end: u32| Span {
        start: TimeMs::new(start),
        end: TimeMs::new(end),
    };
    TimeMap::from_segments(vec![
        Segment::Source { src: span(0, from) },
        Segment::Source {
            src: span(to, length),
        },
    ])
    .unwrap()
}

#[test]
fn with_a_part_removed_the_crop_follows_the_recordings_time() {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    assert!(case.length > 5_000);
    // The recording's 1.0 to 2.5 s is removed: program time 1.0 s plays the recording's 2.5 s.
    let setup = Setup {
        map: cut_map(case.length, 1_000, 2_500),
        ..Setup::of(&case, landscape(case.length))
    };
    let frame = path(&[
        key(0, 0.3, true),
        key(2_000, 0.3, false),
        key(4_000, 0.7, false),
    ]);
    let (cut, whole) = (
        setup.framed(&frame),
        Setup::of(&case, landscape(case.length)).framed(&frame),
    );
    // The jump-cut zoom after the join shrinks the strip; its centre is the path's.
    let centre = |scene: &Scene, t: u32| {
        let src = src_at(scene, t);
        (src.x + src.w / 2.0) / 1920.0
    };
    let at_recording = |t: u32| frame.cx_at(TimeMs::new(t)).unwrap();
    for program in [0, 500, 999] {
        assert!((centre(&cut, program) - at_recording(program)).abs() < 1e-4);
    }
    for program in [1_000, 1_200, 2_000, 2_400] {
        let recording = program + 1_500;
        assert_eq!(
            cut.source_at(OutMs::new(program)),
            offcut_types::SrcPos::At(TimeMs::new(recording))
        );
        assert!(
            (centre(&cut, program) - at_recording(recording)).abs() < 1e-4,
            "program {program}: {} against {}",
            centre(&cut, program),
            at_recording(recording)
        );
        // Not where the uncut program is at that program time.
        assert!(
            (centre(&cut, program) - centre(&whole, program)).abs() > 0.01,
            "program {program}"
        );
    }
    // The move ends 1.5 s sooner on program time.
    assert!((centre(&cut, 2_500) - 0.7).abs() < 1e-4);
    assert!(centre(&whole, 2_500) < 0.5);
}

#[test]
fn the_offset_shifts_the_path_by_its_share_of_the_free_width_and_the_strip_stays_in_the_frame() {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    let wide = landscape(case.length);
    // 1920 x 1080: 607.5 wide, 1,312.5 free; an offset of 1 is half of that, 656.25.
    assert_eq!(
        crop_rect_at(&wide, CropOffset::new(0.0).unwrap(), 0.5).x,
        656.25
    );
    assert_eq!(
        crop_rect_at(&wide, CropOffset::new(0.0).unwrap(), 0.5),
        crop_rect(&wide, CropOffset::new(0.0).unwrap())
    );
    let at = |offset: f32, cx: f32| crop_rect_at(&wide, CropOffset::new(offset).unwrap(), cx).x;
    assert!((at(0.2, 0.4) - (0.4 * 1920.0 - 303.75 + 0.2 * 656.25)).abs() < 1e-3);
    assert!((at(-0.2, 0.4) - (0.4 * 1920.0 - 303.75 - 0.2 * 656.25)).abs() < 1e-3);
    // Clamped at each edge, by the path alone and by the offset.
    assert_eq!(at(0.0, 0.0), 0.0);
    assert_eq!(at(0.0, 1.0), 1_312.5);
    assert_eq!(at(-1.0, 0.3), 0.0);
    assert_eq!(at(1.0, 0.7), 1_312.5);
    assert_eq!(at(0.0, f32::NAN), 0.0);

    // In a scene: the same path, the offset as the person leaves it.
    let frame = path(&[key(0, 0.4, true), key(2_000, 0.6, false)]);
    let scene_at = |offset: f32| {
        let mut moved = Case {
            name: case.name.clone(),
            transcript: case.transcript.clone(),
            plan: case.plan.clone(),
            edit: case.edit.clone(),
            length: case.length,
        };
        moved.edit.crop_offset = CropOffset::new(offset).unwrap();
        Setup::of(&moved, wide.clone()).framed(&frame)
    };
    let (none, right, far_left) = (scene_at(0.0), scene_at(0.25), scene_at(-1.0));
    for t in [0, 700, 1_400, 2_000, 3_000] {
        let shift = src_at(&right, t).x - src_at(&none, t).x;
        assert!((shift - 0.25 * 656.25).abs() < 1e-3, "at {t}: {shift}");
        assert_eq!(
            src_at(&far_left, t).x,
            (src_at(&none, t).x - 656.25).max(0.0),
            "at {t}"
        );
    }
    assert_eq!(src_at(&far_left, 0).x, 0.0);
}

#[test]
fn a_clip_that_is_not_wider_than_nine_by_sixteen_ignores_the_path() {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    let frame = busy_path();
    // Portrait 9:16, a taller phone frame, and exactly 9:16 at another size.
    for (width, height) in [(1080, 1920), (1080, 2340), (720, 1280)] {
        let tall = clip(width, height, case.length);
        assert!(!loses_sides(&tall));
        for cx in [0.0, 0.3, 1.0] {
            assert_eq!(
                crop_rect_at(&tall, CropOffset::new(0.5).unwrap(), cx),
                crop_rect(&tall, CropOffset::new(0.5).unwrap())
            );
        }
        let setup = Setup::of(&case, tall);
        let (plain, framed) = (setup.plain(), setup.framed(&frame));
        assert_eq!(framed, plain, "{width} x {height}");
    }
    // A square frame is wider than 9:16: it is moved.
    let square = clip(1080, 1080, case.length);
    assert!(loses_sides(&square));
    let setup = Setup::of(&case, square);
    assert_ne!(src_at(&setup.framed(&frame), 0), src_at(&setup.plain(), 0));
}
