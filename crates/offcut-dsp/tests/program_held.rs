#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! V6.6b (P314, D-686, DC-31): the program of a map that ends in the end
//! card's hold. It is `out_duration × 48` samples long; before the hold it is
//! `assemble_cuts`' program of the same map without the hold (the identity's:
//! the voice itself), but for its last 10 ms, faded out; the hold is silence.
//! The cross-fades stay on the source part's joins only. `assemble` and
//! `assemble_cuts` still refuse the held map (`program_identity.rs`, frozen).

use offcut_dsp::{DspError, HELD_FADE_MS, ProgramConfig, assemble, assemble_cuts, assemble_held};
use offcut_types::{DurMs, Segment, Span, TimeMap, TimeMs};

const PER_MS: usize = 48;

fn src(start: u32, end: u32) -> Segment {
    Segment::Source {
        src: Span {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
        },
    }
}

fn hold(at: u32, dur: u32) -> Segment {
    Segment::Hold {
        at: TimeMs::new(at),
        dur: DurMs::new(dur),
    }
}

/// Three seconds of a voice-like tone, never silent at a join.
fn voice() -> Vec<f32> {
    (0..3_000 * PER_MS)
        .map(|i| {
            let t = i as f32 / 48_000.0;
            0.3 * (t * 220.0 * std::f32::consts::TAU).sin() + 0.1 * (t * 3.0).cos()
        })
        .collect()
}

fn map(segments: Vec<Segment>) -> TimeMap {
    TimeMap::from_segments(segments).unwrap()
}

/// The held program against the program of `played` alone.
fn check(played: Vec<Segment>, unheld: &[f32]) {
    let voice = voice();
    let mut segments = played.clone();
    segments.push(hold(2_999, 2_500));
    let held_map = map(segments);
    let held = assemble_held(&voice, &held_map, &[], &ProgramConfig::default()).unwrap();

    // The length is `out_duration × 48` exactly.
    assert_eq!(
        held.samples.len(),
        held_map.out_duration().get() as usize * PER_MS
    );
    let part = map(played).out_duration().get() as usize * PER_MS;
    assert_eq!(unheld.len(), part);
    // Before the hold, the program without it, but its last 10 ms.
    let fade = HELD_FADE_MS * PER_MS;
    assert_eq!(held.samples[..part - fade], unheld[..part - fade]);
    // Those 10 ms fall to nothing: never louder, and the last sample near 0.
    for (h, u) in held.samples[part - fade..part]
        .iter()
        .zip(&unheld[part - fade..])
    {
        assert!(h.abs() <= u.abs() + 1e-6, "{h} louder than {u}");
    }
    assert!(held.samples[part - 1].abs() < 1e-3);
    // The hold is silence.
    assert!(held.samples[part..].iter().all(|s| *s == 0.0));
}

#[test]
fn a_cut_map_with_a_hold_is_the_cut_program_then_silence() {
    let voice = voice();
    let played = vec![src(0, 1_000), src(1_500, 2_200), src(2_400, 3_000)];
    let cuts = assemble_cuts(
        &voice,
        &map(played.clone()),
        &[],
        None,
        &ProgramConfig::default(),
    )
    .unwrap();
    check(played, &cuts.samples);
}

#[test]
fn the_identity_with_a_hold_is_the_voice_then_silence() {
    let voice = voice();
    let played = vec![src(0, 3_000)];
    let identity = assemble(
        &voice,
        &map(played.clone()),
        &[],
        None,
        &ProgramConfig::default(),
    )
    .unwrap();
    assert_eq!(identity.samples, voice);
    check(played, &identity.samples);
}

#[test]
fn only_a_last_hold_after_played_sound_is_assembled() {
    let voice = voice();
    let cfg = ProgramConfig::default();
    let refused = [
        // No hold: `assemble` or `assemble_cuts`, never this entry.
        map(vec![src(0, 1_000), src(1_500, 3_000)]),
        // A hold that is not the last segment.
        map(vec![src(0, 1_000), hold(999, 500), src(1_500, 3_000)]),
        // Two holds at the end.
        map(vec![src(0, 1_000), hold(999, 500), hold(999, 500)]),
        // Nothing played before the hold.
        map(vec![hold(0, 2_500)]),
    ];
    for m in &refused {
        assert_eq!(
            assemble_held(&voice, m, &[], &cfg),
            Err(DspError::Unsupported)
        );
    }
    let held = map(vec![src(0, 3_000), hold(2_999, 2_500)]);
    assert_eq!(assemble_held(&[], &held, &[], &cfg), Err(DspError::Empty));
    // The old entries still refuse a hold.
    assert_eq!(
        assemble(&voice, &held, &[], None, &cfg),
        Err(DspError::Unsupported)
    );
    assert_eq!(
        assemble_cuts(&voice, &held, &[], None, &cfg),
        Err(DspError::Unsupported)
    );
}
