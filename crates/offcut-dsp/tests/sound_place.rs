//! Placing the sounds (v6.7 P336, D-740): by peak and by onset to the sample;
//! the level by body loudness within ±0.2 dB; a sound at the program's edges
//! trimmed with a 5 ms fade or moved, never dropped, and counted; the sum in
//! `mix_program`, as loud as the voice.

use offcut_dsp::config::LIMIT_CEILING_DBFS;
use offcut_dsp::loudness::integrated;
use offcut_dsp::mix::stereo_integrated;
use offcut_dsp::{MixConfig, PlacedSound, mix_program, place_sounds, sound_body_lufs};
use offcut_types::Align;

const RATE: f64 = 48_000.0;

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

/// A whoosh-like sound: noise swelling to a single loudest sample at `peak`
/// (a sample index), then dying away; 0.3 s long.
fn swell(peak: usize, seed: u64) -> Vec<f32> {
    let n = 14_400;
    let mut x: Vec<f32> = noise(seed, n, 0.3)
        .iter()
        .enumerate()
        .map(|(i, &s)| {
            let d = (i as f64 - peak as f64).abs() / 2_400.0;
            (f64::from(s) * (-d).exp()) as f32
        })
        .collect();
    if let Some(p) = x.get_mut(peak) {
        *p = 0.9;
    }
    x
}

/// A smooth swell of 1.2 s: noise under a slow rise and fall, with no lone
/// spike. Long enough that where its 20 ms frames fall moves its body by less
/// than 0.1 dB (on a 0.3 s sound, one partial frame more or less moves CP 0's
/// measure by up to 0.28 dB, `10 log10(15/16)`).
fn smooth(seed: u64) -> Vec<f32> {
    let n = 57_600;
    noise(seed, n, 0.3)
        .iter()
        .enumerate()
        .map(|(i, &s)| {
            let t = i as f64 / n as f64;
            (f64::from(s) * (std::f64::consts::PI * t).sin()) as f32
        })
        .collect()
}

fn argmax(x: &[f32]) -> usize {
    x.iter()
        .enumerate()
        .fold((0, 0.0_f32), |(bi, bv), (i, &v)| {
            if v.abs() > bv { (i, v.abs()) } else { (bi, bv) }
        })
        .0
}

fn sound<'a>(
    x: &'a [f32],
    at_s: f64,
    align: Align,
    rel_db: f32,
    peak_offset_s: f64,
) -> PlacedSound<'a> {
    PlacedSound {
        pcm: [x, x],
        at_s,
        align,
        rel_db,
        body_lufs: sound_body_lufs([x, x]).unwrap_or(f32::NAN),
        peak_offset_s,
    }
}

#[test]
fn by_peak_and_by_onset_to_the_sample() {
    let n = (5.0 * RATE) as usize;
    let w = swell(1_200, 1);
    let bus = place_sounds(
        &[sound(&w, 2.0, Align::Peak, -9.0, 1_200.0 / RATE)],
        -14.0,
        n,
    )
    .unwrap();
    assert_eq!(argmax(&bus.planes[0]), 96_000);
    assert_eq!(argmax(&bus.planes[1]), 96_000);
    assert_eq!(bus.trimmed, 0);

    let click = noise(2, 2_400, 0.5);
    let bus = place_sounds(&[sound(&click, 1.5, Align::Onset, -10.0, 0.4)], -14.0, n).unwrap();
    let first = bus.planes[0].iter().position(|&v| v != 0.0).unwrap();
    assert_eq!(first, 72_000);
}

#[test]
fn the_level_is_set_by_body_loudness() {
    let n = (4.0 * RATE) as usize;
    for (seed, rel) in [(3, -6.0_f32), (4, -9.0), (5, -12.0)] {
        let w = smooth(seed);
        // Anywhere on the program: within 0.2 dB.
        let bus = place_sounds(&[sound(&w, 1.013, Align::Peak, rel, 0.6)], -14.0, n).unwrap();
        let [l, r] = &bus.planes;
        let got = sound_body_lufs([l, r]).unwrap();
        assert!((got - (-14.0 + rel)).abs() <= 0.2, "rel {rel}: body {got}");
        // On the measure's own 20 ms frames: the gain itself, exactly.
        let w = swell(3_000, seed);
        let bus = place_sounds(&[sound(&w, 0.96, Align::Onset, rel, 0.0)], -14.0, n).unwrap();
        let [l, r] = &bus.planes;
        let got = sound_body_lufs([l, r]).unwrap();
        assert!(
            (got - (-14.0 + rel)).abs() <= 0.01,
            "rel {rel}, aligned: body {got}"
        );
    }
}

#[test]
fn at_the_edges_a_sound_is_trimmed_with_a_fade_and_counted() {
    let n = (3.0 * RATE) as usize;
    let w = swell(4_800, 6);
    let sounds = [
        // Its peak at 10 ms, 100 ms into it: the head is cut.
        sound(&w, 0.01, Align::Peak, -9.0, 0.1),
        // Its onset 50 ms before the end: the tail is cut.
        sound(&w, 2.95, Align::Onset, -9.0, 0.1),
    ];
    let bus = place_sounds(&sounds, -14.0, n).unwrap();
    assert_eq!(bus.trimmed, 2);
    for p in &bus.planes {
        assert_eq!(p.len(), n);
        // The head's fade starts at 0; the peak still lands on 10 ms.
        assert_eq!(p[0], 0.0);
        assert_eq!(argmax(&p[..9_600]), 480);
        // The tail's fade ends at 0 on the last sample.
        assert_eq!(p[n - 1], 0.0);
    }
    // Past the end: moved so it ends on the last sample, whole, not dropped.
    let bus = place_sounds(&[sound(&w, 7.0, Align::Peak, -9.0, 0.1)], -14.0, n).unwrap();
    assert_eq!(bus.trimmed, 1);
    let moved_start = n - w.len();
    for p in &bus.planes {
        assert!(p[..moved_start].iter().all(|&v| v == 0.0));
        assert_eq!(argmax(p), moved_start + 4_800);
    }
}

#[test]
fn the_mix_sums_the_sounds_and_stays_as_loud_as_the_voice() {
    let cfg = MixConfig::default();
    let n = (8.0 * RATE) as usize;
    let voice = noise(7, n, 0.3);
    let w = swell(1_200, 8);
    let cues = [
        sound(&w, 2.0, Align::Peak, -6.0, 1_200.0 / RATE),
        sound(&w, 5.0, Align::Peak, -9.0, 1_200.0 / RATE),
    ];
    let out = mix_program(&voice, None, &cues, &cfg).unwrap();
    assert_eq!(out.left.len(), n);
    assert_eq!(out.left, out.right);
    assert_ne!(out.left, voice);
    let mixed = stereo_integrated(&out.left, &out.right).unwrap();
    let v = integrated(&voice).unwrap().get();
    assert!((mixed - v).abs() <= 0.1, "mix {mixed}, voice {v}");
    let c = 10_f32.powf(LIMIT_CEILING_DBFS / 20.0);
    assert!(out.left.iter().all(|s| s.abs() <= c));
    // Away from the sounds the mix is the voice, scaled by the match alone.
    let g = out.left[(7.5 * RATE) as usize] / voice[(7.5 * RATE) as usize];
    for i in [
        (0.5 * RATE) as usize,
        (3.5 * RATE) as usize,
        (7.0 * RATE) as usize,
    ] {
        assert!((out.left[i] - voice[i] * g).abs() < 1e-5, "sample {i}");
    }
}
