//! V6.7 part T, P356 (F2; F1's measured cause): under the finished look a
//! shot whose frames have faces is never framed on none. Each case is a
//! measured one, made to measure (the vision samples of `$KIT/runs/b6-p356/`
//! and `b6-p355b/`): the AV1 roadmap's speaker with a monitor's face behind
//! him (shown whole: now his crop); `two-80lpa`'s wide two-shot (shown
//! whole: kept); its crop on the wall between the two (now whole, or on a
//! face in a shot too short for a layout); and what must not change: a crop
//! on the face, a speaker's small window, a shot with no face, a clip no
//! wider than the crop, and the base's own path.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{
    ClipInfo, DurMs, FaceBox, FaceSample, FrameKey, FrameLayout, Hz, LUMA_BINS, NormRect,
    Orientation, Px, Rotation, TimeMs,
};
use offcut_vision::{
    NONE_SHARE, SIMILAR, Shot, WINDOW_FACE_MAX, build_path_look, build_path_with, faced,
    holds_none, larger_face, similar_pair,
};

/// The 9:16 crop's width on a 16:9 frame.
const CROP: f32 = (9.0 / 16.0) * (9.0 / 16.0);

fn face(cx: f32, h: f32, score: f32) -> FaceBox {
    let w = h * 0.42;
    let rect = NormRect {
        x: cx - w / 2.0,
        y: 0.2,
        w,
        h,
    };
    FaceBox {
        rect,
        eyes_y: rect.y + 0.35 * h,
        mouth_y: rect.y + 0.75 * h,
        score,
    }
}

fn sample(at: u32, faces: Vec<FaceBox>) -> FaceSample {
    let mut luma = [0_u8; LUMA_BINS];
    luma[4] = 120;
    luma[5] = 135;
    FaceSample {
        at: TimeMs::new(at),
        faces,
        luma,
        still: 0.3,
        edges: 0.19,
    }
}

/// `n` samples a second apart from `from`, each with `faces`.
fn run(from: u32, n: u32, faces: &[(f32, f32)]) -> Vec<FaceSample> {
    (0..n)
        .map(|i| {
            sample(
                from + i * 1_000,
                faces.iter().map(|&(cx, h)| face(cx, h, 0.92)).collect(),
            )
        })
        .collect()
}

fn refs(samples: &[FaceSample]) -> Vec<&FaceSample> {
    samples.iter().collect()
}

fn shot(start: u32, end: u32) -> Shot {
    Shot {
        start: TimeMs::new(start),
        end: TimeMs::new(end),
    }
}

fn key(at: u32, cx: f32, layout: FrameLayout) -> FrameKey {
    FrameKey {
        at: TimeMs::new(at),
        cx,
        cut: true,
        layout,
        zone: None,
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

/// The AV1 roadmap's speaker shot: the speaker (0.39 high, in the middle)
/// and the face on the monitor behind him (0.22, at the right).
const ROADMAP: [(f32, f32); 2] = [(0.52, 0.39), (0.86, 0.22)];
/// `two-80lpa`'s wide shot: two people of a size, at each side.
const WIDE: [(f32, f32); 2] = [(0.75, 0.16), (0.25, 0.14)];

#[test]
fn the_constants_are_the_measured_ones() {
    // The roadmap's 1.8 is not "of a size"; two-80lpa's 1.14 is.
    const { assert!(0.39 / 0.22 >= SIMILAR && 0.16 / 0.14 < SIMILAR) };
    const { assert!(NONE_SHARE > 0.0 && NONE_SHARE <= 1.0) };
    const { assert!(0.39 >= WINDOW_FACE_MAX) };
}

#[test]
fn one_speaker_with_a_smaller_face_behind_is_framed_on_the_speaker_not_shown_whole() {
    let samples = run(0, 10, &ROADMAP);
    let inside = refs(&samples);
    assert!(!similar_pair(&inside));
    let mut keys = vec![key(0, 0.5, FrameLayout::Fit)];
    faced(&mut keys, &shot(0, 10_000), &inside, CROP, true);
    assert_eq!(keys.len(), 1);
    assert_eq!(keys[0].layout, FrameLayout::Single);
    assert!((keys[0].cx - 0.52).abs() < 0.01, "{keys:?}");
    let zone = keys[0].zone.expect("the speaker's zone");
    assert!((zone.height - 0.39).abs() < 0.01, "{zone:?}");
    assert!(!holds_none(&keys, &inside, CROP));
}

#[test]
fn two_people_of_a_size_stay_whole() {
    let samples = run(0, 10, &WIDE);
    let inside = refs(&samples);
    assert!(similar_pair(&inside));
    assert!(larger_face(&inside).is_none());
    let mut keys = vec![key(0, 0.5, FrameLayout::Fit)];
    faced(&mut keys, &shot(0, 10_000), &inside, CROP, true);
    assert_eq!(keys, vec![key(0, 0.5, FrameLayout::Fit)]);
}

#[test]
fn a_crop_on_the_wall_between_two_of_a_size_is_shown_whole() {
    let samples = run(0, 10, &WIDE);
    let inside = refs(&samples);
    let mut keys = vec![key(0, 0.5, FrameLayout::Single)];
    assert!(holds_none(&keys, &inside, CROP));
    faced(&mut keys, &shot(0, 10_000), &inside, CROP, true);
    assert_eq!(keys.len(), 1);
    assert_eq!(keys[0].layout, FrameLayout::Fit);
}

#[test]
fn in_a_shot_too_short_for_a_layout_the_crop_only_moves_to_a_face() {
    // `two-80lpa`'s short 1 ends on the wide shot with a crop at 0.5 (D-636: no layout of its own).
    let samples = run(21_000, 1, &WIDE);
    let inside = refs(&samples);
    let mut keys = vec![key(21_000, 0.5, FrameLayout::Single)];
    faced(&mut keys, &shot(21_000, 22_000), &inside, CROP, false);
    assert_eq!(keys.len(), 1);
    assert_eq!(keys[0].layout, FrameLayout::Single);
    assert!(
        (keys[0].cx - 0.75).abs() < 0.01,
        "the highest face: {keys:?}"
    );
    assert!(!holds_none(&keys, &inside, CROP));
}

#[test]
fn a_crop_on_the_wall_beside_a_nearer_person_moves_to_them() {
    let samples = run(0, 10, &[(0.2, 0.30), (0.8, 0.16)]);
    let inside = refs(&samples);
    let mut keys = vec![key(0, 0.5, FrameLayout::Single)];
    faced(&mut keys, &shot(0, 10_000), &inside, CROP, true);
    assert_eq!(keys[0].layout, FrameLayout::Single);
    assert!(keys[0].cx < 0.25, "{keys:?}");
}

#[test]
fn what_already_holds_a_face_or_has_none_is_left_as_it_was() {
    let roadmap = run(0, 10, &ROADMAP);
    // A crop on the speaker: kept, key for key.
    let on_face = vec![
        key(0, 0.52, FrameLayout::Single),
        key(4_000, 0.5, FrameLayout::Single),
    ];
    let mut keys = on_face.clone();
    faced(&mut keys, &shot(0, 10_000), &refs(&roadmap), CROP, true);
    assert_eq!(keys, on_face);
    // A speaker's small window (a screen recording) shown whole: kept (under WINDOW_FACE_MAX).
    let window = run(0, 10, &[(0.87, 0.14)]);
    let mut keys = vec![key(0, 0.5, FrameLayout::Fit)];
    faced(&mut keys, &shot(0, 10_000), &refs(&window), CROP, true);
    assert_eq!(keys, vec![key(0, 0.5, FrameLayout::Fit)]);
    // No face (B-roll, a title card), and a face in too few samples: kept.
    let mut empty = run(0, 10, &[]);
    let mut keys = vec![key(0, 0.5, FrameLayout::Fit)];
    faced(&mut keys, &shot(0, 10_000), &refs(&empty), CROP, true);
    assert_eq!(keys, vec![key(0, 0.5, FrameLayout::Fit)]);
    empty[0] = sample(0, vec![face(0.52, 0.39, 0.92)]);
    faced(&mut keys, &shot(0, 10_000), &refs(&empty), CROP, true);
    assert_eq!(keys, vec![key(0, 0.5, FrameLayout::Fit)]);
    // A one-person shot shown whole is a "fit" the rule does not undo when it is too short for a layout.
    let mut keys = vec![key(0, 0.5, FrameLayout::Fit)];
    faced(
        &mut keys,
        &shot(0, 1_000),
        &refs(&roadmap[..1]),
        CROP,
        false,
    );
    assert_eq!(keys, vec![key(0, 0.5, FrameLayout::Fit)]);
    // A clip no wider than the crop.
    let mut keys = vec![key(0, 0.5, FrameLayout::Single)];
    faced(
        &mut keys,
        &shot(0, 10_000),
        &refs(&run(0, 10, &WIDE)),
        1.0,
        true,
    );
    assert_eq!(keys, vec![key(0, 0.5, FrameLayout::Single)]);
    // Unsure finds are no faces: the monitor's face alone, at a score under SURE_SCORE.
    let unsure: Vec<FaceSample> = (0..10)
        .map(|i| sample(i * 1_000, vec![face(0.86, 0.22, 0.3)]))
        .collect();
    let mut keys = vec![key(0, 0.5, FrameLayout::Single)];
    faced(&mut keys, &shot(0, 10_000), &refs(&unsure), CROP, true);
    assert_eq!(keys, vec![key(0, 0.5, FrameLayout::Single)]);
}

#[test]
fn the_roadmap_s_speaker_shot_is_his_crop_under_the_look_and_the_base_is_unchanged() {
    let samples = run(0, 20, &ROADMAP);
    let info = clip(1920, 1080);
    let base = build_path_with(&samples, &[], &[], &info);
    assert!(
        base.keys().iter().all(|k| k.layout == FrameLayout::Fit),
        "the base shows it whole, as before: {:?}",
        base.keys()
    );
    let look = build_path_look(&samples, &[], &[], &info);
    assert!(!look.keys().is_empty());
    assert!(
        look.keys()
            .iter()
            .all(|k| k.layout == FrameLayout::Single && (k.cx - 0.52).abs() < 0.02),
        "{:?}",
        look.keys()
    );
    // Two people of a size under the look: still the whole frame.
    let wide = run(0, 20, &WIDE);
    let look = build_path_look(&wide, &[], &[], &info);
    assert!(
        look.keys().iter().all(|k| k.layout == FrameLayout::Fit),
        "{:?}",
        look.keys()
    );
}
