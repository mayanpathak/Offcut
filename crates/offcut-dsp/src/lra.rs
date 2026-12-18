//! V6.7 (P346, D-746): the voice's loudness range, one of the speech signals
//! the rules and the model read. EBU R 128's LRA, measured by `ebur128` on the
//! mono 48 kHz programme the pipeline holds when it asks for the plan
//! (`$KIT/sound-path.md`: `out48`, in the audio worker's `measureProsody`).

use ebur128::{Channel, EbuR128, Mode};

use crate::config::{BLOCK_SAMPLES, SAMPLE_RATE};

/// LRA reads 3 s windows: shorter audio has no range.
pub const LRA_MIN_S: u32 = 3;

/// The loudness range of a mono 48 kHz programme in LU, weighted as
/// `loudness::integrated` weighs it (`DualMono`). `None` under `LRA_MIN_S`
/// seconds of audio, or when the meter fails or reads a non-finite value.
pub fn loudness_range(pcm48: &[f32]) -> Option<f32> {
    let rate = SAMPLE_RATE.get();
    let min_len = usize::try_from(rate.checked_mul(LRA_MIN_S)?).ok()?;
    if pcm48.len() < min_len {
        return None;
    }
    let mut meter = EbuR128::new(1, rate, Mode::LRA).ok()?;
    meter.set_channel(0, Channel::DualMono).ok()?;
    for chunk in pcm48.chunks(BLOCK_SAMPLES) {
        meter.add_frames_f32(chunk).ok()?;
    }
    let lra = meter.loudness_range().ok()? as f32;
    lra.is_finite().then_some(lra)
}

#[cfg(test)]
mod tests {
    use super::*;

    const RATE: usize = 48_000;

    fn tone(seconds: f32, amp: f32) -> Vec<f32> {
        let n = (seconds * RATE as f32) as usize;
        (0..n)
            .map(|i| amp * (2.0 * std::f32::consts::PI * 440.0 * i as f32 / RATE as f32).sin())
            .collect()
    }

    #[test]
    fn under_three_seconds_has_no_range() {
        assert_eq!(loudness_range(&tone(2.9, 0.3)), None);
        assert_eq!(loudness_range(&[]), None);
    }

    #[test]
    fn a_steady_tone_has_almost_no_range() {
        let lra = loudness_range(&tone(10.0, 0.3)).unwrap();
        assert!(lra < 0.5, "{lra}");
    }

    #[test]
    fn a_loud_half_and_a_quiet_half_read_about_their_difference() {
        // 10 s at one level, 10 s 12 dB quieter: the range reads close to 12 LU.
        let mut pcm = tone(10.0, 0.4);
        pcm.extend(tone(10.0, 0.4 * 10_f32.powf(-12.0 / 20.0)));
        let lra = loudness_range(&pcm).unwrap();
        assert!((9.0..=13.0).contains(&lra), "{lra}");
    }
}
