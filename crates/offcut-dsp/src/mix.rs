//! The mix (v6.7 D-735 to D-742): a new stage after `assemble*`, which leaves
//! the voice program as it is. The voice is mono 48 kHz; the mix is stereo, of
//! exactly its length: the voice centred in both channels, the music fitted to
//! the program (`music_fit`), equalised (D-737), set at `MUSIC_PAUSE_LU`
//! from the voice by its body loudness and ducked under speech read from the
//! voice's own envelope (D-736), the sounds placed after the duck (D-740,
//! `sound_place`), the sum scaled to the voice's loudness on two channels
//! and limited with one linked gain (D-741). CP 0's `mix.py`, ported formula
//! for formula. Deterministic: no clock, no randomness, a fixed order (D-742).

use ebur128::{Channel, EbuR128, Mode};
use offcut_types::{Align, Lufs};

use crate::DspError;
use crate::config::{ABSOLUTE_SILENCE_LUFS, BLOCK_SAMPLES, SAMPLE_RATE, TARGET_LOUDNESS, lufs};
use crate::loudness::integrated;
use crate::mix_config::{MixConfig, ms_samples};
use crate::music_fit::{fit_library, fit_own};
use crate::sound_place::place_sounds;
use crate::stereo_limit::limit_stereo;

/// The mix: two planes as long as the voice, and their loudness on two
/// channels (`ebur128`, `Left` and `Right`).
#[derive(Clone, Debug, PartialEq)]
pub struct StereoProgram {
    pub left: Vec<f32>,
    pub right: Vec<f32>,
    pub loudness: Lufs,
}

/// A library track's measured timing (`library/measured.json`): its tempo, its
/// first downbeat, where its own ending fades out, and its body loudness on two
/// channels after the EQ (`TRACK_BODY`).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct TrackTiming {
    pub bpm: f64,
    pub first_downbeat_s: f64,
    pub natural_end_s: f64,
    pub body_lufs: f32,
}

/// The music under a short: a library track, fitted by whole bars, or your
/// own file, fitted by time (D-738, D-739). Planes at 48 kHz, as decoded.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum MusicBed<'a> {
    Library {
        pcm: [&'a [f32]; 2],
        timing: TrackTiming,
    },
    Own {
        pcm: [&'a [f32]; 2],
        body_lufs: f32,
    },
}

/// One cue's sound, from the pack, at its time on the program (D-740): aligned
/// by its peak or its onset, at `rel_db` from the voice's loudness, measured
/// against its own body loudness (the part within 20 dB of its peak).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PlacedSound<'a> {
    pub pcm: [&'a [f32]; 2],
    pub at_s: f64,
    pub align: Align,
    pub rel_db: f32,
    pub body_lufs: f32,
    pub peak_offset_s: f64,
}

/// The buses of one mix after the loudness match and before the limiter, for
/// TE-52's measure (`verify.py` reads the music against the voice under
/// speech). `gain_db` is the match's gain, already in every bus.
#[cfg(any(test, feature = "stems"))]
#[derive(Clone, Debug, PartialEq)]
pub struct Stems {
    pub voice: Vec<f32>,
    pub music: [Vec<f32>; 2],
    pub sounds: [Vec<f32>; 2],
    pub gain_db: f32,
    /// How many sounds were trimmed at an edge or moved (`sound_place`).
    pub trimmed: usize,
}

/// The mix of `voice` with `music` and `sounds` (D-735). With no music and no
/// sound it is the identity: left = right = `voice` (D-742), a constructor the
/// identity path never calls. `Empty` for no samples, `NonFinite` for a sample
/// of the voice, the music or a sound that is not a finite number.
pub fn mix_program(
    voice: &[f32],
    music: Option<MusicBed<'_>>,
    sounds: &[PlacedSound<'_>],
    cfg: &MixConfig,
) -> Result<StereoProgram, DspError> {
    run(voice, music, sounds, cfg, false).map(|(program, _)| program)
}

/// As [`mix_program`], with the buses (TE-52, `cp0_mix.rs`).
#[cfg(any(test, feature = "stems"))]
pub fn mix_program_stems(
    voice: &[f32],
    music: Option<MusicBed<'_>>,
    sounds: &[PlacedSound<'_>],
    cfg: &MixConfig,
) -> Result<(StereoProgram, Stems), DspError> {
    let (program, stems) = run(voice, music, sounds, cfg, true)?;
    let stems = stems.unwrap_or_else(|| Stems {
        voice: voice.to_vec(),
        music: [vec![0.0; voice.len()], vec![0.0; voice.len()]],
        sounds: [vec![0.0; voice.len()], vec![0.0; voice.len()]],
        gain_db: 0.0,
        trimmed: 0,
    });
    Ok((program, stems))
}

#[cfg(any(test, feature = "stems"))]
type MaybeStems = Option<Stems>;
#[cfg(not(any(test, feature = "stems")))]
type MaybeStems = Option<()>;

fn run(
    voice: &[f32],
    music: Option<MusicBed<'_>>,
    sounds: &[PlacedSound<'_>],
    cfg: &MixConfig,
    keep: bool,
) -> Result<(StereoProgram, MaybeStems), DspError> {
    if voice.is_empty() {
        return Err(DspError::Empty);
    }
    if !all_finite(voice, music, sounds) {
        return Err(DspError::NonFinite);
    }
    let n = voice.len();
    let measured = integrated(voice).map(Lufs::get);
    if music.is_none() && sounds.is_empty() {
        return Ok((identity(voice, measured), None));
    }
    // The voice's loudness on two loudspeakers (`DualMono`), which is what the
    // export of the voice alone reads in stereo. A voice too quiet to measure
    // is taken at the chain's target, and the sum is not matched to it.
    let reference = measured.unwrap_or(TARGET_LOUDNESS);
    let mask = speech_mask(voice, cfg);

    let music_bus = music.and_then(|bed| music_bus(bed, n, reference, &mask, cfg));
    // The sounds' sum: placed after the duck and not ducked (D-740).
    let placed = place_sounds(sounds, reference, n);
    let trimmed = placed.as_ref().map_or(0, |p| p.trimmed);
    let sound_bus = placed.map(|p| p.planes);

    let mut left = voice.to_vec();
    let mut right = voice.to_vec();
    for bus in [&music_bus, &sound_bus].into_iter().flatten() {
        let [bl, br] = bus;
        add_into(&mut left, bl);
        add_into(&mut right, br);
    }
    // The match (D-741): the gain that brings the sum to the voice's loudness,
    // then the limiter; read again after it, since holding the voice's own
    // peaks down takes some loudness back, and the gain corrected, at most
    // `match_passes` times, until within `match_tolerance_lu`.
    let (left, right, gain_db, loudness) = match_and_limit(left, right, measured, cfg);
    let stems = keep_stems(keep, voice, [music_bus, sound_bus], gain_db, trimmed);
    let loudness = loudness
        .or(measured)
        .map_or_else(|| lufs(ABSOLUTE_SILENCE_LUFS), lufs);
    Ok((
        StereoProgram {
            left,
            right,
            loudness,
        },
        stems,
    ))
}

/// The sum scaled to `measured` and limited: the planes, the gain used and
/// their loudness. Without a voice loudness the sum is only limited.
fn match_and_limit(
    sum_l: Vec<f32>,
    sum_r: Vec<f32>,
    measured: Option<f32>,
    cfg: &MixConfig,
) -> (Vec<f32>, Vec<f32>, f32, Option<f32>) {
    let mut gain_db = match (measured, stereo_integrated(&sum_l, &sum_r)) {
        (Some(v), Some(m)) => v - m,
        (Some(_) | None, Some(_) | None) => 0.0,
    };
    let mut pass = 0;
    loop {
        let g = 10_f32.powf(gain_db / 20.0);
        let (mut l, mut r) = (sum_l.clone(), sum_r.clone());
        scale(&mut l, g);
        scale(&mut r, g);
        limit_stereo(&mut l, &mut r, cfg.ceiling);
        let after = stereo_integrated(&l, &r);
        pass += 1;
        let off = match (measured, after) {
            (Some(v), Some(a)) => v - a,
            (Some(_) | None, Some(_) | None) => 0.0,
        };
        if off.abs() <= cfg.match_tolerance_lu || pass >= cfg.match_passes {
            return (l, r, gain_db, after);
        }
        gain_db += off;
    }
}

#[cfg(any(test, feature = "stems"))]
fn keep_stems(
    keep: bool,
    voice: &[f32],
    [music, sounds]: [Option<[Vec<f32>; 2]>; 2],
    gain_db: f32,
    trimmed: usize,
) -> MaybeStems {
    if !keep {
        return None;
    }
    let n = voice.len();
    let g = 10_f32.powf(gain_db / 20.0);
    let scaled = |bus: Option<[Vec<f32>; 2]>| {
        bus.map_or_else(
            || [vec![0.0; n], vec![0.0; n]],
            |[mut l, mut r]| {
                scale(&mut l, g);
                scale(&mut r, g);
                [l, r]
            },
        )
    };
    let mut v = voice.to_vec();
    scale(&mut v, g);
    Some(Stems {
        voice: v,
        music: scaled(music),
        sounds: scaled(sounds),
        gain_db,
        trimmed,
    })
}

#[cfg(not(any(test, feature = "stems")))]
fn keep_stems(
    _keep: bool,
    _voice: &[f32],
    _buses: [Option<[Vec<f32>; 2]>; 2],
    _gain_db: f32,
    _trimmed: usize,
) -> MaybeStems {
    None
}

fn identity(voice: &[f32], measured: Option<f32>) -> StereoProgram {
    StereoProgram {
        left: voice.to_vec(),
        right: voice.to_vec(),
        loudness: measured.map_or_else(|| lufs(ABSOLUTE_SILENCE_LUFS), lufs),
    }
}

fn all_finite(voice: &[f32], music: Option<MusicBed<'_>>, sounds: &[PlacedSound<'_>]) -> bool {
    let finite = |x: &[f32]| x.iter().all(|s| s.is_finite());
    let bed_ok = match music {
        None => true,
        Some(MusicBed::Library { pcm, timing }) => {
            pcm.iter().all(|p| finite(p))
                && timing.bpm.is_finite()
                && timing.first_downbeat_s.is_finite()
                && timing.natural_end_s.is_finite()
                && timing.body_lufs.is_finite()
        }
        Some(MusicBed::Own { pcm, body_lufs }) => {
            pcm.iter().all(|p| finite(p)) && body_lufs.is_finite()
        }
    };
    finite(voice)
        && bed_ok
        && sounds.iter().all(|s| {
            s.pcm.iter().all(|p| finite(p))
                && s.at_s.is_finite()
                && s.rel_db.is_finite()
                && s.body_lufs.is_finite()
                && s.peak_offset_s.is_finite()
        })
}

/// The music as it sits under the program: equalised, fitted, at
/// `music_pause_lu` from `reference` by its body loudness, ducked. `None` for
/// a bed with no samples or a body too quiet to measure.
fn music_bus(
    bed: MusicBed<'_>,
    n: usize,
    reference: f32,
    mask: &[bool],
    cfg: &MixConfig,
) -> Option<[Vec<f32>; 2]> {
    let (pcm, body) = match bed {
        MusicBed::Library { pcm, timing } => (pcm, timing.body_lufs),
        MusicBed::Own { pcm, body_lufs } => (pcm, body_lufs),
    };
    if body <= ABSOLUTE_SILENCE_LUFS || pcm.iter().any(|p| p.is_empty()) {
        return None;
    }
    let [l, r] = pcm;
    let eq = [music_eq(l, cfg), music_eq(r, cfg)];
    let [mut fl, mut fr] = fit(bed, eq, n, mask, cfg);
    let base = 10_f64.powf(f64::from(reference + cfg.music_pause_lu - body) / 20.0);
    let duck = duck_gain(mask, n, cfg);
    for plane in [&mut fl, &mut fr] {
        for (s, g) in plane.iter_mut().zip(duck.iter()) {
            *s = (f64::from(*s) * base * f64::from(*g)) as f32;
        }
    }
    Some([fl, fr])
}

/// The music fitted to `n` samples (D-738, D-739; `music_fit`).
fn fit(
    bed: MusicBed<'_>,
    eq: [Vec<f32>; 2],
    n: usize,
    mask: &[bool],
    cfg: &MixConfig,
) -> [Vec<f32>; 2] {
    let [l, r] = &eq;
    let fitted = match bed {
        MusicBed::Library { timing, .. } => fit_library([l, r], &timing, n, mask, cfg),
        MusicBed::Own { .. } => fit_own([l, r], n, cfg),
    };
    fitted.planes
}

/// A linear fade-in over the first `fade_in` samples and a linear fade-out over
/// the last `fade_out`, as `np.linspace` makes them (both ends included).
pub(crate) fn apply_fades(plane: &mut [f32], fade_in: usize, fade_out: usize) {
    let fi = fade_in.min(plane.len());
    let ramp_in = ramp(fi);
    for (s, w) in plane.iter_mut().zip(ramp_in) {
        *s = (f64::from(*s) * w) as f32;
    }
    let fo = fade_out.min(plane.len());
    let skip = plane.len() - fo;
    for (s, w) in plane.iter_mut().skip(skip).zip(ramp(fo).rev()) {
        *s = (f64::from(*s) * w) as f32;
    }
}

/// `np.linspace(0, 1, k)`.
fn ramp(k: usize) -> impl DoubleEndedIterator<Item = f64> {
    let last = k.saturating_sub(1).max(1) as f64;
    (0..k).map(move |i| i as f64 / last)
}

fn add_into(acc: &mut [f32], bus: &[f32]) {
    for (a, b) in acc.iter_mut().zip(bus.iter()) {
        *a += *b;
    }
}

fn scale(x: &mut [f32], g: f32) {
    if g != 1.0 {
        for s in x.iter_mut() {
            *s *= g;
        }
    }
}

/// Integrated loudness of two planes as `Left` and `Right` (BS.1770, gated),
/// in blocks so the meter's memory stays bounded. `None` when nothing passes
/// the gate.
pub fn stereo_integrated(left: &[f32], right: &[f32]) -> Option<f32> {
    let mut meter = EbuR128::new(2, SAMPLE_RATE.get(), Mode::I).ok()?;
    meter.set_channel(0, Channel::Left).ok()?;
    meter.set_channel(1, Channel::Right).ok()?;
    for (l, r) in left.chunks(BLOCK_SAMPLES).zip(right.chunks(BLOCK_SAMPLES)) {
        meter.add_frames_planar_f32(&[l, r]).ok()?;
    }
    let v = meter.loudness_global().ok()?;
    let v = v as f32;
    v.is_finite().then_some(v)
}

/// A track's body loudness (`TRACK_BODY`): on two channels, after the EQ, over
/// `track_body_start_s` to `track_body_end_s` or to `natural_end_s` if earlier;
/// with no `natural_end_s` (your own file), over the whole of it.
pub fn track_body_lufs(
    pcm: [&[f32]; 2],
    natural_end_s: Option<f64>,
    cfg: &MixConfig,
) -> Option<f32> {
    let [l, r] = pcm;
    let (el, er) = (music_eq(l, cfg), music_eq(r, cfg));
    let (from, to) = match natural_end_s {
        Some(end) => (
            (cfg.track_body_start_s * 48_000.0) as usize,
            (cfg.track_body_end_s.min(end).max(0.0) * 48_000.0) as usize,
        ),
        None => (0, el.len()),
    };
    let take = to.saturating_sub(from);
    let bl: Vec<f32> = el.iter().skip(from).take(take).copied().collect();
    let br: Vec<f32> = er.iter().skip(from).take(take).copied().collect();
    stereo_integrated(&bl, &br)
}

/// `env_db`: the level of each whole 10 ms frame of `x`, in dB,
/// `20 log10(sqrt(mean(x^2) + 1e-12))`.
pub fn env_db(x: &[f32], frame: usize) -> Vec<f64> {
    if frame == 0 {
        return Vec::new();
    }
    x.chunks_exact(frame)
        .map(|f| {
            let ms = f.iter().map(|&s| f64::from(s) * f64::from(s)).sum::<f64>() / frame as f64;
            20.0 * (ms + 1e-12).sqrt().log10()
        })
        .collect()
}

/// `np.percentile(values, p)`, linear between the two nearest ranks.
fn percentile(values: &[f64], p: f64) -> Option<f64> {
    let mut v = values.to_vec();
    v.sort_by(f64::total_cmp);
    let last = v.len().checked_sub(1)?;
    let pos = p / 100.0 * last as f64;
    let lo = pos.floor() as usize;
    let a = *v.get(lo)?;
    let b = *v.get((lo + 1).min(last))?;
    Some(a + (b - a) * (pos - lo as f64))
}

/// Speech, per 10 ms frame (D-736): above the voice's 95th percentile minus
/// `speech_below_p95_db`. `speech_mask_from` in `mix.py`.
pub fn speech_mask(voice: &[f32], cfg: &MixConfig) -> Vec<bool> {
    let env = env_db(voice, ms_samples(cfg.speech_frame_ms));
    let Some(p95) = percentile(&env, 95.0) else {
        return Vec::new();
    };
    let threshold = p95 - f64::from(cfg.speech_below_p95_db);
    env.iter().map(|&e| e > threshold).collect()
}

/// The duck's gain at every one of `n` samples, linear (D-736; `duck_gain`
/// in `mix.py`): gaps of at most `duck_hold_ms` bridged, the frame
/// `duck_lookahead_ms` ahead read too, a one-pole attack and release toward
/// `music_duck_db` under speech and 0 dB elsewhere, then interpolated from the
/// frames' starts to the samples (held after the last frame).
pub fn duck_gain(mask: &[bool], n: usize, cfg: &MixConfig) -> Vec<f32> {
    let frame_ms = cfg.speech_frame_ms.max(1);
    let mut m: Vec<bool> = mask.to_vec();
    let hold = (cfg.duck_hold_ms / frame_ms) as usize;
    let on: Vec<usize> = mask
        .iter()
        .enumerate()
        .filter_map(|(i, &s)| s.then_some(i))
        .collect();
    for (&a, &b) in on.iter().zip(on.iter().skip(1)) {
        if b - a > 1 && b - a <= hold {
            for s in m.iter_mut().take(b).skip(a) {
                *s = true;
            }
        }
    }
    let la = (cfg.duck_lookahead_ms / frame_ms) as usize;
    let ahead: Vec<bool> = m
        .iter()
        .enumerate()
        .map(|(i, &s)| s || m.get(i + la).copied().unwrap_or(false))
        .collect();
    let hop = f64::from(frame_ms) / 1_000.0;
    let ka = 1.0 - (-hop / (f64::from(cfg.duck_attack_ms) / 1_000.0)).exp();
    let kr = 1.0 - (-hop / (f64::from(cfg.duck_release_ms) / 1_000.0)).exp();
    let depth = f64::from(cfg.music_duck_db);
    let mut cur = 0.0_f64;
    let frames_db: Vec<f64> = ahead
        .iter()
        .map(|&s| {
            let t = if s { depth } else { 0.0 };
            cur += (t - cur) * if t < cur { ka } else { kr };
            cur
        })
        .collect();
    let per = ms_samples(frame_ms);
    (0..n)
        .map(|i| {
            let f = i / per;
            let db = match (frames_db.get(f), frames_db.get(f + 1)) {
                (Some(a), Some(b)) => a + (b - a) * (i % per) as f64 / per as f64,
                (Some(a), None) => *a,
                (None, Some(_) | None) => frames_db.last().copied().unwrap_or(0.0),
            };
            10_f64.powf(db / 20.0) as f32
        })
        .collect()
}

/// A second-order section, RBJ cookbook, Direct Form II transposed in `f64`
/// with zero initial state: `scipy.signal.lfilter` as `mix.py` calls it.
struct Biquad {
    b: [f64; 3],
    a: [f64; 2],
    z: [f64; 2],
}

impl Biquad {
    fn highpass(f0: f64, q: f64) -> Biquad {
        let w = std::f64::consts::TAU * f0 / f64::from(SAMPLE_RATE.get());
        let (sin, c) = w.sin_cos();
        let al = sin / (2.0 * q);
        let a0 = 1.0 + al;
        Biquad {
            b: [(1.0 + c) / 2.0 / a0, -(1.0 + c) / a0, (1.0 + c) / 2.0 / a0],
            a: [-2.0 * c / a0, (1.0 - al) / a0],
            z: [0.0; 2],
        }
    }

    fn peak(f0: f64, gain_db: f64, q: f64) -> Biquad {
        let a = 10_f64.powf(gain_db / 40.0);
        let w = std::f64::consts::TAU * f0 / f64::from(SAMPLE_RATE.get());
        let al = w.sin() / (2.0 * q);
        let c = w.cos();
        let a0 = 1.0 + al / a;
        Biquad {
            b: [(1.0 + al * a) / a0, -2.0 * c / a0, (1.0 - al * a) / a0],
            a: [-2.0 * c / a0, (1.0 - al / a) / a0],
            z: [0.0; 2],
        }
    }

    fn step(&mut self, x: f64) -> f64 {
        let [b0, b1, b2] = self.b;
        let [a1, a2] = self.a;
        let [z1, z2] = self.z;
        let y = b0 * x + z1;
        self.z = [b1 * x - a1 * y + z2, b2 * x - a2 * y];
        y
    }
}

/// The music's EQ (D-737): `music_hp_hz` high-pass, then `music_peak_db` at
/// `music_peak_hz` (Q `music_peak_q`), over the whole plane from rest.
pub fn music_eq(plane: &[f32], cfg: &MixConfig) -> Vec<f32> {
    let mut hp = Biquad::highpass(cfg.music_hp_hz, cfg.music_hp_q);
    let mut pk = Biquad::peak(cfg.music_peak_hz, cfg.music_peak_db, cfg.music_peak_q);
    plane
        .iter()
        .map(|&s| pk.step(hp.step(f64::from(s))) as f32)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(hz: f64, n: usize, a: f64) -> Vec<f32> {
        (0..n)
            .map(|i| ((std::f64::consts::TAU * hz * i as f64 / 48_000.0).sin() * a) as f32)
            .collect()
    }

    /// A 300 Hz tone in the speech spans (seconds), silence elsewhere.
    fn voice(len_s: f64, spans: &[(f64, f64)]) -> Vec<f32> {
        let n = (len_s * 48_000.0) as usize;
        let t = tone(300.0, n, 0.3);
        t.iter()
            .enumerate()
            .map(|(i, &s)| {
                let at = i as f64 / 48_000.0;
                if spans.iter().any(|&(a, b)| at >= a && at < b) {
                    s
                } else {
                    0.0
                }
            })
            .collect()
    }

    #[test]
    fn where_nobody_speaks_the_music_sits_at_the_pause_level() {
        let cfg = MixConfig::default();
        let v = voice(12.0, &[(0.0, 6.0)]);
        let music = [tone(220.0, 48_000 * 20, 0.2), tone(330.0, 48_000 * 20, 0.2)];
        let body = track_body_lufs([&music[0], &music[1]], Some(20.0), &cfg).unwrap_or(-70.0);
        let bed = MusicBed::Library {
            pcm: [&music[0], &music[1]],
            timing: TrackTiming {
                bpm: 120.0,
                first_downbeat_s: 0.0,
                natural_end_s: 20.0,
                body_lufs: body,
            },
        };
        let (_, stems) = mix_program_stems(&v, Some(bed), &[], &cfg).unwrap();
        let from = 48_000 * 8; // well after the release
        let to = 48_000 * 11;
        let m = stereo_integrated(&stems.music[0][from..to], &stems.music[1][from..to]).unwrap();
        let reference = integrated(&v).unwrap().get();
        let want = reference + cfg.music_pause_lu + stems.gain_db;
        assert!((m - want).abs() < 0.2, "music {m} want {want}");
    }

    /// QT12: under speech the music sits `music_duck_db` below its pause
    /// level: the duck's gain is in the mix, not only computed.
    #[test]
    fn under_speech_the_music_sits_at_the_duck_level() {
        let cfg = MixConfig::default();
        let v = voice(12.0, &[(0.0, 6.0)]);
        let music = [tone(220.0, 48_000 * 20, 0.2), tone(330.0, 48_000 * 20, 0.2)];
        let body = track_body_lufs([&music[0], &music[1]], Some(20.0), &cfg).unwrap_or(-70.0);
        let bed = MusicBed::Library {
            pcm: [&music[0], &music[1]],
            timing: TrackTiming {
                bpm: 120.0,
                first_downbeat_s: 0.0,
                natural_end_s: 20.0,
                body_lufs: body,
            },
        };
        let (_, stems) = mix_program_stems(&v, Some(bed), &[], &cfg).unwrap();
        let level = |from_s: usize, to_s: usize| {
            let (from, to) = (48_000 * from_s, 48_000 * to_s);
            stereo_integrated(&stems.music[0][from..to], &stems.music[1][from..to]).unwrap()
        };
        // Well after the fade in and the attack; well after the release.
        let (speech, pause) = (level(2, 5), level(8, 11));
        let duck = cfg.music_duck_db;
        assert!(duck < -3.0, "the duck is a clear step down: {duck}");
        let step = speech - pause;
        assert!((step - duck).abs() < 0.3, "speech {speech} pause {pause}");
    }
}
