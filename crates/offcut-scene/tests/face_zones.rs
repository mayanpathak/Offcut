//! V6.5 (v6.5implementation D-642, section 12; the founder's QD-7; Prompt
//! 285): text off the face. The eyes and mouth bands of a key's zone on the
//! canvas; the captions' placement and the event zone's place for a shot;
//! and the scene: a close face (0.55 of the height) has its captions clear
//! of the mouth and its overlays clear of the eyes, a small face moves
//! nothing, a placement the person moved is kept, a shot shown whole or
//! split is left alone, and a path without zones is drawn as before.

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

use offcut_scene::face_zones::{
    Band, Bands, Cleared, EYES_ABOVE, EYES_ROOM, MOUTH_BELOW, Report, Stretch, bands, caption_move,
    clear_at, stretches, zone_move,
};
use offcut_scene::{
    DisplayList, DrawCmd, FontSet, Hit, Rect, Scene, SceneInput, Theme, build_scene,
    build_scene_framed,
};
use offcut_types::{
    BitsPerSec, CaptionPlacement, ClipInfo, DurMs, ExportProfile, FaceZone, FrameKey, FrameLayout,
    FramePath, Hz, Orientation, OutMs, ProfileKind, Px, Rotation, StyleId, TimeMap, TimeMs,
    WordIdx,
};

use inputs::{INPUTS, case};
use scenes::Case;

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

fn landscape() -> ClipInfo {
    clip(1920, 1080, 10_000)
}

/// The scene of `case` on a 1920 x 1080 recording, 1080 wide, with `frame`
/// (none: the frozen entry's).
fn scene(case: &Case, frame: Option<&FramePath>) -> Scene {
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
        time_map: &TimeMap::identity(DurMs::new(case.length)),
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    match frame {
        Some(frame) => build_scene_framed(input, frame).unwrap(),
        None => build_scene(input).unwrap(),
    }
}

fn key(at: u32, cut: bool, layout: FrameLayout, zone: Option<FaceZone>) -> FrameKey {
    FrameKey {
        at: TimeMs::new(at),
        cx: 0.5,
        cut,
        layout,
        zone,
    }
}

fn path(keys: &[FrameKey]) -> FramePath {
    let path = FramePath::from_stored(keys.to_vec());
    assert_eq!(path.keys().len(), keys.len(), "the keys are a valid path");
    path
}

/// The drills' framing: a face 0.55 of the frame's height, its eyes at 0.42
/// and its mouth at 0.62.
const CLOSE: FaceZone = FaceZone {
    eyes_y: 0.42,
    mouth_y: 0.62,
    height: 0.55,
};
/// The references' framing: a face 0.18 of the height, high in the frame.
const SMALL: FaceZone = FaceZone {
    eyes_y: 0.30,
    mouth_y: 0.36,
    height: 0.18,
};

fn one_shot(zone: Option<FaceZone>) -> FramePath {
    path(&[key(0, true, FrameLayout::Single, zone)])
}

fn number() -> Case {
    case(&INPUTS[0], StyleId::Clean, BTreeMap::new())
}

fn at(scene: &Scene, t: u32) -> DisplayList {
    scene.frame_at(OutMs::new(t))
}

const fn rect(x: f32, y: f32, w: f32, h: f32) -> Rect {
    Rect { x, y, w, h }
}

fn close(a: f32, b: f32) -> bool {
    (a - b).abs() < 0.05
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

fn moved(cmds: &[DrawCmd], dy: f32) -> Vec<DrawCmd> {
    let mut cmds = cmds.to_vec();
    for cmd in &mut cmds {
        cmd.shift(0.0, dy);
    }
    cmds
}

#[test]
fn a_zone_is_an_eyes_band_and_a_mouth_band_on_the_canvas() {
    let got = bands(CLOSE, &landscape(), 1.0);
    // The whole height of the frame is the canvas's: 0.42 is y 806.4, and
    // the band 0.06 of the face (0.55 x 1,920) each way.
    assert!(close(got.eyes.top, 806.4 - 63.36) && close(got.eyes.bottom, 806.4 + 63.36));
    assert!(close(got.mouth.top, 1_190.4 - 52.8) && close(got.mouth.bottom, 1_190.4 + 73.92));
    assert!(close(
        got.eyes.bottom - got.eyes.top,
        2.0 * EYES_ABOVE * 0.55 * 1_920.0
    ));
    assert!(close(
        got.mouth.bottom,
        1_190.4 + MOUTH_BELOW * 0.55 * 1_920.0
    ));
    // Zoomed to 1.35 about the canvas's middle, a band reaches from where it
    // is at 1.0 to where it is at 1.35: the eyes, above the middle, rise;
    // the mouth, below it, falls.
    let zoomed = bands(CLOSE, &landscape(), 1.35);
    assert!(close(zoomed.eyes.top, 960.0 + (743.04 - 960.0) * 1.35));
    assert!(close(zoomed.eyes.bottom, got.eyes.bottom));
    assert!(close(zoomed.mouth.top, got.mouth.top));
    assert!(close(
        zoomed.mouth.bottom,
        960.0 + (1_264.32 - 960.0) * 1.35
    ));
    // A zoom under 1.0 is none.
    assert_eq!(bands(CLOSE, &landscape(), 0.5), got);
    // A frame narrower than 9:16 loses its top and bottom: of 1080 x 2400
    // the canvas shows rows 240 to 2,160, so the frame's middle is its own.
    let tall = bands(
        FaceZone {
            eyes_y: 0.5,
            mouth_y: 0.6,
            height: 0.0,
        },
        &clip(1080, 2400, 10_000),
        1.0,
    );
    assert!(close(tall.eyes.top, 960.0) && close(tall.mouth.top, 960.0 + 240.0));
}

#[test]
fn a_band_measures_how_much_of_a_box_is_inside_it() {
    let band = Band {
        top: 100.0,
        bottom: 200.0,
    };
    assert_eq!(band.over(rect(0.0, 0.0, 10.0, 100.0)), 0.0);
    assert_eq!(band.over(rect(0.0, 200.0, 10.0, 50.0)), 0.0);
    assert_eq!(band.over(rect(0.0, 50.0, 10.0, 80.0)), 30.0);
    assert_eq!(band.over(rect(0.0, 120.0, 10.0, 30.0)), 30.0);
    assert_eq!(band.over(rect(0.0, 0.0, 10.0, 500.0)), 100.0);
}

fn two(eyes: (f32, f32), mouth: (f32, f32)) -> Bands {
    Bands {
        eyes: Band {
            top: eyes.0,
            bottom: eyes.1,
        },
        mouth: Band {
            top: mouth.0,
            bottom: mouth.1,
        },
    }
}

#[test]
fn the_captions_take_the_placement_nearest_their_own_that_is_clear_of_the_face() {
    // Two lines of the default placement: y 1,240 to 1,430.
    let lines = [rect(280.0, 1_240.0, 520.0, 190.0)];
    // One step of 0.05 of the track (390 to 1,304) is 45.7 lp.
    let step = 0.05 * (1_304.0 - 390.0);
    // Under the mouth where they are: not moved.
    assert_eq!(
        caption_move(&lines, two((700.0, 800.0), (1_100.0, 1_200.0))),
        (0.0, Cleared::Both)
    );
    // The mouth reaches 1,264: above the eyes (743) by `EYES_ROOM`, the
    // first placement whose lines end at 703 or higher: sixteen steps.
    let (dy, cleared) = caption_move(&lines, two((743.0, 870.0), (1_138.0, 1_264.0)));
    assert_eq!(cleared, Cleared::Both);
    assert!(close(dy, -16.0 * step), "{dy}");
    assert!(1_430.0 + dy <= 743.0 - EYES_ROOM && 1_430.0 + dy + step > 743.0 - EYES_ROOM);
    // A face low in the frame, its eyes where the captions are: above them.
    let (dy, cleared) = caption_move(&lines, two((1_200.0, 1_300.0), (1_400.0, 1_500.0)));
    assert_eq!(cleared, Cleared::Both);
    assert!(close(dy, -6.0 * step), "{dy}");
    // Never between the eyes and the mouth, though the lines would fit
    // there: no room above the eyes, so the clip's own, clear of the eyes.
    assert_eq!(
        caption_move(&lines, two((300.0, 400.0), (1_100.0, 1_250.0))),
        (0.0, Cleared::Eyes)
    );
    assert!(!clear_at(
        &lines,
        two((300.0, 400.0), (1_100.0, 1_250.0)),
        -10.0 * step
    ));
    // A face that fills the frame, its eyes where the captions are and no
    // room above them: the clip's own, counted.
    assert_eq!(
        caption_move(&lines, two((500.0, 1_300.0), (1_400.0, 1_500.0))),
        (0.0, Cleared::Neither)
    );
    // No caption in the stretch: nothing to move.
    assert_eq!(
        caption_move(&[], two((0.0, 1_920.0), (0.0, 1_920.0))),
        (0.0, Cleared::Both)
    );
}

#[test]
fn the_event_zone_takes_todays_side_the_other_side_the_top_or_the_bottom() {
    let bottom = rect(60.0, 1_164.0, 900.0, 280.0);
    let lines = Some(Band {
        top: 1_240.0,
        bottom: 1_430.0,
    });
    let today = rect(60.0, 804.0, 900.0, 320.0);
    // Clear above the captions: today's zone.
    assert_eq!(
        zone_move(bottom, lines, two((500.0, 600.0), (700.0, 780.0))),
        (today, true)
    );
    // A face in it; under the Bottom block is outside the safe area: the top.
    let top = rect(60.0, 250.0, 900.0, 320.0);
    let close_face = two((743.0, 870.0), (1_138.0, 1_264.0));
    assert_eq!(zone_move(bottom, lines, close_face), (top, true));
    // Captions in the middle of the track (block 707 to 987): today's side
    // is above them; with the eyes there, the other side, under them.
    let middle = rect(60.0, 707.0, 900.0, 280.0);
    let mid_lines = Some(Band {
        top: 783.0,
        bottom: 973.0,
    });
    assert_eq!(
        zone_move(middle, mid_lines, two((400.0, 500.0), (560.0, 640.0))),
        (rect(60.0, 1_027.0, 900.0, 320.0), true)
    );
    // The eyes at the top too, and the captions at the bottom: no place;
    // the least over the eyes is today's side, counted.
    assert_eq!(
        zone_move(bottom, lines, two((300.0, 1_000.0), (1_138.0, 1_264.0))),
        (today, false)
    );
    assert_eq!(
        zone_move(bottom, lines, two((500.0, 900.0), (1_138.0, 1_264.0))),
        (top, false),
        "the top has 70 lp of the eyes, today's side 96"
    );
    // The captions above the eyes of the close face (their lines 509 to
    // 699): the top is theirs and under them are the eyes; the bottom of
    // the safe area is clear of the eyes, and has the mouth: counted.
    let high = rect(60.0, 432.8, 900.0, 280.0);
    let high_lines = Some(Band {
        top: 509.0,
        bottom: 699.0,
    });
    let under = rect(60.0, 1_180.0, 900.0, 320.0);
    assert_eq!(zone_move(high, high_lines, close_face), (under, false));
    // A face small and high: the bottom is clear.
    assert_eq!(
        zone_move(high, high_lines, two((720.0, 800.0), (900.0, 1_000.0))),
        (under, true)
    );
    // The top needs `EVENT_ZONE_GAP` between it and the captions' lines,
    // and is free in a stretch that shows no caption.
    let low_eyes = two((1_000.0, 1_100.0), (1_300.0, 1_400.0));
    let near_top = Some(Band {
        top: 600.0,
        bottom: 790.0,
    });
    let block = rect(60.0, 520.0, 900.0, 280.0);
    assert!(!zone_move(block, near_top, low_eyes).1);
    assert_eq!(zone_move(block, None, low_eyes), (top, true));
}

#[test]
fn a_stretch_ends_at_a_cut_and_where_the_face_has_moved() {
    let single =
        |at: u32, cut: bool, zone: Option<FaceZone>| key(at, cut, FrameLayout::Single, zone);
    let near = FaceZone {
        eyes_y: CLOSE.eyes_y + 0.03,
        mouth_y: CLOSE.mouth_y - 0.03,
        ..CLOSE
    };
    let keys = [
        single(0, true, Some(CLOSE)),
        // A face that drifts less than `MOVED`, and a key with no zone: the
        // same stretch.
        single(1_000, false, Some(near)),
        single(2_000, false, None),
        // The face has moved: a stretch from half way to this key.
        single(3_000, false, Some(SMALL)),
        single(4_000, true, Some(SMALL)),
        single(5_000, false, None),
        single(6_000, false, Some(CLOSE)),
    ];
    let stretch = |first, last, from, cut| Stretch {
        first,
        last,
        from: TimeMs::new(from),
        cut,
    };
    assert_eq!(
        stretches(&keys),
        [
            stretch(0, 2, 0, true),
            stretch(3, 3, 2_500, false),
            stretch(4, 5, 4_000, true),
            stretch(6, 6, 5_500, false),
        ]
    );
    // A stretch's first face is the first its keys have.
    let late = [
        single(0, true, None),
        single(1_000, false, Some(CLOSE)),
        single(2_000, false, Some(SMALL)),
    ];
    assert_eq!(
        stretches(&late),
        [stretch(0, 1, 0, true), stretch(2, 2, 1_500, false)]
    );
    assert_eq!(stretches(&[]), []);
}

/// Every word shown at `t`, by `Scene::word_box`.
fn word_boxes(scene: &Scene, case: &Case, t: u32) -> Vec<Rect> {
    let words = u32::try_from(case.transcript.words.len()).unwrap();
    (0..words)
        .filter_map(|word| scene.word_box(OutMs::new(t), WordIdx::new(word)))
        .collect()
}

#[test]
fn a_close_face_has_its_captions_clear_of_the_mouth_and_its_overlays_clear_of_the_eyes() {
    let case = number();
    let plain = scene(&case, Some(&one_shot(None)));
    let framed = scene(&case, Some(&one_shot(Some(CLOSE))));
    assert_eq!(plain.face_text(), None);
    assert_eq!(
        framed.face_text(),
        Some(Report {
            stretches: 1,
            captions_moved: 1,
            zones_moved: 1,
            // The visual has the eyes clear and the mouth under it.
            zones_kept: 1,
            ..Report::default()
        })
    );
    // No punch and no drift in this clip: the bands of a frame at 1.0.
    let face = bands(CLOSE, &landscape(), 1.0);
    // Sixteen placements up: the block at 433, its lines above the eyes.
    let dy = -16.0 * 0.05 * (1_304.0 - 390.0);
    let mut words = 0;
    for t in (0..case.length).step_by(100) {
        let (was, now) = (at(&plain, t), at(&framed, t));
        assert_eq!(now.cmds[0], was.cmds[0], "{t}: the video is not moved");
        assert!(close(
            framed.caption_block_at(OutMs::new(t)).y,
            1_164.0 + dy
        ));
        // At the default placement the words reach into the mouth band
        // somewhere in the clip; moved, never, and never into the eyes.
        for r in word_boxes(&framed, &case, t) {
            words += 1;
            assert!(
                face.eyes.over(r) == 0.0 && face.mouth.over(r) == 0.0,
                "{t}: {r:?}"
            );
        }
        // Every run of the frame is clear of the eyes: captions and overlays.
        for (text, baseline) in baselines(&now.cmds) {
            assert!(
                baseline <= face.eyes.top || baseline - 40.0 >= face.eyes.bottom,
                "{t}: {text:?} at {baseline}"
            );
        }
    }
    assert!(words > 0);
    let over_mouth = (0..case.length).step_by(100).any(|t| {
        word_boxes(&plain, &case, t)
            .iter()
            .any(|r| face.mouth.over(*r) > 0.0)
    });
    assert!(over_mouth, "unmoved, a caption is over the mouth");

    // 1,905 ms: the caption and "3,000 users". The caption 731 lp higher,
    // the visual from the zone at 804 to the bottom of the safe area, where
    // the captions were: 1,180.
    let (was, now) = (at(&plain, 1_905), at(&framed, 1_905));
    let captions = at(&plain, 1_200).cmds.len() - 1;
    assert!(was.cmds.len() > 1 + captions, "a visual is shown");
    let (texts, visual) = was.cmds[1..].split_at(captions);
    let want: Vec<DrawCmd> = moved(texts, dy)
        .into_iter()
        .chain(moved(visual, 1_180.0 - 804.0))
        .collect();
    assert_eq!(now.cmds.len(), want.len() + 1);
    for (got, want) in baselines(&now.cmds[1..]).iter().zip(baselines(&want)) {
        assert_eq!(got.0, want.0);
        assert!(close(got.1, want.1), "{got:?} is {want:?}");
    }
    for (text, baseline) in baselines(&now.cmds[1 + captions..]) {
        assert!(
            (1_180.0..=1_500.0).contains(&baseline),
            "{text:?} at {baseline}"
        );
    }
}

#[test]
fn a_small_face_moves_nothing() {
    let case = number();
    let plain = scene(&case, Some(&one_shot(None)));
    let framed = scene(&case, Some(&one_shot(Some(SMALL))));
    assert_eq!(
        framed.face_text(),
        Some(Report {
            stretches: 1,
            ..Report::default()
        })
    );
    for t in (0..case.length).step_by(100) {
        assert_eq!(at(&framed, t), at(&plain, t), "{t}");
        assert_eq!(
            framed.caption_block_at(OutMs::new(t)),
            framed.caption_block()
        );
    }
}

#[test]
fn a_placement_the_person_moved_is_kept() {
    let mut case = number();
    case.edit.caption_position = CaptionPlacement::new(0.9).unwrap();
    let plain = scene(&case, Some(&one_shot(None)));
    let framed = scene(&case, Some(&one_shot(Some(CLOSE))));
    assert_eq!(framed.face_text(), None);
    for t in (0..case.length).step_by(100) {
        assert_eq!(at(&framed, t), at(&plain, t), "{t}");
    }
    assert_eq!(
        framed.hit(OutMs::new(1_905), 62.0, 1_120.0),
        plain.hit(OutMs::new(1_905), 62.0, 1_120.0)
    );
}

#[test]
fn a_path_with_no_zone_and_no_path_are_drawn_as_before() {
    let case = number();
    let frozen = scene(&case, None);
    let none = scene(&case, Some(&FramePath::none()));
    assert_eq!(none, frozen);
    assert_eq!(none.face_text(), None);
    let centred = scene(&case, Some(&one_shot(None)));
    for t in (0..case.length).step_by(100) {
        assert_eq!(at(&centred, t), at(&frozen, t), "{t}");
    }
}

#[test]
fn each_shot_has_its_own_block_and_a_shot_shown_whole_or_split_is_left_alone() {
    let case = case(&INPUTS[1], StyleId::Clean, BTreeMap::new());
    let keys = |zone: Option<FaceZone>| {
        [
            key(0, true, FrameLayout::Single, zone),
            key(1_500, false, FrameLayout::Single, zone),
            key(3_000, true, FrameLayout::Single, zone.map(|_| SMALL)),
            key(6_000, true, FrameLayout::Fit, zone),
        ]
    };
    let plain = scene(&case, Some(&path(&keys(None))));
    let framed = scene(&case, Some(&path(&keys(Some(CLOSE)))));
    // Two shots of the crop have a zone; the close one moves, the small one
    // does not; the shot shown whole is not counted.
    let report = framed.face_text().unwrap();
    assert_eq!((report.stretches, report.captions_moved), (2, 1));
    let shifted = |t: u32| {
        let block = framed.caption_block_at(OutMs::new(t));
        block.y - framed.caption_block().y
    };
    for t in (0..3_000).step_by(250) {
        assert!(shifted(t) < -100.0, "{t}: the close shot's block");
        assert!(close(shifted(t), shifted(0)), "{t}: one block for the shot");
    }
    for t in (3_000..case.length).step_by(250) {
        assert_eq!(shifted(t), 0.0, "{t}");
        assert_eq!(at(&framed, t), at(&plain, t), "{t}");
    }
}

#[test]
fn a_speaker_who_moves_in_a_shot_has_a_block_for_each_place_changed_between_captions() {
    let case = case(&INPUTS[1], StyleId::Clean, BTreeMap::new());
    let keys = [
        key(0, true, FrameLayout::Single, Some(CLOSE)),
        key(1_500, false, FrameLayout::Single, Some(CLOSE)),
        key(3_000, false, FrameLayout::Single, Some(SMALL)),
    ];
    let framed = scene(&case, Some(&path(&keys)));
    let report = framed.face_text().unwrap();
    assert_eq!((report.stretches, report.captions_moved), (2, 1));
    let shifted = |t: u32| {
        let block = framed.caption_block_at(OutMs::new(t));
        block.y - framed.caption_block().y
    };
    assert!(shifted(0) < -100.0);
    let changes: Vec<u32> = (10..case.length)
        .step_by(10)
        .filter(|t| shifted(*t) != shifted(*t - 10))
        .collect();
    // One change, at or after half way between the two faces' keys, and
    // there the caption on screen is another one (or none is).
    let [change] = changes.as_slice() else {
        panic!("{changes:?}");
    };
    assert!(*change >= 2_250, "{change}");
    assert_eq!(shifted(case.length - 10), 0.0);
    let texts = |t: u32| -> Vec<String> {
        let lines = baselines(&at(&framed, t).cmds);
        lines.into_iter().map(|(text, _)| text).collect()
    };
    let (before, after) = (texts(*change - 10), texts(*change));
    assert!(before != after || before.is_empty(), "{before:?}");
}

#[test]
fn the_captions_stay_where_they_are_while_that_is_clear_of_where_the_speaker_moved_to() {
    let case = case(&INPUTS[1], StyleId::Clean, BTreeMap::new());
    // The close face, then in the same shot the same face lower in the
    // frame: a stretch of its own, whose mouth is under the clip's own
    // block; the block found for the first, above its eyes, is above the
    // second's too, higher than the second alone would have it.
    let lower = FaceZone {
        eyes_y: 0.52,
        mouth_y: 0.72,
        ..CLOSE
    };
    let keys = |cut: bool| {
        [
            key(0, true, FrameLayout::Single, Some(CLOSE)),
            key(1_500, false, FrameLayout::Single, Some(CLOSE)),
            key(3_000, cut, FrameLayout::Single, Some(lower)),
        ]
    };
    let shifted = |scene: &Scene, t: u32| {
        let block = scene.caption_block_at(OutMs::new(t));
        block.y - scene.caption_block().y
    };
    let moving = scene(&case, Some(&path(&keys(false))));
    let alone = scene(&case, Some(&one_shot(Some(lower))));
    let report = moving.face_text().unwrap();
    assert_eq!((report.stretches, report.captions_moved), (2, 2));
    let (first, own) = (shifted(&moving, 0), shifted(&alone, 0));
    assert!(first < own && own < 0.0, "{first} {own}");
    for t in (0..case.length).step_by(250) {
        assert_eq!(shifted(&moving, t), first, "{t}: one block for the shot");
    }
    // After a cut the same face takes its own nearest place.
    let cut = scene(&case, Some(&path(&keys(true))));
    assert_eq!(shifted(&cut, case.length - 10), own);
}

#[test]
fn hit_testing_uses_the_block_of_the_frame_on_screen() {
    let case = number();
    let plain = scene(&case, Some(&one_shot(None)));
    let framed = scene(&case, Some(&one_shot(Some(CLOSE))));
    let t = OutMs::new(1_905);
    let dy = framed.caption_block_at(t).y - framed.caption_block().y;
    assert!(dy < 0.0);
    let words = u32::try_from(case.transcript.words.len()).unwrap();
    let mut seen = 0;
    for word in (0..words).map(WordIdx::new) {
        let Some(was) = plain.word_box(t, word) else {
            continue;
        };
        seen += 1;
        let now = framed.word_box(t, word).unwrap();
        assert_eq!(
            now,
            Rect {
                y: was.y + dy,
                ..was
            }
        );
        assert_eq!(
            framed.hit(t, now.x + now.w / 2.0, now.y + now.h / 2.0),
            Some(Hit::Word(word))
        );
    }
    assert!(seen > 0);
    let block = framed.caption_block_at(t);
    assert_eq!(
        framed.hit(t, block.x + 2.0, block.y + 2.0),
        Some(Hit::Captions)
    );
    assert_eq!(plain.hit(t, block.x + 2.0, block.y + 2.0), Some(Hit::Video));
}

#[test]
fn the_hook_title_is_above_the_eyes_or_stays_where_it_is_and_is_counted() {
    let hooked = hook::with_hook(
        case(&INPUTS[3], StyleId::Clean, BTreeMap::new()),
        "The one thing nobody tells you",
        3,
        Vec::new(),
    );
    let plain = scene(&hooked, Some(&one_shot(None)));
    // The drills' face: the lockup, at the top of the safe area, ends above
    // the eyes band (743).
    let framed = scene(&hooked, Some(&one_shot(Some(CLOSE))));
    assert!(!framed.face_text().unwrap().hook_over_eyes);
    assert_eq!(at(&framed, 500), at(&plain, 500));
    // Eyes high in the frame, under the lockup: no room above them; the
    // title is drawn as it is today, and counted.
    let high = FaceZone {
        eyes_y: 0.2,
        mouth_y: 0.4,
        height: 0.55,
    };
    let under = scene(&hooked, Some(&one_shot(Some(high))));
    assert!(under.face_text().unwrap().hook_over_eyes);
    assert_eq!(at(&under, 500), at(&plain, 500));
}
