//! Shots, from the samples alone (D-634): a new shot starts where the luma
//! histograms of two neighbouring samples differ by more than `SHOT_DIFF`,
//! and always at a join of two parts. There is no whole-source pass.
//!
//! P280a (CP 1's questions 7 and 8): two cameras on one room give
//! histograms that look alike, so a shot also starts where the one face
//! being followed is somewhere else faster than a person can get there
//! (`face_jump`).
//!
//! P281 (TE-39): and where the picture changed all at once (`changed_at_once`):
//! a sample far less still than the samples on both sides of it. Three
//! cameras on one studio, or a dark stage seen wide and then close, are
//! alike to the histogram, and the face is not always there to jump.

use offcut_types::{FaceSample, LUMA_BINS, TimeMs};

use crate::tracking::the_face;

/// Two neighbouring samples that differ by more than this are two shots.
/// An assumption, from the derived fixtures; TE-39 fixes it.
pub const SHOT_DIFF: f32 = 0.35;

/// A face that is more than this share of the frame's width from where it
/// was may have jumped; anything nearer is a person moving, or the
/// detector's own unrest (P280a).
pub const JUMP_MIN: f32 = 0.12;
/// Frame widths a second: a face that crosses more than `JUMP_MIN` faster
/// than this did not move, the camera changed (P280a). A speaker walking a
/// stage crosses about 0.15 of the width a second in a wide shot and under
/// 0.5 in a medium one; a cut between two cameras, sampled five times a
/// second, reads 1.0 and more.
pub const JUMP_SPEED: f32 = 0.75;

/// A sample this much less still than the sample before it and the sample
/// after it is a picture that changed all at once (P281). At a cut the
/// share of the picture left unchanged falls to 0.01 to 0.05 (0.3 to 0.5
/// on a dark stage) beside neighbours at 0.6 to 0.97; inside a shot of
/// the real videos no sample fell 0.2 below both its neighbours.
pub const STILL_DROP: f32 = 0.30;
/// Samples further apart than this say nothing by their stillness: a
/// speaker's picture five seconds on has changed, and is the same shot.
pub const STILL_GAP_MS: u32 = 1_000;

/// One shot of a clip, on its recording time: from `start`, up to but not
/// including `end`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Shot {
    pub start: TimeMs,
    pub end: TimeMs,
}

impl Shot {
    pub fn holds(&self, at: TimeMs) -> bool {
        self.start <= at && at < self.end
    }
}

/// How far two histograms are apart: 0.0 for the same shape, 1.0 for no
/// bin in common. Each is read as shares of its own sum, so a darker or
/// lighter count of the same picture is the same shape.
pub fn luma_diff(a: &[u8; LUMA_BINS], b: &[u8; LUMA_BINS]) -> f32 {
    let sum = |h: &[u8; LUMA_BINS]| h.iter().map(|&v| f32::from(v)).sum::<f32>();
    let (sa, sb) = (sum(a), sum(b));
    if sa == 0.0 || sb == 0.0 {
        return if sa == sb { 0.0 } else { 1.0 };
    }
    let apart: f32 = a
        .iter()
        .zip(b)
        .map(|(&x, &y)| (f32::from(x) / sa - f32::from(y) / sb).abs())
        .sum();
    apart / 2.0
}

/// Whether the one sure face of `before` is, in `after`, somewhere a person
/// could not have got to in the time between them: more than `JUMP_MIN`
/// away, faster than `JUMP_SPEED`. Each sample must hold exactly one sure
/// face, and neither may hold any face, sure or not, where the other's
/// was: two people of whom the detector is sure of one and then of the
/// other are no cut, since the face that was followed is still there.
pub fn face_jump(before: &FaceSample, after: &FaceSample) -> bool {
    let (Some(was), Some(is)) = (the_face(before), the_face(after)) else {
        return false;
    };
    let (from, to) = (was.rect.centre_x(), is.rect.centre_x());
    let moved = (to - from).abs();
    let dt_s = after.at.get().saturating_sub(before.at.get()) as f32 / 1000.0;
    if !moved.is_finite() || moved <= JUMP_MIN || dt_s <= 0.0 || moved <= JUMP_SPEED * dt_s {
        return false;
    }
    let holds = |sample: &FaceSample, x: f32| {
        sample
            .faces
            .iter()
            .any(|face| (face.rect.centre_x() - x).abs() <= JUMP_MIN / 2.0)
    };
    !holds(after, from) && !holds(before, to)
}

/// Whether the picture changed all at once at `at`: it is `STILL_DROP` less
/// still than `before`, the sample before it, and than `after`, the sample
/// after it, each no more than `STILL_GAP_MS` away. Movement lowers the
/// stillness of several samples in a row; a cut lowers one. Without a
/// sample after it, nothing is said.
pub fn changed_at_once(before: &FaceSample, at: &FaceSample, after: Option<&FaceSample>) -> bool {
    let Some(after) = after else {
        return false;
    };
    let near = |a: &FaceSample, b: &FaceSample| {
        b.at > a.at && b.at.get().saturating_sub(a.at.get()) <= STILL_GAP_MS
    };
    near(before, at)
        && near(at, after)
        && at.still + STILL_DROP <= before.still
        && at.still + STILL_DROP <= after.still
}

/// Whether a shot starts at `at`, the sample after `before` (`after` is the
/// one after `at`, when there is one): the histogram changed, the face
/// jumped, or the picture changed all at once.
pub fn cut_between(before: &FaceSample, at: &FaceSample, after: Option<&FaceSample>) -> bool {
    luma_diff(&before.luma, &at.luma) > SHOT_DIFF
        || face_jump(before, at)
        || changed_at_once(before, at, after)
}

/// The shots of `samples`, which are in order of time. The first shot
/// starts at the first sample and the last ends just after the last one. A
/// join between two samples starts a shot at the join; a cut
/// (`cut_between`) starts one at the later sample.
pub fn shots_of(samples: &[FaceSample], joins: &[TimeMs]) -> Vec<Shot> {
    let (Some(first), Some(last)) = (samples.first(), samples.last()) else {
        return Vec::new();
    };
    let mut joins: Vec<TimeMs> = joins.to_vec();
    joins.sort_unstable();
    let mut starts = vec![first.at];
    for (i, pair) in samples.windows(2).enumerate() {
        let [before, after] = pair else { continue };
        let between: Vec<TimeMs> = joins
            .iter()
            .copied()
            .filter(|&join| before.at < join && join <= after.at)
            .collect();
        if between.is_empty() {
            if cut_between(before, after, samples.get(i + 2)) {
                starts.push(after.at);
            }
        } else {
            starts.extend(between);
        }
    }
    starts.dedup();
    let end = TimeMs::new(last.at.get().saturating_add(1));
    let ends = starts.iter().skip(1).copied().chain([end]);
    starts
        .iter()
        .zip(ends)
        .map(|(&start, end)| Shot { start, end })
        .collect()
}
