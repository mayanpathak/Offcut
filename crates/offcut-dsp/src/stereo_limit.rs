//! The stereo-linked look-ahead limiter of the mix (v6.7 D-741). One gain for
//! both channels, so the image does not move when a peak is held down. It is
//! the mono limiter itself, unchanged (`limiter.rs` is frozen): `limit` runs on
//! the link signal, the louder of the two channels at each sample, and the gain
//! it applied there is applied to both. Like `limit`, it adds no delay and
//! keeps the length.

use offcut_types::Dbfs;

use crate::config::SAMPLE_RATE;
use crate::limiter::limit;

/// Limits `left` and `right` in place to `ceiling` with one linked gain. The
/// two are read over their common length (the mix always passes equal ones).
pub fn limit_stereo(left: &mut [f32], right: &mut [f32], ceiling: Dbfs) {
    let c32 = 10_f32.powf(ceiling.get() / 20.0);
    let link: Vec<f32> = left
        .iter()
        .zip(right.iter())
        .map(|(l, r)| l.abs().max(r.abs()))
        .collect();
    let mut limited = link.clone();
    limit(&mut limited, ceiling, SAMPLE_RATE);
    for (((l, r), x), y) in left
        .iter_mut()
        .zip(right.iter_mut())
        .zip(link.iter())
        .zip(limited.iter())
    {
        // Both channels are 0 where the link is: nothing to scale.
        if *x > 0.0 && y < x {
            let g = f64::from(*y) / f64::from(*x);
            *l = ((f64::from(*l) * g) as f32).clamp(-c32, c32);
            *r = ((f64::from(*r) * g) as f32).clamp(-c32, c32);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::dbfs;

    fn tone(hz: f32, n: usize, a: f32) -> Vec<f32> {
        (0..n)
            .map(|i| (std::f32::consts::TAU * hz * i as f32 / 48_000.0).sin() * a)
            .collect()
    }

    fn peak(x: &[f32]) -> f32 {
        x.iter().fold(0.0_f32, |m, s| m.max(s.abs()))
    }

    #[test]
    fn under_the_ceiling_nothing_changes() {
        let mut l = tone(440.0, 4_800, 0.5);
        let mut r = tone(660.0, 4_800, 0.4);
        let (l0, r0) = (l.clone(), r.clone());
        limit_stereo(&mut l, &mut r, dbfs(-1.5));
        assert_eq!(l, l0);
        assert_eq!(r, r0);
    }

    #[test]
    fn a_peak_in_one_channel_lowers_both_by_the_same_gain() {
        let mut l = tone(440.0, 48_000, 1.2);
        let mut r = tone(440.0, 48_000, 0.3);
        limit_stereo(&mut l, &mut r, dbfs(-1.5));
        let c = 10_f32.powf(-1.5 / 20.0);
        assert!(peak(&l) <= c + 1e-6, "left {}", peak(&l));
        assert!(peak(&r) <= c + 1e-6);
        // Linked: the ratio of the channels is kept (a centred image stays centred).
        for (a, b) in l.iter().zip(r.iter()).skip(1_000).step_by(997) {
            if b.abs() > 1e-3 {
                assert!((a / b - 4.0).abs() < 1e-3, "{a} {b}");
            }
        }
    }
}
