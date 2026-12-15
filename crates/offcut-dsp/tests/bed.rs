//! V6.7 (P350, D-763): `bed_of` tells a music bed from a quiet or noisy room.
//! Synthetic sources: a voice of words (a buzz with harmonics) and gaps
//! holding nothing, room noise, a fan's noise near the voice, or a chord near
//! the voice; the cleaned voice is the words alone (what the chain keeps).
//! TE-51 (the real sources) is `te51_bed.rs`.

#![allow(clippy::unwrap_used, clippy::indexing_slicing)]

use offcut_dsp::bed::{BED_MIN_GAPS, bed_of, bed_reading};
use offcut_types::SoundBed;

const RATE: f64 = 48_000.0;
const WORD_MS: u32 = 300;

/// A deterministic noise in [-1, 1].
fn noise(seed: &mut u64) -> f64 {
    *seed = seed
        .wrapping_mul(6_364_136_223_846_793_005)
        .wrapping_add(1_442_695_040_888_963_407);
    ((*seed >> 33) as f64 / f64::from(u32::MAX >> 1)) - 1.0
}

/// `n` words of a 140 Hz buzz, each followed by a gap of `gap_ms` filled by
/// `gap(t)`: the source, the cleaned voice (the words, the gaps silent), the words.
fn source(
    n: u32,
    gap_ms: u32,
    gap: impl Fn(f64, &mut u64) -> f64,
) -> (Vec<f32>, Vec<f32>, Vec<(u32, u32)>) {
    let (mut pcm, mut clean, mut words) = (Vec::new(), Vec::new(), Vec::new());
    let mut seed = 7_u64;
    let ms = |m: u32| (f64::from(m) * RATE / 1000.0) as usize;
    for k in 0..n {
        let start = k * (WORD_MS + gap_ms);
        words.push((start, start + WORD_MS));
        for i in 0..ms(WORD_MS) {
            let t = i as f64 / RATE;
            let v: f64 = (1..8)
                .map(|h| {
                    (2.0 * std::f64::consts::PI * 140.0 * f64::from(h) * t).sin() / f64::from(h)
                })
                .sum();
            pcm.push((0.15 * v) as f32);
            clean.push((0.15 * v) as f32);
        }
        for i in 0..ms(gap_ms) {
            let t = (pcm.len() + i) as f64 / RATE;
            pcm.push(gap(t, &mut seed) as f32);
            clean.push(0.0);
        }
    }
    (pcm, clean, words)
}

fn chord(t: f64, level: f64) -> f64 {
    [220.0, 277.18, 329.63, 440.0]
        .iter()
        .map(|f| level * (2.0 * std::f64::consts::PI * f * t).sin())
        .sum()
}

#[test]
fn a_chord_near_the_voice_is_music() {
    let (pcm, clean, words) = source(12, 600, |t, _| chord(t, 0.03));
    let reading = bed_reading(&pcm, &clean, &words);
    assert_eq!(reading.bed, SoundBed::Music, "{reading:?}");
    assert_eq!(reading.bed_gaps, reading.gaps.len());
}

#[test]
fn a_quiet_room_is_quiet() {
    let (pcm, clean, words) = source(12, 600, |_, seed| 0.0005 * noise(seed));
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
    let (silent, clean, words) = source(12, 600, |_, _| 0.0);
    assert_eq!(bed_of(&silent, &clean, &words), SoundBed::Quiet);
}

#[test]
fn a_fan_near_the_voice_is_not_music_it_is_flat() {
    let (pcm, clean, words) = source(12, 600, |_, seed| 0.05 * noise(seed));
    let reading = bed_reading(&pcm, &clean, &words);
    assert_eq!(reading.bed, SoundBed::Quiet, "{reading:?}");
    assert!(reading.gaps.iter().all(|g| g.flatness > 0.5), "{reading:?}");
}

#[test]
fn a_chord_far_under_the_voice_is_quiet() {
    let (pcm, clean, words) = source(12, 600, |t, _| chord(t, 0.000_05));
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
}

#[test]
fn too_few_gaps_to_tell_is_quiet() {
    // n words leave at most n gaps (the last one after the last word): one short of the minimum.
    let n = u32::try_from(BED_MIN_GAPS - 1).unwrap();
    let (pcm, clean, words) = source(n, 600, |t, _| chord(t, 0.03));
    assert!(bed_reading(&pcm, &clean, &words).gaps.len() < BED_MIN_GAPS);
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
}

#[test]
fn gaps_under_200_ms_and_no_sound_are_not_read() {
    let (pcm, clean, words) = source(24, 150, |t, _| chord(t, 0.03));
    assert!(bed_reading(&pcm, &clean, &words).gaps.is_empty());
    assert_eq!(
        bed_of(&[], &[], &[(0, 300), (900, 1200), (1800, 2100)]),
        SoundBed::Quiet
    );
}

#[test]
fn speech_left_in_a_gap_by_coarse_word_times_is_not_read() {
    // The "gaps" between the words' times hold voice (as the recogniser's coarse times leave
    // them): the cleaned voice keeps it, so no gap is found and nothing is read.
    let voice = |t: f64, _: &mut u64| 0.1 * (2.0 * std::f64::consts::PI * 150.0 * t).sin();
    let (pcm, _, words) = source(12, 600, voice);
    let clean = pcm.clone();
    assert!(bed_reading(&pcm, &clean, &words).gaps.is_empty());
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
}
