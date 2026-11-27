//! How loud the cleaned voice is, every 10 ms (TS §40.6): the input of the
//! time map V6.3 makes. It measures; it decides nothing. Nothing calls it in
//! V4 (v4implementation D-163).

use offcut_types::SilenceProfile;

/// 10 ms at 48 kHz.
pub const WINDOW_SAMPLES: usize = 480;
/// V6.4 (D-571): 10 ms at 16 kHz, the rate of a long source's `pcm16.f32`.
pub const WINDOW_SAMPLES_16K: usize = 160;
/// What a window of zeros, or one quieter than this, reads.
pub const FLOOR_DB: f32 = -100.0;

/// The RMS level of each 10 ms window of `out48`, in dB of full scale, at
/// least `FLOOR_DB`. A last window shorter than 10 ms is measured over the
/// samples it has.
pub fn silence_profile(out48: &[f32]) -> SilenceProfile {
    windowed(out48, WINDOW_SAMPLES)
}

/// V6.4 (D-571): `silence_profile` of 16 kHz samples (a long source's
/// `pcm16.f32`), the same measure over 160-sample windows. A read split at a
/// whole number of windows gives, end to end, the profile of the whole.
pub fn silence_profile_16k(pcm16: &[f32]) -> SilenceProfile {
    windowed(pcm16, WINDOW_SAMPLES_16K)
}

fn windowed(samples: &[f32], window_samples: usize) -> SilenceProfile {
    let rms_db_10ms = samples
        .chunks(window_samples)
        .map(|window| {
            let energy: f64 = window.iter().map(|&s| f64::from(s) * f64::from(s)).sum();
            let mean = energy / window.len() as f64;
            let db = if mean > 0.0 {
                (10.0 * mean.log10()) as f32
            } else {
                FLOOR_DB
            };
            db.max(FLOOR_DB)
        })
        .collect();
    SilenceProfile { rms_db_10ms }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_window_is_10_ms_and_silence_reads_the_floor() {
        assert!(silence_profile(&[]).rms_db_10ms.is_empty());
        // 25 ms: two whole windows and a short one.
        let profile = silence_profile(&[0.0; 1_200]);
        assert_eq!(profile.rms_db_10ms, [FLOOR_DB; 3]);
        // A constant 0.5 is -6.02 dB in every window, the short one too.
        let half = silence_profile(&[0.5; 1_000]);
        assert_eq!(half.rms_db_10ms.len(), 3);
        for db in half.rms_db_10ms {
            assert!((db - -6.0206).abs() < 1e-3, "{db}");
        }
        // Quieter than the floor reads the floor.
        assert_eq!(silence_profile(&[1e-7; 480]).rms_db_10ms, [FLOOR_DB]);
    }

    #[test]
    fn at_16_khz_a_window_is_160_samples_and_whole_window_reads_join_up() {
        // 25 ms at 16 kHz: two whole windows and a short one.
        assert_eq!(silence_profile_16k(&[0.0; 400]).rms_db_10ms, [FLOOR_DB; 3]);
        // The same samples at 48 kHz' rate read the same level per window.
        let half = silence_profile_16k(&[0.5; 160]);
        assert_eq!(half.rms_db_10ms, silence_profile(&[0.5; 480]).rms_db_10ms);
        // A ramp read whole, and read in two pieces split at a window edge.
        let ramp: Vec<f32> = (0..1_000u16).map(|i| f32::from(i) / 1_000.0).collect();
        let whole = silence_profile_16k(&ramp).rms_db_10ms;
        let (first, rest) = ramp.split_at(WINDOW_SAMPLES_16K * 4);
        let mut joined = silence_profile_16k(first).rms_db_10ms;
        joined.extend(silence_profile_16k(rest).rms_db_10ms);
        assert_eq!(whole.len(), 7);
        assert_eq!(whole, joined);
    }
}
