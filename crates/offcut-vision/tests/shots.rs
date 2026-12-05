//! (V6.5, P274) Shots from the samples (v6.5implementation D-634, §9): a
//! histogram change starts a shot at the later sample, a join always starts
//! one at the join. P280a: so does a face that is somewhere else faster than
//! a person can get there (two cameras on one room look alike to the
//! histogram). P281: and so does a picture that changed all at once, a
//! sample far less still than the samples on both sides of it (three
//! cameras on one studio, a dark stage seen wide and then close). Nothing
//! else does.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{FaceBox, FaceSample, LUMA_BINS, NormRect, TimeMs};
use offcut_vision::{
    JUMP_MIN, JUMP_SPEED, SHOT_DIFF, STILL_DROP, STILL_GAP_MS, Shot, changed_at_once, cut_between,
    face_jump, luma_diff, shots_of,
};

/// A histogram with all its weight in the bins `from..to`.
fn luma(from: usize, to: usize) -> [u8; LUMA_BINS] {
    let mut bins = [0_u8; LUMA_BINS];
    for bin in &mut bins[from..to] {
        *bin = (255 / (to - from)) as u8;
    }
    bins
}

const DARK: (usize, usize) = (0, 4);
const LIGHT: (usize, usize) = (10, 14);

fn sample(at: u32, bins: (usize, usize)) -> FaceSample {
    FaceSample {
        at: TimeMs::new(at),
        faces: Vec::new(),
        luma: luma(bins.0, bins.1),
        still: 1.0,
        edges: 0.1,
    }
}

fn shot(start: u32, end: u32) -> Shot {
    Shot {
        start: TimeMs::new(start),
        end: TimeMs::new(end),
    }
}

fn ms(values: &[u32]) -> Vec<TimeMs> {
    values.iter().map(|&v| TimeMs::new(v)).collect()
}

#[test]
fn the_distance_of_two_histograms_is_0_for_one_shape_and_1_for_nothing_in_common() {
    assert_eq!(luma_diff(&luma(0, 4), &luma(0, 4)), 0.0);
    assert!((luma_diff(&luma(0, 4), &luma(10, 14)) - 1.0).abs() < 1e-6);
    // The same shape counted darker or lighter is the same shape.
    let mut half = luma(0, 4);
    for bin in &mut half {
        *bin /= 3;
    }
    assert!(luma_diff(&luma(0, 4), &half) < 0.01);
    // Half in common: half apart.
    assert!((luma_diff(&luma(0, 4), &luma(2, 6)) - 0.5).abs() < 0.01);
    assert_eq!(luma_diff(&[0; LUMA_BINS], &[0; LUMA_BINS]), 0.0);
    assert_eq!(luma_diff(&[0; LUMA_BINS], &luma(0, 4)), 1.0);
}

#[test]
fn no_samples_are_no_shots_and_one_sample_is_one() {
    assert_eq!(shots_of(&[], &[]), Vec::new());
    assert_eq!(shots_of(&[], &ms(&[5_000])), Vec::new());
    assert_eq!(
        shots_of(&[sample(3_000, DARK)], &[]),
        vec![shot(3_000, 3_001)]
    );
}

#[test]
fn samples_that_look_alike_are_one_shot_from_the_first_to_just_after_the_last() {
    let samples: Vec<FaceSample> = (0..10).map(|i| sample(i * 1_000, DARK)).collect();
    assert_eq!(shots_of(&samples, &[]), vec![shot(0, 9_001)]);
    let only = shots_of(&samples, &[])[0];
    assert!(
        only.holds(TimeMs::new(0))
            && only.holds(TimeMs::new(9_000))
            && !only.holds(TimeMs::new(9_001))
    );
}

#[test]
fn a_changed_histogram_starts_a_shot_at_the_later_sample() {
    let samples = [
        sample(0, DARK),
        sample(1_000, DARK),
        sample(2_000, LIGHT),
        sample(3_000, LIGHT),
        sample(4_000, DARK),
    ];
    assert_eq!(
        shots_of(&samples, &[]),
        vec![shot(0, 2_000), shot(2_000, 4_000), shot(4_000, 4_001)]
    );
}

#[test]
fn a_change_at_the_limit_is_not_a_cut_and_one_just_over_it_is() {
    // 16 bins of 16: moving k bins' worth of weight apart gives a distance of k/16.
    let spread = |shifted: usize| {
        let mut bins = [16_u8; LUMA_BINS];
        for bin in &mut bins[..shifted] {
            *bin = 0;
        }
        bins[LUMA_BINS - 1] += (16 * shifted) as u8;
        bins
    };
    let with = |shifted: usize| FaceSample {
        luma: spread(shifted),
        ..sample(1_000, DARK)
    };
    let base = FaceSample {
        luma: spread(0),
        ..sample(0, DARK)
    };
    let under = luma_diff(&spread(0), &spread(5));
    let over = luma_diff(&spread(0), &spread(6));
    assert!(under < SHOT_DIFF && over > SHOT_DIFF, "{under} {over}");
    assert_eq!(shots_of(&[base.clone(), with(5)], &[]).len(), 1);
    assert_eq!(shots_of(&[base, with(6)], &[]).len(), 2);
}

#[test]
fn a_join_starts_a_shot_at_the_join_though_the_pictures_look_alike() {
    let samples: Vec<FaceSample> = (0..6).map(|i| sample(i * 1_000, DARK)).collect();
    assert_eq!(
        shots_of(&samples, &ms(&[2_500])),
        vec![shot(0, 2_500), shot(2_500, 5_001)]
    );
    // A join at a sample's own time starts the shot at that sample.
    assert_eq!(
        shots_of(&samples, &ms(&[3_000])),
        vec![shot(0, 3_000), shot(3_000, 5_001)]
    );
}

#[test]
fn a_join_and_a_change_between_the_same_two_samples_are_one_cut_at_the_join() {
    let samples = [
        sample(0, DARK),
        sample(1_000, DARK),
        sample(2_000, LIGHT),
        sample(3_000, LIGHT),
    ];
    assert_eq!(
        shots_of(&samples, &ms(&[1_400])),
        vec![shot(0, 1_400), shot(1_400, 3_001)]
    );
}

#[test]
fn joins_are_read_in_any_order_and_one_outside_the_samples_is_ignored() {
    let samples: Vec<FaceSample> = (0..9).map(|i| sample(1_000 + i * 1_000, DARK)).collect();
    let shots = shots_of(&samples, &ms(&[6_500, 500, 3_500, 20_000, 1_000]));
    assert_eq!(
        shots,
        vec![shot(1_000, 3_500), shot(3_500, 6_500), shot(6_500, 9_001)]
    );
    // Two joins between the same two samples: two shots, the first with no sample in it.
    let two = shots_of(&samples, &ms(&[3_200, 3_700]));
    assert_eq!(
        two,
        vec![shot(1_000, 3_200), shot(3_200, 3_700), shot(3_700, 9_001)]
    );
}

/// A face 12% of the width wide, centred on `cx`.
fn face(cx: f32, score: f32) -> FaceBox {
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

/// A sample of one room (the same histogram every time) with these faces.
fn seen(at: u32, faces: &[FaceBox]) -> FaceSample {
    FaceSample {
        faces: faces.to_vec(),
        ..sample(at, DARK)
    }
}

#[test]
fn a_face_across_the_frame_within_a_fifth_of_a_second_is_a_cut_though_the_pictures_look_alike() {
    // Two cameras on one room: the speaker at 30% of the width, then the other at 70%.
    let samples = [
        seen(0, &[face(0.3, 0.9)]),
        seen(200, &[face(0.3, 0.9)]),
        seen(400, &[face(0.7, 0.9)]),
        seen(600, &[face(0.7, 0.9)]),
    ];
    assert!(face_jump(&samples[1], &samples[2]));
    assert!(!face_jump(&samples[0], &samples[1]));
    assert_eq!(shots_of(&samples, &[]), vec![shot(0, 400), shot(400, 601)]);
    // And back again is a cut too.
    assert!(face_jump(&samples[2], &seen(600, &[face(0.3, 0.9)])));
}

#[test]
fn a_person_who_moves_is_not_a_cut() {
    // A speaker walking a stage, wide: 15% of the width a second, sampled five times a second.
    let walking: Vec<FaceSample> = (0..=25)
        .map(|i| seen(i * 200, &[face(0.2 + 0.03 * i as f32, 0.9)]))
        .collect();
    assert_eq!(shots_of(&walking, &[]).len(), 1);
    // A medium shot, a keyframe a second: 47% of the width in a second is fast, and a person.
    assert!(!face_jump(
        &seen(0, &[face(0.2, 0.9)]),
        &seen(1_000, &[face(0.67, 0.9)])
    ));
    // A lean of a tenth of the width between two frames is under the least a jump is.
    assert!(!face_jump(
        &seen(0, &[face(0.4, 0.9)]),
        &seen(33, &[face(0.5, 0.9)])
    ));
    // Five seconds apart (a keyframe sample each): the pass reads between them; nothing is said here.
    assert!(!face_jump(
        &seen(0, &[face(0.3, 0.9)]),
        &seen(5_000, &[face(0.7, 0.9)])
    ));
}

#[test]
fn a_jump_is_more_than_the_least_distance_and_faster_than_the_limit() {
    let from = seen(1_000, &[face(0.3, 0.9)]);
    // Far enough, and one frame apart.
    assert!(face_jump(
        &from,
        &seen(1_033, &[face(0.3 + JUMP_MIN + 0.01, 0.9)])
    ));
    assert!(!face_jump(
        &from,
        &seen(1_033, &[face(0.3 + JUMP_MIN - 0.01, 0.9)])
    ));
    // 40% of the width: a cut while faster than the limit, a move at it and under it.
    let limit_ms = (0.4 / JUMP_SPEED * 1000.0) as u32;
    assert!(face_jump(
        &from,
        &seen(1_000 + limit_ms - 50, &[face(0.7, 0.9)])
    ));
    assert!(!face_jump(
        &from,
        &seen(1_000 + limit_ms + 50, &[face(0.7, 0.9)])
    ));
    // The same instant, or the samples the wrong way round, say nothing.
    assert!(!face_jump(&from, &seen(1_000, &[face(0.7, 0.9)])));
    assert!(!face_jump(&from, &seen(900, &[face(0.7, 0.9)])));
}

#[test]
fn two_people_of_whom_one_and_then_the_other_is_sure_are_not_a_cut() {
    // One picture of two people: the detector is sure of the left one, then of the right one.
    let left = seen(0, &[face(0.3, 0.9), face(0.7, 0.4)]);
    let right = seen(200, &[face(0.3, 0.4), face(0.7, 0.9)]);
    assert!(!face_jump(&left, &right));
    // Sure of the left one only, and then the right one alone is found: the left one may be gone,
    // but the right one was there before: still no cut.
    assert!(!face_jump(&left, &seen(200, &[face(0.7, 0.9)])));
    // The other way: the face that was followed is still found where it was.
    assert!(!face_jump(&seen(0, &[face(0.3, 0.9)]), &right));
    assert_eq!(shots_of(&[left, right], &[]).len(), 1);
}

#[test]
fn a_sample_without_exactly_one_sure_face_is_never_a_jump() {
    let one = seen(0, &[face(0.3, 0.9)]);
    // No face, an unsure face, two sure faces: nothing is followed, so nothing jumped.
    assert!(!face_jump(&one, &seen(200, &[])));
    assert!(!face_jump(&seen(0, &[]), &seen(200, &[face(0.7, 0.9)])));
    assert!(!face_jump(&one, &seen(200, &[face(0.7, 0.5)])));
    assert!(!face_jump(
        &one,
        &seen(200, &[face(0.7, 0.9), face(0.9, 0.9)])
    ));
}

#[test]
fn a_jump_and_a_join_between_the_same_two_samples_are_one_cut_at_the_join() {
    let samples = [seen(0, &[face(0.3, 0.9)]), seen(200, &[face(0.7, 0.9)])];
    assert_eq!(
        shots_of(&samples, &ms(&[120])),
        vec![shot(0, 120), shot(120, 201)]
    );
}

/// A sample of one room (the same histogram every time) that left `still`
/// of the picture unchanged since the sample before it.
fn still(at: u32, still: f32) -> FaceSample {
    FaceSample {
        still,
        ..sample(at, DARK)
    }
}

/// P281 (TE-39): three cameras on one studio. The histograms are alike and
/// no face jumps; the picture is new all at once.
#[test]
fn a_picture_that_changed_all_at_once_is_a_cut_though_the_pictures_look_alike() {
    // Five samples a second of a speaker (0.8 of the picture unchanged each time); at 2 s
    // the other camera: 0.03 unchanged in that one sample, then 0.8 again.
    let samples: Vec<FaceSample> = (0..20)
        .map(|i| still(i * 200, if i == 10 { 0.03 } else { 0.8 }))
        .collect();
    assert_eq!(
        shots_of(&samples, &[]),
        vec![shot(0, 2_000), shot(2_000, 3_801)]
    );
    assert!(changed_at_once(
        &samples[9],
        &samples[10],
        Some(&samples[11])
    ));
    assert!(cut_between(&samples[9], &samples[10], Some(&samples[11])));
    // A dark stage seen wide and then close: half the picture is black both times.
    let stage: Vec<FaceSample> = (0..20)
        .map(|i| still(i * 200, if i == 10 { 0.45 } else { 0.95 }))
        .collect();
    assert_eq!(shots_of(&stage, &[]).len(), 2);
}

#[test]
fn movement_is_not_a_cut_a_picture_that_stays_changed_is_not_one_sample() {
    // A gesture: the stillness falls, a little, and comes back.
    let gesture: Vec<FaceSample> = (0..20)
        .map(|i| {
            still(
                i * 200,
                if i == 10 {
                    0.8 - STILL_DROP + 0.01
                } else {
                    0.8
                },
            )
        })
        .collect();
    assert_eq!(shots_of(&gesture, &[]).len(), 1);
    // Just at the line it is a cut.
    let at_the_line: Vec<FaceSample> = (0..20)
        .map(|i| still(i * 200, if i == 10 { 0.8 - STILL_DROP } else { 0.8 }))
        .collect();
    assert_eq!(shots_of(&at_the_line, &[]).len(), 2);
    // Footage that moves and goes on moving: several samples in a row are low, none alone.
    let moving: Vec<FaceSample> = (0..20)
        .map(|i| still(i * 200, if (8..14).contains(&i) { 0.1 } else { 0.8 }))
        .collect();
    assert_eq!(shots_of(&moving, &[]).len(), 1);
    // The clip's first sample knows no picture before it (0.0), and its last has none after
    // it: neither is a cut.
    let ends: Vec<FaceSample> = (0..10)
        .map(|i| still(i * 200, if i == 0 || i == 9 { 0.0 } else { 0.8 }))
        .collect();
    assert_eq!(shots_of(&ends, &[]).len(), 1);
    assert!(!changed_at_once(&ends[8], &ends[9], None));
}

#[test]
fn samples_seconds_apart_say_nothing_by_their_stillness() {
    // The keyframe pass alone, a keyframe every 5 s: a speaker's picture has changed in 5 s,
    // more one time than another, and it is one shot.
    let sparse: Vec<FaceSample> = [0.0, 0.7, 0.2, 0.7, 0.65]
        .iter()
        .enumerate()
        .map(|(i, share)| still(i as u32 * 5_000, *share))
        .collect();
    assert_eq!(shots_of(&sparse, &[]).len(), 1);
    // A second apart is near enough to say; a hair over is not.
    let spaced = |gap: u32| {
        vec![
            still(0, 0.0),
            still(gap, 0.8),
            still(2 * gap, 0.05),
            still(3 * gap, 0.8),
        ]
    };
    assert_eq!(shots_of(&spaced(STILL_GAP_MS), &[]).len(), 2);
    assert_eq!(shots_of(&spaced(STILL_GAP_MS + 1), &[]).len(), 1);
    // A finely read stretch beside a sparse one: the first sample after the gap is no cut.
    let mut mixed: Vec<FaceSample> = (0..10).map(|i| still(i * 200, 0.8)).collect();
    mixed.push(still(6_000, 0.3));
    mixed.push(still(6_200, 0.8));
    assert_eq!(shots_of(&mixed, &[]).len(), 1);
}
