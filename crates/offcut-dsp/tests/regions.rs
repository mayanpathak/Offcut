#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! `concat_parts` (v6.3implementation §11.2, D-546, D-510): exactly
//! `sum(body)` samples; the level through a join of independent noise within
//! ±1.0 dB; an in-phase tone at most +3.1 dB (and above +2.5: equal power);
//! no click at a join of different tones; one part is its body unchanged; a
//! head or a tail of 0 is a butt join; a short handle shortens the fade; the
//! extra audio is the handles'.

use offcut_dsp::{JOIN_XFADE, PartPcm, concat_parts};
use offcut_types::DurMs;

const RATE: usize = 48_000;
/// `JOIN_XFADE / 2` at 48 kHz.
const HALF: usize = 720;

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

fn tone(hz: f32, n: usize, a: f32) -> Vec<f32> {
    (0..n)
        .map(|i| (std::f32::consts::TAU * hz * i as f32 / RATE as f32).sin() * a)
        .collect()
}

fn rms_db(samples: &[f32]) -> f64 {
    let energy: f64 = samples.iter().map(|s| f64::from(*s) * f64::from(*s)).sum();
    10.0 * (energy / samples.len() as f64).log10()
}

/// A region of `pcm48` with `head` and `tail` handles around its body.
fn region(pcm48: &[f32], head: usize, tail: usize) -> PartPcm<'_> {
    PartPcm {
        pcm48,
        head,
        body: pcm48.len() - head - tail,
        tail,
    }
}

fn largest_step(samples: &[f32]) -> f32 {
    samples
        .windows(2)
        .fold(0.0f32, |m, w| m.max((w[1] - w[0]).abs()))
}

#[test]
fn the_constant_is_30_ms() {
    assert_eq!(JOIN_XFADE, DurMs::new(30));
    assert_eq!(JOIN_XFADE.get() as usize * 48 / 2, HALF);
}

#[test]
fn the_output_is_exactly_the_bodies() {
    let a = noise(1, RATE, 0.3);
    let b = noise(2, RATE / 2 + 7, 0.3);
    let c = noise(3, 1_000, 0.3);
    let cases: [Vec<PartPcm<'_>>; 4] = [
        vec![region(&a, HALF, HALF), region(&b, HALF, HALF)],
        vec![region(&a, 0, HALF), region(&b, 13, 0), region(&c, 200, 300)],
        vec![region(&c, 0, 0)],
        vec![],
    ];
    for parts in &cases {
        let want: usize = parts.iter().map(|p| p.body).sum();
        assert_eq!(concat_parts(parts, JOIN_XFADE).len(), want);
    }
    // A region shorter than it says reads 0 past its end: still `sum(body)`.
    let short = PartPcm {
        pcm48: &c,
        head: 0,
        body: 2_000,
        tail: 0,
    };
    let out = concat_parts(&[short], JOIN_XFADE);
    assert_eq!(out.len(), 2_000);
    assert!(out[1_000..].iter().all(|s| *s == 0.0));
}

#[test]
fn the_level_holds_within_1_db_across_a_join_of_independent_noise() {
    // Each part a different recording of the same level, with full handles.
    for (s1, s2) in [(1, 2), (7, 11)] {
        let a = noise(s1, RATE + HALF, 0.5);
        let b = noise(s2, HALF + RATE, 0.5);
        let out = concat_parts(&[region(&a, 0, HALF), region(&b, HALF, 0)], JOIN_XFADE);
        let join = RATE;
        let outside = rms_db(&out[RATE / 4..join - 2 * HALF]);
        // Every 10 ms window that overlaps the fade, in 1 ms steps.
        let mut worst: f64 = 0.0;
        for start in (join - HALF - 480..=join + HALF).step_by(48) {
            let window = rms_db(&out[start..start + 480]);
            worst = worst.max((window - outside).abs());
        }
        assert!(worst <= 1.0, "seeds {s1}, {s2}: {worst:.2} dB");
    }
}

#[test]
fn an_in_phase_tone_rises_at_most_3_1_db_in_the_fade() {
    // One 1 kHz tone (48 samples a period); the incoming head is in phase
    // with the outgoing tail sample for sample.
    let t = tone(1_000.0, 3 * RATE, 0.5);
    let a = &t[..RATE + HALF];
    let b = &t[2 * RATE - HALF..];
    let out = concat_parts(&[region(a, 0, HALF), region(b, HALF, 0)], JOIN_XFADE);
    let peak = out[RATE - HALF..RATE + HALF]
        .iter()
        .fold(0.0f32, |m, s| m.max(s.abs()));
    let rise = 20.0 * f64::from(peak / 0.5).log10();
    assert!(rise <= 3.1, "{rise:.2} dB");
    assert!(rise > 2.5, "{rise:.2} dB: equal power, not linear");
}

#[test]
fn no_join_clicks() {
    // Five parts of different tones and levels, each with full handles.
    let parts: Vec<Vec<f32>> = [440.0, 660.0, 523.0, 392.0, 587.0]
        .iter()
        .enumerate()
        .map(|(k, hz)| {
            let level = 0.5 * (1.0 - 0.1 * k as f32);
            tone(*hz, RATE / 2 + 2 * HALF, level)
        })
        .collect();
    let input_step = parts.iter().map(|p| largest_step(p)).fold(0.0f32, f32::max);
    let regions: Vec<PartPcm<'_>> = parts.iter().map(|p| region(p, HALF, HALF)).collect();
    let out = concat_parts(&regions, JOIN_XFADE);
    for n in 1..5 {
        let join = n * RATE / 2;
        let step = largest_step(&out[join - 2 * HALF..join + 2 * HALF]);
        assert!(
            step <= 1.5 * input_step,
            "join {n}: {step} > 1.5 × {input_step}"
        );
    }
    // Without the fade (butt joins) the same parts do click.
    let butt: Vec<PartPcm<'_>> = parts.iter().map(|p| region(p, 0, 0)).collect();
    let raw = concat_parts(&butt, JOIN_XFADE);
    let joins = (1..5).map(|n| largest_step(&raw[n * (RATE / 2 + 2 * HALF) - 2..][..4]));
    assert!(joins.fold(0.0f32, f32::max) > 1.5 * input_step);
}

#[test]
fn one_part_is_its_body_unchanged() {
    let a = noise(5, RATE, 0.4);
    let out = concat_parts(&[region(&a, HALF, 300)], JOIN_XFADE);
    assert_eq!(out, a[HALF..RATE - 300]);
}

#[test]
fn a_head_or_a_tail_of_zero_is_a_butt_join() {
    let a = noise(1, RATE, 0.4);
    let b = noise(2, RATE, 0.4);
    // The outgoing part has no tail: the source ended there.
    let out = concat_parts(&[region(&a, 0, 0), region(&b, HALF, 0)], JOIN_XFADE);
    let mut want = a.clone();
    want.extend(&b[HALF..]);
    assert_eq!(out, want);
    // The incoming part has no head: the source started there.
    let out = concat_parts(&[region(&a, 0, HALF), region(&b, 0, 0)], JOIN_XFADE);
    let mut want = a[..RATE - HALF].to_vec();
    want.extend(&b);
    assert_eq!(out, want);
}

#[test]
fn a_short_handle_shortens_the_fade_to_twice_it() {
    // 100 samples of tail: the window is [join - 100, join + 100).
    let a = noise(1, RATE + 100, 0.4);
    let b = noise(2, HALF + RATE, 0.4);
    let out = concat_parts(&[region(&a, 0, 100), region(&b, HALF, 0)], JOIN_XFADE);
    let join = RATE;
    assert_eq!(out[..join - 100], a[..join - 100]);
    assert_eq!(out[join + 100..], b[HALF + 100..]);
    // Inside it, a fade: different from the two bodies butted together.
    let mut butt = a[..join].to_vec();
    butt.extend(&b[HALF..]);
    let faded = (join - 100..join + 100)
        .filter(|i| out[*i] != butt[*i])
        .count();
    assert!(faded > 190, "{faded} of 200 samples faded");
}

#[test]
fn the_extra_audio_is_the_handles() {
    // Bodies silent; the tail and the head a constant 0.3: inside the window
    // only the handles sound.
    let mut a = vec![0.0f32; RATE + HALF];
    a[RATE..].fill(0.3);
    let mut b = vec![0.0f32; HALF + RATE];
    b[..HALF].fill(0.3);
    let out = concat_parts(&[region(&a, 0, HALF), region(&b, HALF, 0)], JOIN_XFADE);
    let join = RATE;
    // Outside the window: silence.
    assert!(out[..join - HALF].iter().all(|s| *s == 0.0));
    assert!(out[join + HALF..].iter().all(|s| *s == 0.0));
    // Before the join only the incoming head sounds (sin, rising); after it
    // only the outgoing tail (cos, falling).
    let before = &out[join - HALF..join];
    let after = &out[join..join + HALF];
    assert!(before.windows(2).all(|w| w[1] >= w[0]) && before[0] > 0.0);
    assert!(after.windows(2).all(|w| w[1] <= w[0]) && after[HALF - 1] > 0.0);
    assert!(
        before
            .iter()
            .chain(after)
            .all(|s| *s <= 0.3 * std::f32::consts::FRAC_1_SQRT_2 + 1e-6)
    );
}

#[test]
fn the_join_fade_is_the_clients() {
    // `prepare-short.ts` reads each part's sound `JOIN_XFADE / 2` either side
    // and asks `concat_parts` to fade over `JOIN_XFADE`: the same 30 ms (P233).
    let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../web/src/usecases/prepare-short.ts");
    let text = std::fs::read_to_string(path).unwrap();
    let line = format!("export const JOIN_XFADE_MS = {};", JOIN_XFADE.get());
    assert!(text.contains(&line), "prepare-short.ts lacks `{line}`");
}
