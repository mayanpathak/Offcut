//! V6.5 (v6.5implementation D-637, D-640; Prompt 284): the frame of a shot
//! shown whole (Fit) or split. Its list is the fill, then the picture or the
//! two pictures, then the texts in the free bands: at the default placement
//! a Fit frame keeps its captions and has the event zone and the hook title
//! above the picture; a Split frame has its captions (and the hook title) in
//! the block between the pictures and, V6.5.1 (D-637 as changed; was: no
//! event visual), its event visuals over the screen. A placement the
//! person moved is kept. A layout changes only at a key that starts a shot,
//! on the recording's clock. Hit-testing uses the block on screen. Three new
//! snapshots: `fit_number_reveal`, `split_number_reveal`, `split_hook`.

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

use offcut_scene::{
    CropRect, DisplayList, DrawCmd, FontSet, Hit, Rect, Scene, SceneInput, Theme, VideoSlot,
    build_scene, build_scene_framed,
};
use offcut_types::{
    BitsPerSec, CaptionPlacement, ClipInfo, DurMs, ExportProfile, FrameKey, FrameLayout, FramePath,
    Hz, NormRect, Orientation, OutMs, ProfileKind, Px, Rotation, Segment, Span, StyleId, TimeMap,
    TimeMs, WordIdx,
};

use inputs::{INPUTS, case};
use scenes::Case;

/// How far a Split moves the captions of the default placement: from the
/// block at 1,164 to the block at 858 (D-637).
const SPLIT_SHIFT: f32 = 858.0 - 1_164.0;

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

/// What a scene of `case` is built from, but for the path.
struct Setup<'a> {
    case: &'a Case,
    frame: (u32, u32),
    width: u32,
    map: TimeMap,
}

impl<'a> Setup<'a> {
    /// A 1920 x 1080 recording, drawn 1080 wide.
    fn of(case: &'a Case) -> Setup<'a> {
        Setup {
            case,
            frame: (1920, 1080),
            width: 1080,
            map: TimeMap::identity(DurMs::new(case.length)),
        }
    }

    fn plain(&self) -> Scene {
        self.with(|input| build_scene(input).unwrap())
    }

    fn framed(&self, frame: &FramePath) -> Scene {
        self.with(|input| build_scene_framed(input, frame).unwrap())
    }

    fn with(&self, build: impl FnOnce(SceneInput<'_>) -> Scene) -> Scene {
        build(SceneInput {
            transcript: &self.case.transcript,
            plan: &self.case.plan,
            edit: &self.case.edit,
            clip: &clip(self.frame.0, self.frame.1, self.case.length),
            profile: &ExportProfile {
                kind: ProfileKind::Creator,
                width: Px::new(self.width),
                height: Px::new(self.width * 16 / 9),
                watermark: false,
                video_bitrate: BitsPerSec::new(8_000_000),
                audio_bitrate: BitsPerSec::new(160_000),
            },
            time_map: &self.map,
            theme: &Theme::default_for(self.case.edit.style),
            fonts: &FontSet::embedded(),
        })
    }
}

fn key(at: u32, cut: bool, layout: FrameLayout) -> FrameKey {
    FrameKey {
        at: TimeMs::new(at),
        cx: 0.5,
        cut,
        layout,
        zone: None,
    }
}

fn path(keys: &[FrameKey]) -> FramePath {
    let path = FramePath::from_stored(keys.to_vec());
    assert_eq!(path.keys().len(), keys.len(), "the keys are a valid path");
    path
}

/// The screen is the whole frame; the window is low on its right.
fn split_layout() -> FrameLayout {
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
    }
}

fn whole_clip(layout: FrameLayout) -> FramePath {
    path(&[key(0, true, layout)])
}

fn number() -> Case {
    case(&INPUTS[0], StyleId::Clean, BTreeMap::new())
}

fn hooked() -> Case {
    hook::with_hook(
        case(&INPUTS[3], StyleId::Clean, BTreeMap::new()),
        "The one thing nobody tells you",
        3,
        Vec::new(),
    )
}

fn at(scene: &Scene, t: u32) -> DisplayList {
    scene.frame_at(OutMs::new(t))
}

const fn rect(x: f32, y: f32, w: f32, h: f32) -> Rect {
    Rect { x, y, w, h }
}

fn video(src: CropRect, dst: Rect) -> DrawCmd {
    DrawCmd::Video {
        slot: VideoSlot::Main,
        src,
        dst,
        opacity: 1.0,
        mask: None,
    }
}

const WHOLE: CropRect = CropRect {
    x: 0.0,
    y: 0.0,
    w: 1_920.0,
    h: 1_080.0,
};

/// The fill of a 1920 x 1080 frame in Clean: its 9:16 centre strip, blurred,
/// or the theme's panel where the blur cannot be made.
fn fill() -> DrawCmd {
    DrawCmd::Backdrop {
        src: CropRect {
            x: 656.25,
            y: 0.0,
            w: 607.5,
            h: 1_080.0,
        },
        blur: true,
        plain: Theme::default_for(StyleId::Clean).panel,
    }
}

fn moved(cmds: &[DrawCmd], k: f32, (dx, dy): (f32, f32)) -> Vec<DrawCmd> {
    let mut cmds = cmds.to_vec();
    for cmd in &mut cmds {
        cmd.scale(k);
        cmd.shift(dx, dy);
    }
    cmds
}

/// How many commands two lists start with in common.
fn common(a: &[DrawCmd], b: &[DrawCmd]) -> usize {
    a.iter().zip(b).take_while(|(a, b)| a == b).count()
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

#[test]
fn a_fit_frame_is_the_fill_the_whole_frame_and_the_captions_where_they_were() {
    let case = number();
    let setup = Setup::of(&case);
    let (plain, fit) = (setup.plain(), setup.framed(&whole_clip(FrameLayout::Fit)));
    // 1,200 ms: a caption and no visual.
    let (was, now) = (at(&plain, 1_200), at(&fit, 1_200));
    assert!(was.cmds.len() > 1, "a caption is shown");
    assert_eq!(now.cmds[0], fill());
    // D-637: y 536.5 to 1,144, on whole pixels.
    assert_eq!(now.cmds[1], video(WHOLE, rect(0.0, 537.0, 1_080.0, 607.0)));
    assert_eq!(now.cmds[2..], was.cmds[1..], "the captions are not moved");
    assert!(fit.stage_at(OutMs::new(1_200)).is_some());
    assert_eq!(plain.stage_at(OutMs::new(1_200)), None);
    assert_eq!(fit.caption_block_at(OutMs::new(1_200)), fit.caption_block());

    // At the preview's size the pictures are on its pixels, the texts scaled.
    let half = Setup {
        width: 540,
        ..Setup::of(&case)
    };
    let (was, now) = (
        at(&half.plain(), 1_200),
        at(&half.framed(&whole_clip(FrameLayout::Fit)), 1_200),
    );
    assert_eq!(now.cmds[0], fill());
    assert_eq!(now.cmds[1], video(WHOLE, rect(0.0, 268.0, 540.0, 304.0)));
    assert_eq!(now.cmds[2..], was.cmds[1..]);
}

#[test]
fn in_a_fit_frame_an_event_visual_is_in_the_band_above_the_picture() {
    let case = number();
    let setup = Setup::of(&case);
    let (plain, fit) = (setup.plain(), setup.framed(&whole_clip(FrameLayout::Fit)));
    // 1,905 ms: "3,000 users" is counted up and held.
    let (was, now) = (at(&plain, 1_905), at(&fit, 1_905));
    let captions = common(&was.cmds[1..], &now.cmds[2..]);
    let (visual, drawn) = (&was.cmds[1 + captions..], &now.cmds[2 + captions..]);
    assert!(
        captions > 0 && !visual.is_empty(),
        "a caption and a visual are shown"
    );
    // The event zone (y 804 to 1,124) into the band (y 250 to 536.5): made
    // smaller by 286.5 / 320 about the canvas's origin, centred in the band.
    let k = 286.5 / 320.0;
    let shift = (
        60.0 + (900.0 - 900.0 * k) / 2.0 - 60.0 * k,
        250.0 - 804.0 * k,
    );
    let want = moved(visual, k, shift);
    assert_eq!(drawn.len(), want.len());
    for (got, want) in baselines(drawn).iter().zip(baselines(&want)) {
        assert_eq!(got.0, want.0);
        assert!((got.1 - want.1).abs() < 0.01, "{got:?} is {want:?}");
    }
    let runs = baselines(drawn);
    assert!(!runs.is_empty());
    for (text, baseline) in runs {
        assert!(
            (250.0..=536.5).contains(&baseline),
            "{text:?} is above the picture: {baseline}"
        );
    }
    // After the visual, the frame is the fill, the picture and the captions.
    let (was, now) = (at(&plain, 3_530), at(&fit, 3_530));
    assert_eq!(now.cmds[2..], was.cmds[1..]);
}

#[test]
fn a_split_frame_has_two_pictures_its_captions_between_them_and_the_visual_over_the_screen() {
    let case = number();
    let setup = Setup::of(&case);
    let (plain, split) = (setup.plain(), setup.framed(&whole_clip(split_layout())));
    for t in [1_200, 1_905, 3_530] {
        let (was, now) = (at(&plain, t), at(&split, t));
        assert_eq!(now.cmds[0], fill(), "{t}");
        // D-637: the screen at y 250 to 858, the window at 1,138 to 1,746.
        assert_eq!(
            now.cmds[1],
            video(WHOLE, rect(0.0, 250.0, 1_080.0, 608.0)),
            "{t}"
        );
        let DrawCmd::Video { src, dst, .. } = now.cmds[2] else {
            panic!("{t}: the window is the third command");
        };
        // P288a: the window drawn whole (480 x 378 at 1,344, 648), 608 high and centred: never
        // widened into the screen beside it.
        assert_eq!(dst, rect(154.0, 1_138.0, 772.0, 608.0), "{t}");
        assert_eq!(
            (src.x, src.y, src.w, src.h),
            (1_344.0, 648.0, 480.0, 378.0),
            "{t}"
        );
        // The captions, 306 lp higher; V6.5.1 (D-637 as changed; was: no
        // event visual in a Split): the visual too, 40 lp above them as on
        // any frame, over the screen (250 to 858).
        // V6.5.1 (V651-A7): the visual on its panel (set aside here).
        let texts: Vec<DrawCmd> = now.cmds[3..]
            .iter()
            .filter(|cmd| !offcut_scene::zone_panel::is_panel(cmd))
            .cloned()
            .collect();
        let want = moved(&was.cmds[1..], 1.0, (0.0, SPLIT_SHIFT));
        assert_eq!(texts, want, "{t}");
        for (text, baseline) in baselines(&texts) {
            assert!(
                (250.0..=1_138.0).contains(&baseline),
                "{t}: {text:?} at {baseline}"
            );
        }
    }
    // The visual of 1,905 ms is drawn: the list is as long as the plain one
    // with the fill, the second picture and (V6.5.1, V651-A7) the visual's
    // panel.
    let captions = common(
        &at(&plain, 1_905).cmds[1..],
        &at(&setup.framed(&whole_clip(FrameLayout::Fit)), 1_905).cmds[2..],
    );
    assert!(
        at(&plain, 1_905).cmds.len() > 1 + captions,
        "a visual is shown"
    );
    assert_eq!(
        at(&split, 1_905).cmds.len(),
        at(&plain, 1_905).cmds.len() + 3
    );
    let panels = at(&split, 1_905)
        .cmds
        .iter()
        .filter(|cmd| offcut_scene::zone_panel::is_panel(cmd))
        .count();
    assert_eq!(panels, 1, "the number on one panel");
}

#[test]
fn hit_testing_uses_the_caption_block_on_screen() {
    let case = number();
    let setup = Setup::of(&case);
    let (plain, split) = (setup.plain(), setup.framed(&whole_clip(split_layout())));
    let fit = setup.framed(&whole_clip(FrameLayout::Fit));
    let t = OutMs::new(1_905);
    assert_eq!(split.caption_block(), rect(60.0, 1_164.0, 900.0, 280.0));
    assert_eq!(split.caption_block_at(t), rect(60.0, 858.0, 900.0, 280.0));
    let words = u32::try_from(case.transcript.words.len()).unwrap();
    let mut seen = 0;
    for word in (0..words).map(WordIdx::new) {
        let Some(was) = plain.word_box(t, word) else {
            assert_eq!(split.word_box(t, word), None);
            continue;
        };
        seen += 1;
        let now = split.word_box(t, word).unwrap();
        assert_eq!(
            now,
            Rect {
                y: was.y + SPLIT_SHIFT,
                ..was
            }
        );
        let centre = |r: Rect| (r.x + r.w / 2.0, r.y + r.h / 2.0);
        let (x, y) = centre(now);
        assert_eq!(split.hit(t, x, y), Some(Hit::Word(word)));
        // Where the word was is the window now.
        let (x, y) = centre(was);
        assert_eq!(plain.hit(t, x, y), Some(Hit::Word(word)));
        assert_eq!(split.hit(t, x, y), Some(Hit::Video));
        assert_eq!(fit.hit(t, x, y), Some(Hit::Word(word)));
        assert_eq!(fit.word_box(t, word), Some(was));
    }
    assert!(seen > 0, "a chunk is shown");
    // A corner of the block on screen, clear of the words.
    assert_eq!(split.hit(t, 62.0, 860.0), Some(Hit::Captions));
    assert_eq!(plain.hit(t, 62.0, 860.0), Some(Hit::Video));
    assert_eq!(split.hit(t, 62.0, 1_166.0), Some(Hit::Video));
    assert_eq!(plain.hit(t, 62.0, 1_166.0), Some(Hit::Captions));
    // The canvas's edges are the canvas's, not the moved block's.
    assert_eq!(split.hit(t, 500.0, 1_900.0), Some(Hit::Video));
    assert_eq!(split.hit(t, 500.0, 2.0), Some(Hit::Video));
    assert_eq!(split.hit(t, 500.0, 1_921.0), None);
    assert_eq!(split.hit(t, -1.0, 900.0), None);
    assert_eq!(split.hit(t, f32::NAN, 900.0), None);
}

#[test]
fn a_layout_changes_only_at_a_key_that_starts_a_shot() {
    let case = case(&INPUTS[1], StyleId::Clean, BTreeMap::new());
    let setup = Setup::of(&case);
    let keys = [
        key(0, true, FrameLayout::Fit),
        key(1_000, false, FrameLayout::Single),
        key(2_000, true, FrameLayout::Single),
        key(3_000, false, FrameLayout::Fit),
        key(4_000, true, split_layout()),
    ];
    let scene = setup.framed(&path(&keys));
    let videos = |t: u32| {
        let list = at(&scene, t);
        let is_fill = matches!(list.cmds[0], DrawCmd::Backdrop { .. });
        let count = list
            .cmds
            .iter()
            .filter(|cmd| matches!(cmd, DrawCmd::Video { .. }))
            .count();
        (is_fill, count)
    };
    for t in [0, 999, 1_000, 1_500, 1_999] {
        assert_eq!(
            videos(t),
            (true, 1),
            "{t}: whole, from the shot's first key"
        );
    }
    for t in [2_000, 2_999, 3_000, 3_999] {
        assert_eq!(videos(t), (false, 1), "{t}: the 9:16 crop");
        let DrawCmd::Video { dst, .. } = at(&scene, t).cmds[0] else {
            panic!("{t}: the video is first");
        };
        assert_eq!(dst, rect(0.0, 0.0, 1_080.0, 1_920.0), "{t}");
    }
    for t in [4_000, 5_000, case.length - 1] {
        assert_eq!(videos(t), (true, 2), "{t}: split");
    }
}

#[test]
fn with_a_part_removed_the_layout_is_the_recordings() {
    let case = case(&INPUTS[1], StyleId::Clean, BTreeMap::new());
    let span = |start: u32, end: u32| Span {
        start: TimeMs::new(start),
        end: TimeMs::new(end),
    };
    // 2,000 to 5,000 ms of the recording are removed.
    let map = TimeMap::from_segments(vec![
        Segment::Source {
            src: span(0, 2_000),
        },
        Segment::Source {
            src: span(5_000, case.length),
        },
    ])
    .unwrap();
    let setup = Setup {
        map,
        ..Setup::of(&case)
    };
    // The shot shown whole starts at 6,000 ms of the recording: 3,000 of the
    // program.
    let scene = setup.framed(&path(&[
        key(0, true, FrameLayout::Single),
        key(6_000, true, FrameLayout::Fit),
    ]));
    let staged = |t: u32| matches!(at(&scene, t).cmds[0], DrawCmd::Backdrop { .. });
    assert!(!staged(1_999) && !staged(2_000) && !staged(2_999));
    assert!(staged(3_000) && staged(4_000));
}

#[test]
fn a_placement_the_person_moved_is_kept_with_every_text() {
    for layout in [FrameLayout::Fit, split_layout()] {
        let mut case = number();
        case.edit.caption_position = CaptionPlacement::new(0.55).unwrap();
        let setup = Setup::of(&case);
        let (plain, staged) = (setup.plain(), setup.framed(&whole_clip(layout)));
        let pictures = staged.stage_at(OutMs::new(0)).unwrap().pictures.len();
        // A caption alone, and after the visual.
        for t in [1_200, 3_530] {
            let (was, now) = (at(&plain, t), at(&staged, t));
            assert_eq!(now.cmds[0], fill());
            assert_eq!(now.cmds[1 + pictures..], was.cmds[1..], "{layout:?} at {t}");
            assert_eq!(
                staged.caption_block_at(OutMs::new(t)),
                plain.caption_block()
            );
        }
        // The visual keeps its place in a Fit and, V6.5.1 (D-637 as changed;
        // was: a Split draws none), in a Split.
        let (was, now) = (at(&plain, 1_905), at(&staged, 1_905));
        assert_eq!(now.cmds[1 + pictures..], was.cmds[1..], "{layout:?}");
        let t = OutMs::new(1_905);
        for (x, y) in [
            (62.0, 860.0),
            (500.0, 900.0),
            (62.0, 1_166.0),
            (500.0, 1_300.0),
        ] {
            assert_eq!(
                staged.hit(t, x, y),
                plain.hit(t, x, y),
                "{layout:?} at {x}, {y}"
            );
        }
        // The hook title keeps its place too.
        let mut case = hooked();
        case.edit.caption_position = CaptionPlacement::new(0.55).unwrap();
        let setup = Setup::of(&case);
        let (was, now) = (
            at(&setup.plain(), 500),
            at(&setup.framed(&whole_clip(layout)), 500),
        );
        assert_eq!(
            now.cmds[1 + pictures..],
            was.cmds[1..],
            "{layout:?}: the hook"
        );
    }
}

/// The lowest and the highest baseline of a list's runs.
fn extent(cmds: &[DrawCmd]) -> (f32, f32) {
    let runs = baselines(cmds);
    assert!(!runs.is_empty());
    runs.iter()
        .fold((f32::MAX, f32::MIN), |(low, high), (_, y)| {
            (low.min(*y), high.max(*y))
        })
}

#[test]
fn the_hook_title_is_in_the_band_above_a_whole_frame_and_in_the_caption_block_of_a_split() {
    let case = hooked();
    let setup = Setup::of(&case);
    let was = at(&setup.plain(), 500);
    let texts = |cmds: &[DrawCmd]| -> Vec<String> {
        baselines(cmds).into_iter().map(|(text, _)| text).collect()
    };
    // Under the hook no caption is drawn: every run is the lockup's.
    let lockup = texts(&was.cmds[1..]);
    assert!(lockup.iter().any(|text| text == "NOBODY"), "{lockup:?}");

    let fit = at(&setup.framed(&whole_clip(FrameLayout::Fit)), 500);
    assert_eq!(texts(&fit.cmds[2..]), lockup);
    let (top, bottom) = extent(&fit.cmds[2..]);
    assert!(
        top > 250.0 && bottom <= 536.5,
        "above the picture: {top} to {bottom}"
    );

    let split = at(&setup.framed(&whole_clip(split_layout())), 500);
    assert_eq!(texts(&split.cmds[3..]), lockup);
    let (top, bottom) = extent(&split.cmds[3..]);
    assert!(
        top > 858.0 && bottom <= 1_138.0,
        "in the caption block: {top} to {bottom}"
    );

    // After the hook the captions are back, where the layout has them.
    let after = at(&setup.framed(&whole_clip(split_layout())), 2_600);
    let want = moved(
        &at(&setup.plain(), 2_600).cmds[1..],
        1.0,
        (0.0, SPLIT_SHIFT),
    );
    assert_eq!(after.cmds[3..], want);
}

#[test]
fn a_band_too_small_for_the_hook_title_leaves_it_where_it_is() {
    // Prompt 284's (U): 4:3 leaves 84 lp above the picture and 1:1 none.
    let case = hooked();
    for frame in [(1440, 1080), (1080, 1080)] {
        let setup = Setup {
            frame,
            ..Setup::of(&case)
        };
        let was = at(&setup.plain(), 500);
        let now = at(&setup.framed(&whole_clip(FrameLayout::Fit)), 500);
        assert!(matches!(now.cmds[0], DrawCmd::Backdrop { .. }));
        assert_eq!(now.cmds[2..], was.cmds[1..], "{frame:?}");
    }
}

#[test]
fn a_frame_that_is_not_wider_than_nine_by_sixteen_is_never_staged() {
    let case = number();
    for frame in [(1080, 1920), (720, 1280)] {
        let setup = Setup {
            frame,
            ..Setup::of(&case)
        };
        let plain = setup.plain();
        for layout in [FrameLayout::Fit, split_layout()] {
            let scene = setup.framed(&whole_clip(layout));
            for t in [1_200, 1_905] {
                assert_eq!(at(&scene, t), at(&plain, t), "{frame:?}");
                assert_eq!(scene.stage_at(OutMs::new(t)), None);
            }
        }
    }
}

#[test]
fn the_snapshots_of_a_fit_and_a_split_frame() {
    let case = number();
    let setup = Setup::of(&case);
    let fit = setup.framed(&whole_clip(FrameLayout::Fit));
    insta::assert_json_snapshot!("fit_number_reveal", at(&fit, 1_905));
    let split_scene = setup.framed(&whole_clip(split_layout()));
    insta::assert_json_snapshot!("split_number_reveal", at(&split_scene, 1_905));
    let case = hooked();
    let hook = Setup::of(&case).framed(&whole_clip(split_layout()));
    insta::assert_json_snapshot!("split_hook", at(&hook, 500));
}
