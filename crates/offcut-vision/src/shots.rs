//! Shots, from the samples alone (D-634): a new shot starts where the luma
//! histograms of two neighbouring samples differ by more than `SHOT_DIFF`,
//! and always at a join of two parts. There is no whole-source pass.

use offcut_types::{FaceSample, LUMA_BINS, TimeMs};

/// Two neighbouring samples that differ by more than this are two shots.
/// An assumption, from the derived fixtures; TE-39 fixes it.
pub const SHOT_DIFF: f32 = 0.35;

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

/// The shots of `samples`, which are in order of time. The first shot
/// starts at the first sample and the last ends just after the last one. A
/// join between two samples starts a shot at the join; a histogram change
/// starts one at the later sample.
pub fn shots_of(samples: &[FaceSample], joins: &[TimeMs]) -> Vec<Shot> {
    let (Some(first), Some(last)) = (samples.first(), samples.last()) else {
        return Vec::new();
    };
    let mut joins: Vec<TimeMs> = joins.to_vec();
    joins.sort_unstable();
    let mut starts = vec![first.at];
    for pair in samples.windows(2) {
        let [before, after] = pair else { continue };
        let between: Vec<TimeMs> = joins
            .iter()
            .copied()
            .filter(|&join| before.at < join && join <= after.at)
            .collect();
        if between.is_empty() {
            if luma_diff(&before.luma, &after.luma) > SHOT_DIFF {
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
