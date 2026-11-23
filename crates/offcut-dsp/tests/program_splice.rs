//! `assemble_cuts` (v6.3 plan §9, D-510): the kept spans end to end, an
//! equal-power cross-fade of `CUT_XFADE` on every join whose extra is removed
//! audio. Level within ±1.0 dB on independent noise; at most +3.1 dB on an
//! in-phase tone; no click; the extra from the removed side; exact length.
//! `assemble` and `program_identity.rs` are unchanged.

use offcut_dsp::program::{MusicInput, ProgramConfig};
use offcut_dsp::{DspError, assemble, assemble_cuts};
use offcut_types::{DurMs, Lufs, TimeMap};

const RATE: usize = 48_000;
const HALF: usize = 1_440; // CUT_XFADE / 2 at 48 kHz (60 ms since P236a; 480 at 20 ms)

/// A map of `Source` spans (ms), read as the page would receive one.
fn map(spans: &[(u32, u32)]) -> Option<TimeMap> {
    let segments: Vec<serde_json::Value> = spans
        .iter()
        .map(|(s, e)| serde_json::json!({ "kind": "source", "src": { "start": s, "end": e } }))
        .collect();
    serde_json::from_value(serde_json::json!({ "segments": segments })).ok()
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

fn tone(hz: f32, n: usize, a: f32) -> Vec<f32> {
    (0..n)
        .map(|i| (std::f32::consts::TAU * hz * i as f32 / RATE as f32).sin() * a)
        .collect()
}

fn rms_db(samples: &[f32]) -> f64 {
    let energy: f64 = samples.iter().map(|s| f64::from(*s) * f64::from(*s)).sum();
    10.0 * (energy / samples.len() as f64).log10()
}

fn cuts(out48: &[f32], spans: &[(u32, u32)]) -> Option<Vec<f32>> {
    let program = assemble_cuts(out48, &map(spans)?, &[], None, &ProgramConfig::default()).ok()?;
    Some(program.samples)
}

#[test]
fn the_level_holds_within_1_db_across_a_join_of_independent_noise() {
    // 3 s: one noise until 1.5 s, another after; the cut removes 1-2 s, so the
    // outgoing extra is the first noise and the incoming extra the second.
    let mut out48 = noise(1, 3 * RATE / 2, 0.5);
    out48.extend(noise(2, 3 * RATE / 2, 0.5));
    let program = cuts(&out48, &[(0, 1_000), (2_000, 3_000)]).unwrap();
    let join = RATE;
    let outside = rms_db(&program[RATE / 4..join - 2 * HALF]);
    // Every 10 ms window that overlaps the fade, in 1 ms steps.
    let mut worst: f64 = 0.0;
    for start in (join - 2 * HALF..=join + HALF).step_by(48) {
        let window = rms_db(&program[start..start + 480]);
        worst = worst.max((window - outside).abs());
    }
    assert!(worst <= 1.0, "{worst:.2} dB");
}

#[test]
fn an_in_phase_tone_rises_at_most_3_1_db_in_the_fade() {
    // 1 kHz (48 samples a period); a removed second keeps both sides in phase.
    let out48 = tone(1_000.0, 3 * RATE, 0.5);
    let program = cuts(&out48, &[(0, 1_000), (2_000, 3_000)]).unwrap();
    let peak = program[RATE - HALF..RATE + HALF]
        .iter()
        .fold(0.0f32, |m, s| m.max(s.abs()));
    let rise = 20.0 * f64::from(peak / 0.5).log10();
    assert!(rise <= 3.1, "{rise:.2} dB");
    // It is equal power, not linear: the middle sums to about +3 dB.
    assert!(rise > 2.5, "{rise:.2} dB");
}

#[test]
fn no_join_clicks() {
    // A different tone either side of each removed stretch, four joins.
    let mut out48 = Vec::new();
    for (k, hz) in [440.0, 660.0, 523.0, 392.0, 587.0].iter().enumerate() {
        out48.extend(
            tone(*hz, RATE, 0.5)
                .iter()
                .map(|s| s * (1.0 - 0.1 * k as f32)),
        );
    }
    let input_step = out48
        .windows(2)
        .fold(0.0f32, |m, w| m.max((w[1] - w[0]).abs()));
    let spans = [
        (0, 700),
        (1_300, 1_700),
        (2_300, 2_700),
        (3_300, 3_700),
        (4_300, 5_000),
    ];
    let program = cuts(&out48, &spans).unwrap();
    let mut join = 0;
    for (s, e) in spans.iter().take(4) {
        join += (*e - *s) as usize * 48;
        let around = &program[join - 2 * HALF..join + 2 * HALF];
        let step = around
            .windows(2)
            .fold(0.0f32, |m, w| m.max((w[1] - w[0]).abs()));
        assert!(
            step <= 1.5 * input_step,
            "join at {join}: {step} > 1.5 × {input_step}"
        );
    }
}

#[test]
fn the_extra_is_removed_audio_and_the_kept_spans_are_untouched() {
    // Kept spans silent but for markers; the removed second a constant 0.3.
    let mut out48 = vec![0.0f32; 3 * RATE];
    out48[RATE..2 * RATE].fill(0.3);
    let markers = [RATE - HALF - 1, 2 * RATE + HALF, 10, 3 * RATE - 1];
    for m in markers {
        out48[m] = 0.9;
    }
    let program = cuts(&out48, &[(0, 1_000), (2_000, 3_000)]).unwrap();
    let join = RATE;
    // Outside the window, exactly the kept audio: each marker at full level.
    assert_eq!(program[RATE - HALF - 1], 0.9);
    assert_eq!(program[join + HALF], 0.9);
    assert_eq!(program[10], 0.9);
    assert_eq!(program[2 * RATE - 1], 0.9);
    let others = program
        .iter()
        .enumerate()
        .filter(|(i, _)| !(join - HALF..join + HALF).contains(i))
        .filter(|(_, s)| **s != 0.0 && **s != 0.9)
        .count();
    assert_eq!(others, 0);
    // Inside it, the only sound is the removed side's (the kept side is 0).
    let window = &program[join - HALF..join + HALF];
    assert!(window.iter().all(|s| *s > 0.0 && *s <= 0.3));
    // Fading in before the join, out after it.
    assert!(window[0] < window[HALF - 1] && window[2 * HALF - 1] < window[HALF]);
}

#[test]
fn the_length_is_the_maps_exactly_and_the_rest_is_assembles() {
    let out48 = noise(3, 10 * RATE, 0.3);
    let cfg = ProgramConfig::default();
    for spans in [
        vec![(0, 1_000), (2_000, 10_000)],
        vec![(233, 3_467), (4_133, 8_000)],
        vec![(0, 1_001), (1_101, 4_999), (6_000, 9_731)],
        // Past the voice's end: missing samples read 0.
        vec![(0, 5_000), (6_000, 10_013)],
    ] {
        let m = map(&spans).unwrap();
        let program = assemble_cuts(&out48, &m, &[], None, &cfg).unwrap();
        assert_eq!(
            program.samples.len(),
            m.out_duration().get() as usize * 48,
            "{spans:?}"
        );
    }
    // The identity map: `assemble`'s answer, the same samples and loudness.
    let identity = TimeMap::identity(DurMs::new(10_000));
    assert_eq!(
        assemble_cuts(&out48, &identity, &[], None, &cfg),
        assemble(&out48, &identity, &[], None, &cfg)
    );
    // `assemble` itself still refuses a map with a cut (program_identity.rs).
    let cut = map(&[(0, 1_000), (2_000, 10_000)]).unwrap();
    assert_eq!(
        assemble(&out48, &cut, &[], None, &cfg),
        Err(DspError::Unsupported)
    );
    // A hold, music, and no voice are refused as `assemble` refuses them.
    let held: TimeMap = serde_json::from_value(serde_json::json!({ "segments": [
        { "kind": "source", "src": { "start": 0, "end": 1_000 } },
        { "kind": "hold", "at": 500, "dur": 300 }
    ] }))
    .unwrap();
    assert_eq!(
        assemble_cuts(&out48, &held, &[], None, &cfg),
        Err(DspError::Unsupported)
    );
    let music = MusicInput {
        pcm48: &out48,
        loudness: Lufs::new(-20.0).unwrap(),
    };
    assert_eq!(
        assemble_cuts(&out48, &cut, &[], Some(music), &cfg),
        Err(DspError::Unsupported)
    );
    assert_eq!(
        assemble_cuts(&[], &cut, &[], None, &cfg),
        Err(DspError::Empty)
    );
}
