//! The mix (v6.7 P334, D-735 to D-742): the identity; the duck's depth and
//! timing and the EQ's response against CP 0's `mix.py` on the same synthetic
//! input (its functions run on this voice on 2026-12-15, numbers below); no
//! pumping across a 200 ms gap; the sum's loudness equal to the voice's on two
//! channels (±0.1 LU); peaks under the ceiling; deterministic; exact lengths.

use offcut_dsp::config::{LIMIT_CEILING_DBFS, SAMPLE_RATE};
use offcut_dsp::loudness::integrated;
use offcut_dsp::mix::{duck_gain, music_eq, speech_mask, stereo_integrated, track_body_lufs};
use offcut_dsp::{DspError, MixConfig, MusicBed, TrackTiming, mix_program};

const RATE: usize = 48_000;

fn tone(hz: f64, n: usize, a: f64) -> Vec<f32> {
    (0..n)
        .map(|i| ((std::f64::consts::TAU * hz * i as f64 / RATE as f64).sin() * a) as f32)
        .collect()
}

/// Uniform white noise in [-a, a] from a fixed seed (a 64-bit LCG).
fn noise(seed: u64, n: usize, a: f32) -> Vec<f32> {
    let mut x = seed;
    (0..n)
        .map(|_| {
            x = x
                .wrapping_mul(6_364_136_223_846_793_005)
                .wrapping_add(1_442_695_040_888_963_407);
            ((x >> 40) as f32 / (1u64 << 24) as f32 * 2.0 - 1.0) * a
        })
        .collect()
}

/// `x` where `at` (seconds) is inside one of `spans`, silence elsewhere.
fn gated(x: &[f32], spans: &[(f64, f64)]) -> Vec<f32> {
    x.iter()
        .enumerate()
        .map(|(i, &s)| {
            let at = i as f64 / RATE as f64;
            if spans.iter().any(|&(a, b)| at >= a && at < b) {
                s
            } else {
                0.0
            }
        })
        .collect()
}

/// The duck's test voice: a 300 Hz tone at 0.3, speaking 1.0 to 3.0 s and
/// 3.2 to 5.0 s (a 200 ms gap), 7 s long.
fn duck_voice() -> Vec<f32> {
    gated(&tone(300.0, 7 * RATE, 0.3), &[(1.0, 3.0), (3.2, 5.0)])
}

/// A speech-like voice: noise in bursts of 1.4 s with 0.4 s gaps, `len_s` long.
fn speechy(len_s: f64, seed: u64) -> Vec<f32> {
    let n = (len_s * RATE as f64) as usize;
    let mut spans = Vec::new();
    let mut t = 0.2;
    while t < len_s {
        spans.push((t, t + 1.4));
        t += 1.8;
    }
    gated(&noise(seed, n, 0.5), &spans)
}

fn db(g: f32) -> f64 {
    20.0 * f64::from(g).log10()
}

fn rms(x: &[f32]) -> f64 {
    (x.iter().map(|&s| f64::from(s) * f64::from(s)).sum::<f64>() / x.len() as f64).sqrt()
}

fn peak(x: &[f32]) -> f32 {
    x.iter().fold(0.0_f32, |m, s| m.max(s.abs()))
}

/// A stereo track of independent noise, `len_s` long, and its timing.
fn track(len_s: f64, a: f32) -> ([Vec<f32>; 2], f64) {
    let n = (len_s * RATE as f64) as usize;
    ([noise(11, n, a), noise(12, n, a)], len_s)
}

fn bed<'a>(t: &'a [Vec<f32>; 2], natural_end_s: f64, cfg: &MixConfig) -> MusicBed<'a> {
    let [l, r] = t;
    // Unmeasurable: NaN, which `mix_program` refuses (the test then fails).
    let body = track_body_lufs([l, r], Some(natural_end_s), cfg).unwrap_or(f32::NAN);
    MusicBed::Library {
        pcm: [l, r],
        timing: TrackTiming {
            bpm: 120.0,
            first_downbeat_s: 0.25,
            natural_end_s,
            body_lufs: body,
        },
    }
}

#[test]
fn no_music_and_no_sound_is_the_identity() {
    let v = speechy(9.0, 1);
    let out = mix_program(&v, None, &[], &MixConfig::default()).unwrap();
    assert_eq!(out.left, v);
    assert_eq!(out.right, v);
    assert_eq!(Some(out.loudness), integrated(&v));
}

#[test]
fn the_duck_matches_mix_py_in_depth_and_timing() {
    let cfg = MixConfig::default();
    let v = duck_voice();
    let g = duck_gain(&speech_mask(&v, &cfg), v.len(), &cfg);
    // `mix.py`'s duck_gain on this voice, in dB, at these seconds.
    let want = [
        (0.5, 0.0),
        (0.89, 0.0),
        (0.95, -5.6891),
        (1.0, -7.5611),
        (1.1, -8.7282),
        (1.3, -8.9903),
        (3.0, -9.0),
        (3.1, -9.0),
        (3.19, -9.0),
        (4.9, -9.0),
        (5.0, -8.7778),
        (5.2, -5.3240),
        (5.4, -3.2292),
        (5.8, -1.1879),
        (6.5, -0.2064),
        (6.99, -0.0606),
    ];
    for (at, w) in want {
        let i = (at * RATE as f64).round() as usize;
        let got = db(g[i]);
        assert!(
            (got - w).abs() < 0.01,
            "at {at} s: {got:.4} dB, mix.py {w} dB"
        );
    }
}

#[test]
fn no_pumping_across_a_200_ms_gap() {
    let cfg = MixConfig::default();
    let v = duck_voice();
    let g = duck_gain(&speech_mask(&v, &cfg), v.len(), &cfg);
    // From well into the first stretch to just before the second ends (its
    // release starts at its last frame, 4.99 s): the gap is 3.0 to 3.2 s.
    for (i, &s) in g.iter().enumerate().take(49 * RATE / 10).skip(2 * RATE) {
        assert!((db(s) + 9.0).abs() < 0.01, "sample {i}: {} dB", db(s));
    }
}

#[test]
fn the_eq_matches_mix_py_at_40_hz_1_khz_and_2_5_khz() {
    let cfg = MixConfig::default();
    // `mix.py`'s music_eq response (freqz of its two sections), in dB.
    for (hz, want) in [(40.0, -7.8283), (1_000.0, -0.5509), (2_500.0, -3.0)] {
        let x = tone(hz, 4 * RATE, 0.5);
        let y = music_eq(&x, &cfg);
        let got = 20.0 * (rms(&y[2 * RATE..]) / rms(&x[2 * RATE..])).log10();
        assert!(
            (got - want).abs() < 0.02,
            "{hz} Hz: {got:.4} dB, mix.py {want}"
        );
    }
}

#[test]
fn the_sum_is_as_loud_as_the_voice_on_two_channels() {
    let cfg = MixConfig::default();
    let t = track(70.0, 0.3).0;
    for (len, seed) in [(9.0, 2), (31.0, 3), (58.0, 4)] {
        let v = speechy(len, seed);
        let out = mix_program(&v, Some(bed(&t, 70.0, &cfg)), &[], &cfg).unwrap();
        let mixed = stereo_integrated(&out.left, &out.right).unwrap();
        let voice = integrated(&v).unwrap().get();
        assert!(
            (mixed - voice).abs() <= 0.1,
            "{len} s: mix {mixed} voice {voice}"
        );
        assert!((out.loudness.get() - mixed).abs() < 1e-4);
    }
}

#[test]
fn peaks_stay_under_the_ceiling() {
    let cfg = MixConfig::default();
    let c = 10_f32.powf(LIMIT_CEILING_DBFS / 20.0);
    // A voice already at the ceiling and a loud bed: the sum would pass it.
    let mut v = speechy(12.0, 5);
    let p = peak(&v);
    for s in v.iter_mut() {
        *s *= c / p;
    }
    let t = track(40.0, 0.9).0;
    let out = mix_program(&v, Some(bed(&t, 40.0, &cfg)), &[], &cfg).unwrap();
    assert!(peak(&out.left) <= c, "left {}", peak(&out.left));
    assert!(peak(&out.right) <= c, "right {}", peak(&out.right));
}

#[test]
fn the_same_inputs_give_the_same_samples() {
    let cfg = MixConfig::default();
    let v = speechy(20.0, 6);
    let t = track(70.0, 0.3).0;
    let a = mix_program(&v, Some(bed(&t, 70.0, &cfg)), &[], &cfg).unwrap();
    let b = mix_program(&v, Some(bed(&t, 70.0, &cfg)), &[], &cfg).unwrap();
    assert_eq!(a, b);
}

#[test]
fn every_length_is_the_voice_length() {
    let cfg = MixConfig::default();
    let t = track(20.0, 0.3).0;
    for n in [1, 479, 480, 19_200, 48_000 * 3 + 7, 48_000 * 25 + 1] {
        let v = gated(&noise(7, n, 0.4), &[(0.0, 1e9)]);
        let out = mix_program(&v, Some(bed(&t, 20.0, &cfg)), &[], &cfg).unwrap();
        assert_eq!(out.left.len(), n);
        assert_eq!(out.right.len(), n);
    }
}

#[test]
fn empty_and_non_finite_are_refused() {
    let cfg = MixConfig::default();
    assert_eq!(mix_program(&[], None, &[], &cfg), Err(DspError::Empty));
    let mut v = speechy(2.0, 8);
    v[100] = f32::NAN;
    assert_eq!(mix_program(&v, None, &[], &cfg), Err(DspError::NonFinite));
    let good = speechy(2.0, 8);
    let mut t = track(10.0, 0.3).0;
    t[1][5] = f32::INFINITY;
    let [l, r] = &t;
    let bed = MusicBed::Own {
        pcm: [l, r],
        body_lufs: -20.0,
    };
    assert_eq!(
        mix_program(&good, Some(bed), &[], &cfg),
        Err(DspError::NonFinite)
    );
    assert_eq!(SAMPLE_RATE.get() as usize, RATE);
}
