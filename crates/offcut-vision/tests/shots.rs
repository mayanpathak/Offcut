//! (V6.5, P274) Shots from the samples (v6.5implementation D-634, §9): a
//! histogram change starts a shot at the later sample, a join always starts
//! one at the join, and nothing else does.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{FaceSample, LUMA_BINS, TimeMs};
use offcut_vision::{SHOT_DIFF, Shot, luma_diff, shots_of};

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
