//! (V6.5, P279) TE-39's line, as a table (v6.5implementation §9; numbers
//! only, no video): on the recipe of `fixtures/.gen/vision/face_moving.mp4`
//! (a face that walks 16% of the crop's width a second to the right for 8 s,
//! back for 8 s, then stands for 4 s), sampled as the sampler samples it, the
//! crop's centre stays within 15% of the crop's width of the face for at
//! least 95% of the frames; and a face that stands is a crop that stands.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{
    ClipInfo, DurMs, FaceBox, FaceSample, FramePath, Hz, LUMA_BINS, NormRect, Orientation, Px,
    Rotation, TimeMs,
};
use offcut_vision::build_path;

/// The fixtures' frame, and its 9:16 crop as a share of the width.
const WIDTH: f32 = 1280.0;
const CROP: f32 = 405.0 / 1280.0;
/// The line: 15% of the crop's width.
const LINE: f32 = 0.15;

fn clip() -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(20_000),
        display_width: Px::new(1280),
        display_height: Px::new(720),
        rotation: Rotation::R0,
        orientation: Orientation::Landscape,
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

/// The recipe: the reference at 60% (768 px wide), its left edge at 64 px a
/// second to the right for 8 s, back for 8 s, then still; the face is a
/// little right of the reference's middle.
fn face(t_ms: u32) -> f32 {
    let t = t_ms as f32 / 1000.0;
    let left = if t < 8.0 {
        64.0 * t
    } else if t < 16.0 {
        64.0 * (16.0 - t)
    } else {
        0.0
    };
    (left + 768.0 * 0.53) / WIDTH
}

fn sample(at: u32, cx: f32) -> FaceSample {
    FaceSample {
        at: TimeMs::new(at),
        faces: vec![FaceBox {
            rect: NormRect {
                x: cx - 0.05,
                y: 0.3,
                w: 0.10,
                h: 0.25,
            },
            eyes_y: 0.38,
            mouth_y: 0.48,
            score: 0.9,
        }],
        luma: [60, 60, 60, 60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        still: 0.9,
        edges: 0.1,
    }
}

const _: () = assert!(LUMA_BINS == 16);

/// The share of the 600 frames whose crop centre is within the line of the
/// face, and the worst frame's distance, in shares of the crop's width.
fn held(path: &FramePath, truth: impl Fn(u32) -> f32) -> (f32, f32) {
    let (mut inside, mut worst) = (0u32, 0.0f32);
    for frame in 0..600u32 {
        let t = frame * 1000 / 30;
        let off = (path.cx_at(TimeMs::new(t)).unwrap() - truth(t)).abs() / CROP;
        if off <= LINE {
            inside += 1;
        }
        worst = worst.max(off);
    }
    (inside as f32 / 600.0, worst)
}

#[test]
fn a_walking_face_sampled_five_times_a_second_stays_inside_the_line() {
    // What the finished pass has of a source with few keyframes: a sample every 200 ms.
    let samples: Vec<FaceSample> = (0..100).map(|i| sample(i * 200, face(i * 200))).collect();
    let path = build_path(&samples, &[], &clip());
    let (share, worst) = held(&path, face);
    assert!(
        share >= 0.95,
        "{:.1}% of frames inside the line; the worst {:.1}% of the crop's width",
        share * 100.0,
        worst * 100.0
    );
    // And no frame is far outside it.
    assert!(worst < 0.20, "the worst frame is {:.1}% off", worst * 100.0);
    // The crop never goes against the face: out, back, then still.
    let cx = |t: u32| path.cx_at(TimeMs::new(t)).unwrap();
    for t in (0..7_800).step_by(100) {
        assert!(cx(t + 100) >= cx(t) - 1e-6, "back at {t}");
    }
    for t in (8_600..15_800).step_by(100) {
        assert!(cx(t + 100) <= cx(t) + 1e-6, "forward at {t}");
    }
    for t in (17_500..19_900).step_by(100) {
        assert!((cx(t + 100) - cx(t)).abs() < 1e-6, "moving at {t}");
    }
}

#[test]
fn a_standing_face_is_a_standing_crop_though_the_detector_jitters() {
    // The detector's reading of a still face moves by a pixel or two between frames.
    let jitter = |i: u32| 0.5 + ((i * 7 % 5) as f32 - 2.0) * 1.5 / WIDTH;
    let samples: Vec<FaceSample> = (0..20).map(|i| sample(i * 1000, jitter(i))).collect();
    let path = build_path(&samples, &[], &clip());
    assert_eq!(path.keys().len(), 1);
    let (share, worst) = held(&path, |_| 0.5);
    assert_eq!(share, 1.0);
    assert!(worst < 0.02, "{worst}");
}
