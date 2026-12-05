//! (V6.5, P274) `build_path`'s tables (v6.5implementation §9, D-635; numbers
//! only, no video): a still face, a walking one, a cut, a lost face, a join,
//! 601 keys, determinism, a portrait clip; and a shot without one sure face
//! is one key at the middle (P281: what it is framed as is `tests/layout.rs`).
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{
    ClipInfo, DurMs, FaceBox, FaceSample, FrameKey, FrameLayout, FramePath, Hz, LUMA_BINS,
    MAX_FRAME_KEYS, NormRect, Orientation, Px, Rotation, TimeMs,
};
use offcut_vision::{DEAD_ZONE, LOST_HOLD_MS, MIN_PAN_MS, ZONE_KEY_MS, ZONE_STEP, build_path};

fn clip(width: u32, height: u32) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(60_000),
        display_width: Px::new(width),
        display_height: Px::new(height),
        rotation: Rotation::R0,
        orientation: if width >= height {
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

/// 16:9: the 9:16 crop is 31.640625% of the width.
const WIDE: (u32, u32) = (1920, 1080);
const CROP: f32 = 9.0 / 16.0 * 1080.0 / 1920.0;

fn face_at(cx: f32, score: f32) -> FaceBox {
    FaceBox {
        rect: NormRect {
            x: cx - 0.06,
            y: 0.2,
            w: 0.12,
            h: 0.3,
        },
        eyes_y: 0.3,
        mouth_y: 0.42,
        score,
    }
}

const DARK: [u8; LUMA_BINS] = [60, 60, 60, 60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const LIGHT: [u8; LUMA_BINS] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 60, 60, 60, 60, 0, 0];

fn sample(at: u32, faces: &[FaceBox]) -> FaceSample {
    FaceSample {
        at: TimeMs::new(at),
        faces: faces.to_vec(),
        luma: DARK,
        still: 0.8,
        edges: 0.1,
    }
}

fn one(at: u32, cx: f32) -> FaceSample {
    sample(at, &[face_at(cx, 0.9)])
}

fn path(samples: &[FaceSample]) -> FramePath {
    build_path(samples, &[], &clip(WIDE.0, WIDE.1))
}

fn cx(path: &FramePath, t: u32) -> f32 {
    path.cx_at(TimeMs::new(t)).unwrap()
}

#[test]
fn a_still_face_is_one_key_on_the_face_and_a_still_crop() {
    let samples: Vec<FaceSample> = (0..20).map(|i| one(i * 1_000, 0.62)).collect();
    let path = path(&samples);
    assert_eq!(path.keys().len(), 1);
    let key = path.keys()[0];
    assert_eq!(
        (key.at, key.cut, key.layout),
        (TimeMs::new(0), true, FrameLayout::Single)
    );
    assert!((key.cx - 0.62).abs() < 1e-6);
    let zone = key.zone.unwrap();
    assert_eq!((zone.eyes_y, zone.mouth_y, zone.height), (0.3, 0.42, 0.3));
    for t in [0, 7_300, 19_000, 40_000] {
        assert_eq!(cx(&path, t), key.cx);
    }
}

#[test]
fn a_face_that_stirs_inside_the_dead_zone_moves_nothing() {
    // The dead zone is the middle 30% of the crop: 4.7% of the width either side of
    // where the crop stands, which is where the face was first seen.
    let reach = DEAD_ZONE * CROP / 2.0;
    let stir = |i: u32| match i % 4 {
        1 => 0.8 * reach,
        3 => -0.8 * reach,
        _ => 0.0,
    };
    let samples: Vec<FaceSample> = (0..40).map(|i| one(i * 200, 0.5 + stir(i))).collect();
    let path = path(&samples);
    assert_eq!(path.keys().len(), 1, "{:?}", path.keys());
    assert_eq!(path.keys()[0].cx, 0.5);
}

#[test]
fn a_walking_face_is_followed_with_keys_that_only_go_its_way() {
    // From 0.3 to 0.7 over 8 s, a sample every 200 ms, then still for 2 s.
    let x = |t: u32| 0.3 + 0.4 * (t.min(8_000) as f32 / 8_000.0);
    let samples: Vec<FaceSample> = (0..=50).map(|i| one(i * 200, x(i * 200))).collect();
    let path = path(&samples);
    let keys = path.keys();
    assert!(keys.len() > 4 && keys.len() < 60, "{} keys", keys.len());
    assert!(keys[0].cut && keys[1..].iter().all(|key| !key.cut));
    for pair in keys.windows(2) {
        assert!(
            pair[1].cx >= pair[0].cx - 1e-6,
            "the keys go one way: {pair:?}"
        );
        assert!(pair[1].at > pair[0].at);
    }
    // The crop never leaves the face behind by more than the dead zone and a little lag.
    for t in (0..=10_000).step_by(100) {
        let off = (cx(&path, t) - x(t)).abs();
        assert!(off < 0.15 * CROP + 0.02, "at {t}: {off} of the width");
    }
    // It ends on the face and stays.
    assert!((cx(&path, 10_000) - 0.7).abs() < DEAD_ZONE * CROP / 2.0 + 1e-3);
    assert_eq!(cx(&path, 9_900), cx(&path, 60_000));
}

#[test]
fn a_move_takes_at_least_min_pan_and_the_crop_is_still_before_it_starts() {
    // Still at 0.4 until 2 s, then at 0.5 from the next sample, 100 ms later: a tenth of the
    // width is the most a face moves between two samples and is still a person (P280a: 0.6, as
    // this table read until then, is a camera cut now, and the crop jumps with it).
    let mut samples: Vec<FaceSample> = (0..=20).map(|i| one(i * 100, 0.4)).collect();
    samples.extend((21..=40).map(|i| one(i * 100, 0.5)));
    let path = path(&samples);
    let keys = path.keys();
    assert!(keys.len() >= 3, "{keys:?}");
    assert_eq!(
        cx(&path, 2_000),
        keys[0].cx,
        "still until the face has moved"
    );
    let start = keys[1].at.get();
    let land = keys
        .iter()
        .rev()
        .find(|key| (key.cx - keys.last().unwrap().cx).abs() < 1e-6)
        .unwrap()
        .at
        .get();
    assert!(
        keys.last().unwrap().at.get() - start >= MIN_PAN_MS,
        "{keys:?}"
    );
    assert!(land >= start + MIN_PAN_MS);
    assert!((cx(&path, 4_000) - 0.5).abs() < DEAD_ZONE * CROP / 2.0 + 1e-3);
}

#[test]
fn a_cut_is_two_keys_and_the_crop_jumps_with_it() {
    // The face at the left third, then (a new picture) at the right third.
    let mut samples: Vec<FaceSample> = (0..10).map(|i| one(i * 1_000, 0.33)).collect();
    samples.extend((10..20).map(|i| FaceSample {
        luma: LIGHT,
        ..one(i * 1_000, 0.67)
    }));
    let path = path(&samples);
    let keys = path.keys();
    assert_eq!(keys.len(), 2, "{keys:?}");
    assert_eq!((keys[0].at, keys[0].cut), (TimeMs::new(0), true));
    assert_eq!((keys[1].at, keys[1].cut), (TimeMs::new(10_000), true));
    assert!((keys[0].cx - 0.33).abs() < 1e-6 && (keys[1].cx - 0.67).abs() < 1e-6);
    // No time between holds a middle value.
    for t in (0..10_000).step_by(37) {
        assert_eq!(cx(&path, t), keys[0].cx, "{t}");
    }
    for t in (10_000..20_000).step_by(37) {
        assert_eq!(cx(&path, t), keys[1].cx, "{t}");
    }
}

/// P280a (CP 1's questions 7 and 8): two cameras on one room. The pictures
/// look alike to the histogram, so only the face says that the shot changed.
#[test]
fn a_cut_between_two_cameras_that_look_alike_is_a_jump_and_never_a_slide() {
    // Five samples a second: the speaker at 0.3 for 4 s, then the other camera's at 0.7.
    let mut samples: Vec<FaceSample> = (0..20).map(|i| one(i * 200, 0.3)).collect();
    samples.extend((20..40).map(|i| one(i * 200, 0.7)));
    let path = path(&samples);
    let keys = path.keys();
    assert_eq!(keys.len(), 2, "{keys:?}");
    assert_eq!((keys[0].at, keys[0].cut), (TimeMs::new(0), true));
    assert_eq!((keys[1].at, keys[1].cut), (TimeMs::new(4_000), true));
    assert!((keys[0].cx - 0.3).abs() < 1e-6 && (keys[1].cx - 0.7).abs() < 1e-6);
    // The crop is on the first speaker up to the cut and on the second from it: no time holds
    // a place between them.
    for t in (0..4_000).step_by(37) {
        assert_eq!(cx(&path, t), keys[0].cx, "{t}");
    }
    for t in (4_000..8_000).step_by(37) {
        assert_eq!(cx(&path, t), keys[1].cx, "{t}");
    }
}

/// Read every frame around the cut (the pass does, once it has found the
/// jump), the cut key is on the first frame of the new camera.
#[test]
fn a_cut_read_frame_by_frame_is_keyed_on_its_own_frame() {
    let mut samples: Vec<FaceSample> = (0..=10).map(|i| one(i * 200, 0.3)).collect();
    // 2,000 to 2,200 ms frame by frame: the cut is at 2,100.
    samples.extend([2_033, 2_067].map(|at| one(at, 0.3)));
    samples.extend([2_100, 2_133, 2_167].map(|at| one(at, 0.7)));
    samples.extend((11..=20).map(|i| one(i * 200, 0.7)));
    let path = path(&samples);
    let keys = path.keys();
    assert_eq!(keys.len(), 2, "{keys:?}");
    assert_eq!((keys[1].at, keys[1].cut), (TimeMs::new(2_100), true));
    assert_eq!(cx(&path, 2_099), keys[0].cx);
    assert_eq!(cx(&path, 2_100), keys[1].cx);
}

/// A keyframe sample every five seconds and nothing read between them (a
/// pass whose budget ended): the face is far away, but in five seconds a
/// person can be, so the crop still moves there. The finishing pass reads
/// between the two and finds the cut.
#[test]
fn five_seconds_apart_a_far_face_is_still_a_move_until_the_pass_has_read_between() {
    let samples = [one(0, 0.3), one(5_000, 0.7), one(10_000, 0.7)];
    let path = path(&samples);
    assert_eq!(path.keys().iter().filter(|key| key.cut).count(), 1);
    assert!(cx(&path, 2_500) > 0.3 && cx(&path, 2_500) < 0.7);
}

#[test]
fn a_join_of_two_parts_resets_the_crop_though_the_pictures_look_alike() {
    let mut samples: Vec<FaceSample> = (0..10).map(|i| one(i * 1_000, 0.4)).collect();
    samples.extend((10..20).map(|i| one(i * 1_000, 0.62)));
    let joined = build_path(&samples, &[TimeMs::new(9_400)], &clip(WIDE.0, WIDE.1));
    let keys = joined.keys();
    assert_eq!(keys.len(), 2, "{keys:?}");
    assert_eq!((keys[1].at, keys[1].cut), (TimeMs::new(9_400), true));
    assert_eq!(cx(&joined, 9_399), keys[0].cx);
    assert!(
        (cx(&joined, 9_400) - 0.62).abs() < 1e-6,
        "the crop is on the face from the join's first frame"
    );
    // Without the join the same samples are one shot, and the crop pans.
    let panned = path(&samples);
    assert!(panned.keys().len() >= 3 && panned.keys()[1..].iter().all(|key| !key.cut));
}

#[test]
fn a_lost_face_is_held_then_the_crop_eases_to_where_it_was_last_seen() {
    // On the face at 0.5; it drifts to 0.53 (inside the dead zone: no move), then is gone for 4 s, then back.
    let mut samples: Vec<FaceSample> = (0..5).map(|i| one(i * 500, 0.5)).collect();
    samples.extend((5..10).map(|i| one(i * 500, 0.53)));
    samples.extend((10..18).map(|i| sample(i * 500, &[])));
    samples.extend((18..110).map(|i| one(i * 500, 0.53)));
    let path = path(&samples);
    let keys = path.keys();
    assert_eq!(keys.len(), 3, "{keys:?}");
    let lost_at = 5_000;
    assert_eq!(
        cx(&path, lost_at + LOST_HOLD_MS),
        keys[0].cx,
        "held for the hold"
    );
    assert_eq!(keys[1].at.get(), lost_at + LOST_HOLD_MS);
    assert_eq!(keys[2].at.get(), lost_at + LOST_HOLD_MS + MIN_PAN_MS);
    assert!((keys[2].cx - 0.53).abs() < 0.01, "{keys:?}");
    let mid = cx(&path, lost_at + LOST_HOLD_MS + MIN_PAN_MS / 2);
    assert!(
        mid > keys[0].cx && mid < keys[2].cx,
        "eased, not jumped: {mid}"
    );
}

/// `one`, with the face `dy` of the height lower in the frame.
fn lowered(at: u32, cx: f32, dy: f32) -> FaceSample {
    let mut face = face_at(cx, 0.9);
    face.rect.y += dy;
    face.eyes_y += dy;
    face.mouth_y += dy;
    sample(at, &[face])
}

#[test]
fn a_face_that_moves_up_or_down_gets_a_key_for_its_zone_and_the_crop_stays() {
    // A sample every 500 ms; from 2 s to 4 s the speaker sinks by 0.12 of the
    // height, 0.03 a sample, and never moves sideways.
    let sunk = |at: u32| at.saturating_sub(2_000).min(2_000) as f32 / 2_000.0 * 0.12;
    let sinking: Vec<FaceSample> = (0..=20)
        .map(|i| lowered(i * 500, 0.5, sunk(i * 500)))
        .collect();
    let still: Vec<FaceSample> = (0..=20).map(|i| one(i * 500, 0.5)).collect();
    let (moved, flat) = (path(&sinking), path(&still));
    assert_eq!(flat.keys().len(), 1);
    for t in (0..10_000).step_by(100) {
        assert_eq!(cx(&moved, t), cx(&flat, t), "{t}: the crop stays");
    }
    // Two keys once the eyes are more than `ZONE_STEP` from the last key's
    // in two samples running,
    // at 3 s (0.06 lower) and at 4 s (0.06 lower again): the zone as it
    // was at the sample before, and the new one. None after.
    let zones: Vec<(u32, bool, f32, f32)> = moved
        .keys()
        .iter()
        .map(|key| {
            let zone = key.zone.unwrap();
            (key.at.get(), key.cut, zone.eyes_y, zone.mouth_y)
        })
        .collect();
    let near = |a: f32, b: f32| (a - b).abs() < 1e-4;
    assert_eq!(zones.len(), 5, "{zones:?}");
    for (key, (at, cut, lower)) in zones.iter().zip([
        (0, true, 0.0),
        (2_500, false, 0.0),
        (3_000, false, 0.06),
        (3_500, false, 0.06),
        (4_000, false, 0.12),
    ]) {
        assert_eq!((key.0, key.1), (at, cut), "{zones:?}");
        assert!(
            near(key.2, 0.3 + lower) && near(key.3, 0.42 + lower),
            "{zones:?}"
        );
    }
    // A face that stirs up and down by less than `ZONE_STEP` has no such key.
    let stirring: Vec<FaceSample> = (0..=20)
        .map(|i| lowered(i * 500, 0.5, if i % 2 == 0 { 0.0 } else { 0.9 * ZONE_STEP }))
        .collect();
    assert_eq!(path(&stirring).keys().len(), 1);
    // One sample 0.1 lower and the next back where it was is the detector's
    // slip, and a drop seen in the shot's last sample alone is not keyed.
    let slip: Vec<FaceSample> = (0..=20)
        .map(|i| lowered(i * 500, 0.5, if i == 8 || i == 20 { 0.1 } else { 0.0 }))
        .collect();
    assert_eq!(path(&slip).keys().len(), 1);
    // Read five times a second, a face that drops at once is keyed no
    // sooner than `ZONE_KEY_MS` after the key before.
    let dropped: Vec<FaceSample> = (0..=20)
        .map(|i| lowered(i * 200, 0.5, if i >= 2 { 0.1 } else { 0.0 }))
        .collect();
    let at: Vec<u32> = path(&dropped).keys().iter().map(|k| k.at.get()).collect();
    assert_eq!(at, [0, ZONE_KEY_MS - 200, ZONE_KEY_MS]);
}

#[test]
fn a_mouth_that_speaks_and_a_box_that_stirs_make_no_key_and_a_key_s_zone_is_steadied() {
    // The eyes still; the mouth 0.05 lower in one sample of three, and the
    // box a quarter higher in another: a talking face as a detector reads it.
    let talking = |at: u32, dy: f32| {
        let i = at / 500;
        let mut face = face_at(0.5, 0.9);
        face.eyes_y += dy;
        face.mouth_y += dy + if i % 3 == 1 { 0.05 } else { 0.0 };
        face.rect.h *= if i % 3 == 2 { 1.25 } else { 1.0 };
        sample(at, &[face])
    };
    let still: Vec<FaceSample> = (0..=20).map(|i| talking(i * 500, 0.0)).collect();
    assert_eq!(path(&still).keys().len(), 1);
    // The same face, sunk by 0.1 from 5 s on: the key for it holds the
    // mouth and the height most of the last samples had, under its eyes.
    let sunk: Vec<FaceSample> = (0..=20)
        .map(|i| talking(i * 500, if i >= 10 { 0.1 } else { 0.0 }))
        .collect();
    let keys = path(&sunk).keys().to_vec();
    let zone = keys.last().unwrap().zone.unwrap();
    assert_eq!(keys.len(), 3, "{keys:?}");
    assert!((zone.eyes_y - 0.4).abs() < 1e-4, "{zone:?}");
    assert!((zone.mouth_y - 0.52).abs() < 1e-4, "{zone:?}");
    assert!((zone.height - 0.3).abs() < 1e-4, "{zone:?}");
}

#[test]
fn a_move_s_landing_takes_the_zone_the_face_has_when_it_lands() {
    // The face walks right and sinks as it goes: the key the move lands on
    // holds the last zone read before it.
    let walk: Vec<FaceSample> = (0..=10)
        .map(|i| lowered(i * 200, 0.3 + 0.02 * i as f32, 0.02 * i as f32))
        .collect();
    let keys = path(&walk).keys().to_vec();
    let first = keys.first().unwrap().zone.unwrap();
    let last = keys.last().unwrap().zone.unwrap();
    assert!(keys.len() >= 3);
    assert!(last.eyes_y - first.eyes_y > 0.1, "{keys:?}");
}

#[test]
fn a_face_at_the_frame_s_edge_keeps_the_crop_inside_the_source() {
    let left = path(&(0..5).map(|i| one(i * 1_000, 0.05)).collect::<Vec<_>>());
    let right = path(&(0..5).map(|i| one(i * 1_000, 0.97)).collect::<Vec<_>>());
    assert!((left.keys()[0].cx - CROP / 2.0).abs() < 1e-6);
    assert!((right.keys()[0].cx - (1.0 - CROP / 2.0)).abs() < 1e-6);
}

#[test]
fn a_shot_without_one_sure_face_is_one_key_at_the_middle_with_no_zone() {
    let centre = |samples: &[FaceSample]| {
        let path = path(samples);
        let keys: Vec<FrameKey> = path.keys().to_vec();
        assert_eq!(keys.len(), 1, "{keys:?}");
        assert_eq!((keys[0].cx, keys[0].cut, keys[0].zone), (0.5, true, None));
    };
    // No face at all.
    centre(&(0..8).map(|i| sample(i * 1_000, &[])).collect::<Vec<_>>());
    // Two sure faces.
    centre(
        &(0..8)
            .map(|i| sample(i * 1_000, &[face_at(0.3, 0.9), face_at(0.7, 0.9)]))
            .collect::<Vec<_>>(),
    );
    // A face the detector is not sure of.
    centre(
        &(0..8)
            .map(|i| sample(i * 1_000, &[face_at(0.7, 0.4)]))
            .collect::<Vec<_>>(),
    );
    // One sure face in 6 of 10 samples: under the sure share.
    centre(
        &(0..10)
            .map(|i| {
                if i < 6 {
                    one(i * 1_000, 0.7)
                } else {
                    sample(i * 1_000, &[])
                }
            })
            .collect::<Vec<_>>(),
    );
    // One sure face and one the detector is not sure of: the unsure one is not counted.
    let followed = path(
        &(0..8)
            .map(|i| sample(i * 1_000, &[face_at(0.7, 0.9), face_at(0.2, 0.3)]))
            .collect::<Vec<_>>(),
    );
    assert!((followed.keys()[0].cx - 0.7).abs() < 1e-6);
}

/// P280a: read five times a second, a long shot of one speaker will hold a
/// sample or two with a second sure find. They count against the sure share
/// and no more: the speaker is still followed.
#[test]
fn a_second_sure_face_in_a_sample_or_two_does_not_cost_the_shot_its_path() {
    // 100 samples of a face that walks from 0.4 to 0.6; in one of them a second sure face.
    let walk = |i: u32| 0.4 + 0.002 * i as f32;
    let samples: Vec<FaceSample> = (0..100)
        .map(|i| {
            if i == 4 {
                sample(i * 200, &[face_at(walk(i), 0.92), face_at(0.2, 0.75)])
            } else {
                one(i * 200, walk(i))
            }
        })
        .collect();
    let followed = path(&samples);
    assert!(
        (followed.keys()[0].cx - 0.4).abs() < 1e-6,
        "{:?}",
        followed.keys()
    );
    assert!(followed.keys().len() > 2);
    assert!((cx(&followed, 19_800) - 0.598).abs() < DEAD_ZONE * CROP / 2.0 + 1e-3);
    // The same shot with two sure faces in 30 samples of 100 is not one speaker's: the centre crop.
    let crowded: Vec<FaceSample> = (0..100)
        .map(|i| {
            if i % 10 < 3 {
                sample(i * 200, &[face_at(walk(i), 0.92), face_at(0.2, 0.75)])
            } else {
                one(i * 200, walk(i))
            }
        })
        .collect();
    let keys = path(&crowded).keys().to_vec();
    assert_eq!(keys.len(), 1, "{keys:?}");
    assert_eq!((keys[0].cx, keys[0].zone), (0.5, None));
}

#[test]
fn a_portrait_clip_has_nowhere_to_move_and_keeps_the_zone() {
    let samples: Vec<FaceSample> = (0..10)
        .map(|i| one(i * 1_000, 0.2 + 0.06 * i as f32))
        .collect();
    for (w, h) in [(1080, 1920), (1080, 1350), (720, 1280)] {
        let path = build_path(&samples, &[], &clip(w, h));
        if 9.0 / 16.0 * h as f32 / w as f32 >= 1.0 {
            assert_eq!(path.keys().len(), 1, "{w}x{h}");
            assert_eq!(path.keys()[0].cx, 0.5);
            assert!(path.keys()[0].zone.is_some());
        } else {
            // 4:5 is wider than 9:16: the crop has a little room and stays inside it.
            let half = 9.0 / 16.0 * h as f32 / w as f32 / 2.0;
            assert!(
                path.keys()
                    .iter()
                    .all(|key| key.cx >= half - 1e-6 && key.cx <= 1.0 - half + 1e-6)
            );
        }
    }
}

#[test]
fn more_than_600_keys_are_thinned_to_600_and_every_cut_is_kept() {
    // 700 shots of 100 ms: a cut key each, more than the limit; then 5 shots of a zig-zag walk.
    let cuts: Vec<FaceSample> = (0..700_u32)
        .map(|i| FaceSample {
            luma: if i.is_multiple_of(2) { DARK } else { LIGHT },
            ..one(i * 100, 0.5)
        })
        .collect();
    let all_cuts = path(&cuts);
    assert_eq!(all_cuts.keys().len(), MAX_FRAME_KEYS);
    assert!(all_cuts.keys().iter().all(|key| key.cut));

    // 4 shots, each a walk back and forth sampled every 500 ms for 100 s: far more than 600 keys.
    // A tenth of the width a step (P280a: 0.3 to 0.7 in half a second, as this table read until
    // then, is faster than a person and would be a cut at every step).
    let zig = |i: u32| if (i / 2).is_multiple_of(2) { 0.4 } else { 0.5 };
    let walk: Vec<FaceSample> = (0..800_u32)
        .map(|i| FaceSample {
            luma: if (i / 200).is_multiple_of(2) {
                DARK
            } else {
                LIGHT
            },
            ..one(i * 500, zig(i))
        })
        .collect();
    let thinned = path(&walk);
    assert_eq!(thinned.keys().len(), MAX_FRAME_KEYS);
    let cut_times: Vec<u32> = thinned
        .keys()
        .iter()
        .filter(|key| key.cut)
        .map(|key| key.at.get())
        .collect();
    assert_eq!(cut_times, [0, 100_000, 200_000, 300_000]);
    assert!(!thinned.is_none());
}

#[test]
fn the_same_samples_give_the_same_path_in_any_order_and_no_samples_give_none() {
    let x = |t: u32| 0.3 + 0.4 * (t as f32 / 10_000.0);
    let samples: Vec<FaceSample> = (0..=50).map(|i| one(i * 200, x(i * 200))).collect();
    let first = path(&samples);
    assert_eq!(first, path(&samples));
    let mut shuffled = samples.clone();
    shuffled.reverse();
    shuffled.swap(3, 17);
    assert_eq!(first, path(&shuffled));
    // A sample given twice counts once.
    let mut doubled = samples.clone();
    doubled.push(samples[10].clone());
    assert_eq!(first, path(&doubled));

    assert!(path(&[]).is_none());
    assert!(build_path(&samples, &[], &clip(0, 1080)).is_none());
    assert!(build_path(&samples, &[], &clip(1920, 0)).is_none());
}
