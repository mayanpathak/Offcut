//! V6.7 P364 (v6.7implementation §15.5, D-772, D-738): a render never fails
//! because of the sound. `mix_program` over 200 seeded voice lengths (a few
//! samples to 200 s, past the track's end: the fit's jumps back and its time
//! loop) and cue lists (sounds anywhere, some partly before the program or
//! past its end), with the library's shortest track (`steady-explainer`, the
//! earliest `natural_end_s` of `library-v1.json`), your own file of a random
//! length, or no music: it always returns two planes as long as the voice.

#![allow(clippy::indexing_slicing)]

use offcut_dsp::{MixConfig, MusicBed, PlacedSound, TrackTiming, mix_program, sound_body_lufs};
use offcut_types::Align;

const RATE: f64 = 48_000.0;
const MIXES: u64 = 200;

/// `steady-explainer` in `web/src/config/sound/library-v1.json`: decoded to
/// 3,601,152 samples (75.02 s), its own ending at 60.1 s (QT15: 69.25 before,
/// the last of the stray notes that play after its fade).
const TRACK_SAMPLES: usize = 3_601_152;
const SHORTEST: TrackTiming = TrackTiming {
    bpm: 99.99,
    first_downbeat_s: 0.32,
    natural_end_s: 60.1,
    body_lufs: -14.97,
};

/// SplitMix64: the same numbers on every machine for a seed.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// A number in `0..n` (0 when `n` is 0).
    fn below(&mut self, n: u64) -> u64 {
        if n == 0 { 0 } else { self.next() % n }
    }

    /// A number in `[lo, hi)`.
    fn within(&mut self, lo: f64, hi: f64) -> f64 {
        lo + (hi - lo) * (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }

    fn chance(&mut self, percent: u64) -> bool {
        self.below(100) < percent
    }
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

/// A voice of `n` samples: speech-like bursts of noise with gaps, or, now and
/// then, silence (a short with no voice to measure).
fn voice(rng: &mut Rng, n: usize) -> Vec<f32> {
    if rng.chance(5) {
        return vec![0.0; n];
    }
    let x = noise(rng.next(), n, 0.4);
    let (burst, gap) = (
        (rng.within(0.3, 2.0) * RATE) as usize,
        (rng.within(0.05, 0.8) * RATE) as usize,
    );
    x.into_iter()
        .enumerate()
        .map(|(i, s)| if i % (burst + gap) < burst { s } else { 0.0 })
        .collect()
}

/// The program's length: a few samples, a short of seconds, a short of a
/// minute or so, or longer than the track (up to 200 s).
fn length(rng: &mut Rng) -> usize {
    let seconds = match rng.below(10) {
        0 => return 1 + rng.below(4_800) as usize,
        1..=4 => rng.within(0.1, 30.0),
        5..=7 => rng.within(30.0, 75.0),
        _ => rng.within(75.0, 200.0),
    };
    (seconds * RATE) as usize
}

/// The mixes of `seeds`: every one as long as its voice; and how many of
/// each kind of bed, of lengths past the track's ending, and of sounds.
fn mixes(seeds: std::ops::Range<u64>) -> [usize; 5] {
    let cfg = MixConfig::default();
    let track = [noise(11, TRACK_SAMPLES, 0.3), noise(12, TRACK_SAMPLES, 0.3)];
    let sound_pcm: Vec<Vec<f32>> = (0..4)
        .map(|i| noise(20 + i, (RATE * (0.05 + 0.5 * i as f64)) as usize, 0.6))
        .collect();
    let (mut library, mut own, mut none, mut placed, mut longer) = (0, 0, 0, 0, 0u32);
    let mut wrong: Vec<String> = Vec::new();
    for seed in seeds.clone() {
        let mut rng = Rng(seed);
        let n = length(&mut rng);
        longer += u32::from(n as f64 / RATE > SHORTEST.natural_end_s);
        let voice = voice(&mut rng, n);
        let own_len = (rng.within(1.0, 75.0) * RATE) as usize;
        let music = match rng.below(10) {
            0..=6 => {
                library += 1;
                Some(MusicBed::Library {
                    pcm: [&track[0], &track[1]],
                    timing: SHORTEST,
                })
            }
            7 | 8 => {
                own += 1;
                Some(MusicBed::Own {
                    pcm: [&track[0][..own_len], &track[1][..own_len]],
                    body_lufs: -15.0,
                })
            }
            _ => {
                none += 1;
                None
            }
        };
        let len_s = n as f64 / RATE;
        let sounds: Vec<PlacedSound<'_>> = (0..rng.below(9))
            .map(|_| {
                let pcm = &sound_pcm[rng.below(sound_pcm.len() as u64) as usize];
                let dur = pcm.len() as f64 / RATE;
                PlacedSound {
                    pcm: [pcm, pcm],
                    at_s: rng.within(-0.5, len_s + 0.5),
                    align: if rng.chance(50) {
                        Align::Peak
                    } else {
                        Align::Onset
                    },
                    rel_db: rng.within(-24.0, 0.0) as f32,
                    body_lufs: sound_body_lufs([pcm, pcm]).unwrap_or(-20.0),
                    peak_offset_s: rng.within(0.0, dur),
                }
            })
            .collect();
        placed += sounds.len();
        match mix_program(&voice, music, &sounds, &cfg) {
            Ok(program) if program.left.len() == n && program.right.len() == n => {}
            Ok(program) => wrong.push(format!(
                "seed {seed}: voice {n}, left {}, right {}",
                program.left.len(),
                program.right.len()
            )),
            Err(error) => wrong.push(format!("seed {seed}: voice {n}: {error:?}")),
        }
    }
    println!(
        "mix_lengths {seeds:?}: {library} library, {own} own, {none} none; {longer} longer than \
         the track's ending; {placed} sounds"
    );
    assert_eq!(wrong, Vec::<String>::new());
    [library, own, none, longer as usize, placed]
}

/// A quarter of the 200 seeds; the property is not empty in it: each kind of
/// bed, lengths past the track, and sounds.
fn quarter(q: u64) {
    let per = MIXES / 4;
    let [library, own, none, longer, placed] = mixes(q * per..(q + 1) * per);
    assert!(
        library > 20 && own > 4 && none >= 1,
        "{library} {own} {none}"
    );
    assert!(longer > 4 && placed > 120, "{longer} {placed}");
}

// Four tests of 50 seeds, so that the test threads run them side by side.
#[test]
fn every_mix_of_seeds_0_to_49_is_as_long_as_its_voice() {
    quarter(0);
}

#[test]
fn every_mix_of_seeds_50_to_99_is_as_long_as_its_voice() {
    quarter(1);
}

#[test]
fn every_mix_of_seeds_100_to_149_is_as_long_as_its_voice() {
    quarter(2);
}

#[test]
fn every_mix_of_seeds_150_to_199_is_as_long_as_its_voice() {
    quarter(3);
}
