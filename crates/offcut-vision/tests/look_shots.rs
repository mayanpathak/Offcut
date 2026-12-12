//! V6.6b (QT6 to QT8) `look_shots.rs` through `build_path_look`: each fault
//! read on the product, made to measure: the crop of one camera left on the
//! other's picture (a cut the base does not see), two speakers cropped
//! together, the crop held beside the face and moved to it in a snap; and
//! what must not change: a knocked camera, a face behind the speaker, a
//! speaker who walks, a clip no wider than the crop.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{
    ClipInfo, DurMs, FaceBox, FaceSample, FrameKey, FrameLayout, FramePath, Hz, LUMA_BINS,
    NormRect, Orientation, Px, Rotation, TimeMs,
};
use offcut_vision::{
    CUT_MIN_SAMPLES, CUT_SHARE, CUT_SHOT_SHARE, MIN_PAN_MS, REST_SLACK, SLOW_PAN_MS, WIDE_SHARE,
    build_path_look, build_path_with, cut_between, cut_between_look, cut_by, look_cuts, not_held,
    same_camera, two_speakers,
};

/// The 9:16 crop's width in a 16:9 frame.
const CROP: f32 = 9.0 / 16.0 * 9.0 / 16.0;

/// One camera's histogram, and another's on the same dark room: 0.216
/// apart, under the base's `SHOT_DIFF`.
fn luma(other: bool) -> [u8; LUMA_BINS] {
    let mut luma = [0_u8; LUMA_BINS];
    if other {
        luma[1] = 200;
        luma[5] = 55;
    } else {
        luma[1] = 255;
    }
    luma
}

fn face(cx: f32, h: f32) -> FaceBox {
    let rect = NormRect {
        x: cx - 0.05,
        y: 0.2,
        w: 0.10,
        h,
    };
    FaceBox {
        rect,
        eyes_y: rect.y + 0.35 * rect.h,
        mouth_y: rect.y + 0.75 * rect.h,
        score: 0.9,
    }
}

fn sample(at: u32, faces: Vec<FaceBox>, still: f32, other: bool) -> FaceSample {
    FaceSample {
        at: TimeMs::new(at),
        faces,
        luma: luma(other),
        still,
        edges: 0.12,
    }
}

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

/// `n` samples five times a second from `from`; `make` gives each its faces
/// and its stillness from its index.
fn run(
    from: u32,
    n: u32,
    other: bool,
    make: impl Fn(u32) -> (Vec<FaceBox>, f32),
) -> Vec<FaceSample> {
    (0..n)
        .map(|i| {
            let (faces, still) = make(i);
            sample(from + i * 200, faces, still, other)
        })
        .collect()
}

/// A speaker's camera: the face at `cx`; the first sample's picture is new.
fn speaker(from: u32, n: u32, cx: f32, other: bool) -> Vec<FaceSample> {
    run(from, n, other, |i| {
        (vec![face(cx, 0.25)], if i == 0 { 0.02 } else { 0.8 })
    })
}

/// A picture that moves, with nobody found in it.
fn nobody(from: u32, n: u32, other: bool) -> Vec<FaceSample> {
    run(from, n, other, |i| {
        (Vec::new(), if i == 0 { 0.02 } else { 0.3 })
    })
}

fn paths(samples: &[FaceSample]) -> (FramePath, FramePath) {
    let wide = clip(1920, 1080);
    (
        build_path_with(samples, &[], &[], &wide),
        build_path_look(samples, &[], &[], &wide),
    )
}

fn cuts(path: &FramePath) -> Vec<u32> {
    path.keys()
        .iter()
        .filter(|key| key.cut)
        .map(|key| key.at.get())
        .collect()
}

fn key_at(path: &FramePath, at: u32) -> FrameKey {
    *path
        .keys()
        .iter()
        .rev()
        .find(|key| key.at.get() <= at)
        .unwrap()
}

fn cx_at(path: &FramePath, at: u32) -> f32 {
    path.cx_at(TimeMs::new(at)).unwrap()
}

/// The guest's camera, 1.8 s of the host's in which nobody is found, the
/// guest's again: one room, and histograms the base calls one shot.
fn two_cameras() -> Vec<FaceSample> {
    let mut samples = speaker(0, 41, 0.42, false);
    samples.extend(nobody(8_200, 9, true));
    samples.extend(speaker(10_000, 21, 0.42, false));
    samples
}

#[test]
fn a_cut_the_base_does_not_see_starts_a_shot() {
    let samples = two_cameras();
    let (base, look) = paths(&samples);
    // The base: one shot, and the guest's crop on the host's picture.
    assert_eq!(cuts(&base), [0]);
    assert!((cx_at(&base, 9_000) - 0.42).abs() < 0.02);
    // The look: the picture is all new, its histogram moved, the face is gone.
    let found: Vec<u32> = look_cuts(&samples, &[]).iter().map(|at| at.get()).collect();
    assert_eq!(found, [8_200, 10_000]);
    assert_eq!(cuts(&look), [0, 8_200, 10_000]);
    // Nobody found, no camera known: the base's centre crop, not the guest's.
    let host = key_at(&look, 9_000);
    assert_eq!(
        (host.cx, host.layout, host.zone),
        (0.5, FrameLayout::Single, None)
    );
    assert!((cx_at(&look, 11_000) - 0.42).abs() < 0.02);
}

#[test]
fn a_join_and_a_cut_of_the_base_are_not_named_again() {
    let samples = two_cameras();
    let joins = [TimeMs::new(8_200)];
    let found: Vec<u32> = look_cuts(&samples, &joins)
        .iter()
        .map(|at| at.get())
        .collect();
    assert_eq!(found, [10_000]);
    // A cut the base sees by the face's jump: the host found on his camera.
    let mut seen = speaker(0, 41, 0.42, false);
    seen.extend(speaker(8_200, 21, 0.60, true));
    assert_eq!(look_cuts(&seen, &[]), []);
    let (base, look) = paths(&seen);
    assert_eq!(cuts(&base), [0, 8_200]);
    assert_eq!(cuts(&look), [0, 8_200]);
}

#[test]
fn a_picture_that_is_new_with_the_face_where_it_was_is_no_new_shot() {
    // A punch-in or a jump cut on the same speaker: the histogram moved, the face did not.
    let mut samples = speaker(0, 21, 0.42, false);
    samples.extend(speaker(4_200, 21, 0.44, true));
    assert_eq!(look_cuts(&samples, &[]), []);
    // A knocked camera, a book lifted into the picture: nothing unchanged, the histogram as it was.
    let mut knocked = speaker(0, 21, 0.42, false);
    knocked.extend(nobody(4_200, 9, false));
    assert_eq!(look_cuts(&knocked, &[]), []);
    // A picture that moves a great deal and is not all new.
    let mut moving = speaker(0, 21, 0.42, false);
    moving.extend(run(4_200, 9, true, |_| (Vec::new(), 0.2)));
    assert_eq!(look_cuts(&moving, &[]), []);
}

#[test]
fn a_shot_nobody_is_found_in_is_framed_as_its_cameras_other_shots() {
    // The guest, the host (found), the guest, then the host's camera with nobody found.
    let mut samples = speaker(0, 21, 0.42, false);
    samples.extend(speaker(4_200, 21, 0.60, true));
    samples.extend(speaker(8_400, 41, 0.42, false));
    samples.extend(nobody(16_600, 9, true));
    let (base, look) = paths(&samples);
    assert_eq!(cuts(&base), [0, 4_200, 8_400]);
    assert!(
        (cx_at(&base, 17_400) - 0.42).abs() < 0.02,
        "the guest's crop on the host"
    );
    assert_eq!(cuts(&look), [0, 4_200, 8_400, 16_600]);
    let host = key_at(&look, 17_400);
    assert!((host.cx - 0.60).abs() < 0.02, "{host:?}");
    assert_eq!((host.layout, host.zone), (FrameLayout::Single, None));
}

#[test]
fn a_camera_is_named_only_when_no_other_is_nearly_as_near() {
    let (guest, host) = (luma(false), luma(true));
    assert_eq!(
        same_camera(&host, &[(guest, 0.42), (host, 0.60)]),
        Some(0.60)
    );
    // Nothing near.
    assert_eq!(same_camera(&host, &[(guest, 0.42)]), None);
    assert_eq!(same_camera(&host, &[]), None);
    // Two cameras alike to the histogram, framed in two places: nothing is said.
    let mut alike = host;
    alike[5] = 50;
    alike[6] = 5;
    assert_eq!(same_camera(&host, &[(alike, 0.42), (host, 0.60)]), None);
    // Two shots alike and framed in one place agree.
    assert_eq!(
        same_camera(&host, &[(alike, 0.61), (host, 0.60)]),
        Some(0.60)
    );
}

#[test]
fn two_speakers_are_shown_whole() {
    // Side by side inside one crop: the base crops the pair (a group), the look shows the frame.
    let pair = run(0, 31, false, |_| {
        (vec![face(0.45, 0.2), face(0.55, 0.2)], 0.8)
    });
    let (base, look) = paths(&pair);
    let (was, is) = (key_at(&base, 3_000), key_at(&look, 3_000));
    assert_eq!(was.layout, FrameLayout::Single);
    assert!(was.zone.is_some());
    assert_eq!(
        (is.layout, is.cx, is.zone, is.cut),
        (FrameLayout::Fit, 0.5, None, true)
    );
    assert_eq!(look.keys().len(), 1);
    let inside: Vec<&FaceSample> = pair.iter().collect();
    assert!(two_speakers(&inside));
}

#[test]
fn a_face_behind_the_speaker_or_seen_once_is_not_a_second_speaker() {
    // A face half the speaker's height behind them: a poster, an audience.
    let poster = run(0, 31, false, |_| {
        (vec![face(0.42, 0.30), face(0.60, 0.12)], 0.8)
    });
    let inside: Vec<&FaceSample> = poster.iter().collect();
    assert!(!two_speakers(&inside));
    let (base, look) = paths(&poster);
    assert_eq!(key_at(&look, 3_000).layout, FrameLayout::Single);
    assert_eq!(base.keys(), look.keys());
    // A second face of a size in two samples of thirty-one: the detector's slip.
    let slip = run(0, 31, false, |i| {
        let mut faces = vec![face(0.42, 0.25)];
        if i == 10 || i == 20 {
            faces.push(face(0.60, 0.25));
        }
        (faces, 0.8)
    });
    let inside: Vec<&FaceSample> = slip.iter().collect();
    assert!(!two_speakers(&inside));
    // One face found twice, a little apart, is one face.
    let twice = run(0, 31, false, |_| {
        (vec![face(0.42, 0.25), face(0.44, 0.25)], 0.8)
    });
    let inside: Vec<&FaceSample> = twice.iter().collect();
    assert!(!two_speakers(&inside));
}

#[test]
fn a_clip_no_wider_than_the_crop_is_never_shown_whole() {
    let pair = run(0, 31, false, |_| {
        (vec![face(0.35, 0.2), face(0.65, 0.2)], 0.8)
    });
    let tall = clip(1080, 1920);
    let base = build_path_with(&pair, &[], &[], &tall);
    let look = build_path_look(&pair, &[], &[], &tall);
    assert_eq!(base.keys(), look.keys());
    assert!(
        look.keys()
            .iter()
            .all(|key| key.layout == FrameLayout::Single)
    );
}

#[test]
fn the_crop_holds_where_the_face_rests() {
    // The face is at 0.40 when the shot starts and rests at 0.42: inside the base's dead zone.
    let samples = run(0, 41, false, |i| {
        (vec![face(if i == 0 { 0.40 } else { 0.42 }, 0.25)], 0.8)
    });
    let (base, look) = paths(&samples);
    assert!(
        (cx_at(&base, 4_000) - 0.40).abs() < 0.005,
        "the base holds where the face was"
    );
    // 0.02 of the picture is more than the slack the look allows (`REST_SLACK` of the crop's width).
    const { assert!(0.02 > REST_SLACK * CROP) };
    for at in [0, 1_000, 4_000, 8_000] {
        assert!(
            (cx_at(&look, at) - 0.42).abs() < 0.005,
            "at {at}: {}",
            cx_at(&look, at)
        );
    }
    // No key is added, moved or taken away.
    let times = |path: &FramePath| path.keys().iter().map(|key| key.at).collect::<Vec<_>>();
    assert_eq!(times(&base), times(&look));
    assert_eq!(cuts(&look), [0]);
}

#[test]
fn a_face_that_rests_where_the_crop_holds_keeps_the_bases_keys() {
    let samples = speaker(0, 41, 0.42, false);
    let (base, look) = paths(&samples);
    assert_eq!(base.keys(), look.keys());
}

/// The landing of the first move of a path: where it starts and where it lands.
fn first_move(path: &FramePath) -> (u32, u32) {
    let keys = path.keys();
    let land = keys
        .iter()
        .position(|key| !key.cut && (key.cx - keys[0].cx).abs() > 0.001)
        .unwrap();
    (keys[land - 1].at.get(), keys[land].at.get())
}

#[test]
fn a_small_move_after_which_the_speaker_rests_takes_a_second() {
    // Three seconds at 0.42, then the speaker shifts to 0.46 and stays.
    let samples = run(0, 41, false, |i| {
        (vec![face(if i < 15 { 0.42 } else { 0.46 }, 0.25)], 0.8)
    });
    let (base, look) = paths(&samples);
    let (from, landed) = first_move(&base);
    assert!(
        landed - from <= MIN_PAN_MS + 400,
        "the base lands in a snap: {from} to {landed}"
    );
    let (start, lands) = first_move(&look);
    assert_eq!(start, from);
    assert_eq!(lands, from + SLOW_PAN_MS);
    assert!(cx_at(&look, 8_000) > 0.44);
    // Half way through the move the crop is between the two places.
    let half = cx_at(&look, from + SLOW_PAN_MS / 2);
    assert!(half > 0.42 && half < 0.46, "{half}");
}

#[test]
fn a_speaker_who_walks_is_followed_at_the_bases_pace() {
    // A fifth of the crop's width a second, for eight seconds.
    let samples = run(0, 41, false, |i| {
        (vec![face(0.30 + 0.0126 * i as f32, 0.25)], 0.8)
    });
    let (base, look) = paths(&samples);
    let times = |path: &FramePath| path.keys().iter().map(|key| key.at).collect::<Vec<_>>();
    assert_eq!(times(&base), times(&look));
    // The face is never further from the crop's middle than under the base, to a hair.
    let worst = |path: &FramePath| {
        samples
            .iter()
            .map(|s| (s.faces[0].rect.centre_x() - path.cx_at(s.at).unwrap()).abs())
            .fold(0.0_f32, f32::max)
    };
    assert!(
        worst(&look) <= worst(&base) + REST_SLACK * CROP,
        "{} {}",
        worst(&look),
        worst(&base)
    );
}

#[test]
fn two_neighbours_tell_the_sampler_where_a_cut_of_the_look_is() {
    // The picture is all new, its histogram moved, the face a little aside (too little for the base's jump): the look's cut, not the base's.
    let before = sample(4_000, vec![face(0.30, 0.25)], 0.20, false);
    let at = sample(4_200, vec![face(0.40, 0.25)], 0.02, true);
    assert!(!cut_between(&before, &at, None));
    assert!(cut_between_look(&before, &at, None));
    // The face where it was: the same shot. And two samples too far apart say nothing.
    let held = sample(4_200, vec![face(0.31, 0.25)], 0.02, true);
    assert!(!cut_between_look(&before, &held, None));
    let late = sample(9_000, vec![face(0.40, 0.25)], 0.02, true);
    assert!(!cut_between_look(&before, &late, None));
    // Whatever the base calls a cut is one here too.
    let far = sample(4_200, vec![face(0.40, 0.25)], 0.02, false);
    let mut other = far.clone();
    other.luma = [0; LUMA_BINS];
    other.luma[9] = 255;
    assert!(cut_between(&before, &other, None));
    assert!(cut_between_look(&before, &other, None));
}

#[test]
fn a_shot_nobody_is_found_in_whose_camera_is_not_known_keeps_its_full_screen_crop() {
    // The founder, 2026-12-12: "B-roll full screen". The guest, 3 s of another camera in which
    // nobody is found, the guest again: the middle crop, as the base's, never the whole frame.
    let mut samples = speaker(0, 41, 0.42, false);
    samples.extend(nobody(8_200, 16, true));
    samples.extend(speaker(11_400, 21, 0.42, false));
    let (_, look) = paths(&samples);
    assert_eq!(cuts(&look), [0, 8_200, 11_400]);
    let shown = key_at(&look, 9_000);
    assert_eq!((shown.layout, shown.cx), (FrameLayout::Single, 0.5));
}

#[test]
fn a_close_up_wider_than_the_crop_is_shown_whole() {
    // QT12: the speaker, then 4 s of a close-up whose face is 0.32 of the frame's width (the
    // crop shows 0.316), the speaker again.
    let big = |cx: f32| {
        let mut b = face(cx, 0.6);
        b.rect.x = cx - 0.16;
        b.rect.w = 0.32;
        b
    };
    let mut samples = speaker(0, 41, 0.42, false);
    samples.extend(run(8_200, 20, true, |i| {
        (vec![big(0.5)], if i == 0 { 0.02 } else { 0.8 })
    }));
    samples.extend(speaker(12_200, 21, 0.42, false));
    let (base, look) = paths(&samples);
    assert_eq!(key_at(&base, 10_000).layout, FrameLayout::Single);
    assert_eq!(key_at(&look, 10_000).layout, FrameLayout::Fit);
    // The speaker's own shots are followed as before.
    assert_eq!(key_at(&look, 4_000).layout, FrameLayout::Single);
    assert_eq!(key_at(&look, 13_000).layout, FrameLayout::Single);
    // A close-up too short for a layout of its own keeps its crop (the base's rule, D-636).
    let mut flash = speaker(0, 41, 0.42, false);
    flash.extend(run(8_200, 6, true, |i| {
        (vec![big(0.5)], if i == 0 { 0.02 } else { 0.8 })
    }));
    flash.extend(speaker(9_400, 21, 0.42, false));
    let (_, look) = paths(&flash);
    assert_eq!(key_at(&look, 8_800).layout, FrameLayout::Single);
    assert!((WIDE_SHARE - 0.85).abs() < f32::EPSILON);
}

#[test]
fn a_face_is_cut_when_a_quarter_of_it_is_outside_the_crop() {
    let rect = |x: f32| NormRect {
        x,
        y: 0.2,
        w: 0.10,
        h: 0.25,
    };
    // The crop at 0.5 runs from 0.342 to 0.658 of a 16:9 frame.
    let left = 0.5 - CROP / 2.0;
    assert!(!cut_by(&rect(left), 0.5, CROP));
    assert!(
        !cut_by(&rect(left - 0.02), 0.5, CROP),
        "a fifth outside is not cut"
    );
    assert!(cut_by(&rect(left - 0.03), 0.5, CROP));
    assert!(cut_by(&rect(0.5 + CROP / 2.0 - 0.07), 0.5, CROP));
    // A crop asked beyond the frame's edge stays in the frame, and holds a face at the edge.
    assert!(!cut_by(&rect(0.9), 0.95, CROP));
    assert!((CUT_SHARE - 0.25).abs() < f32::EPSILON);
}

#[test]
fn a_followed_face_the_crop_does_not_hold_shows_the_shot_whole() {
    // Keys that hold the crop at 0.42 while the face is at 0.70 in half the samples.
    let key = |at: u32, cx: f32, cut: bool| FrameKey {
        at: TimeMs::new(at),
        cx,
        cut,
        layout: FrameLayout::Single,
        zone: None,
    };
    let held = [key(0, 0.42, true)];
    let mut samples = speaker(0, 10, 0.42, false);
    let inside: Vec<&FaceSample> = samples.iter().collect();
    assert!(!not_held(&held, &inside, CROP));
    samples.extend(speaker(2_000, 10, 0.70, false));
    let inside: Vec<&FaceSample> = samples.iter().collect();
    assert!(not_held(&held, &inside, CROP));
    // One sample of twenty is a detector's slip, not a shot the crop does not hold.
    let mut slip = speaker(0, 19, 0.42, false);
    slip.extend(speaker(3_800, 1, 0.70, false));
    let inside: Vec<&FaceSample> = slip.iter().collect();
    assert!(!not_held(&held, &inside, CROP));
    // Keys that move with the face hold it.
    let moving = [
        key(0, 0.42, true),
        key(1_800, 0.42, false),
        key(2_200, 0.70, false),
    ];
    let inside: Vec<&FaceSample> = samples.iter().collect();
    assert!(!not_held(&moving, &inside, CROP));
    assert_eq!((CUT_MIN_SAMPLES, CUT_SHOT_SHARE), (2, 0.15));
}
