//! V6.7 (v6.7implementation D-763, F-6; plan §8's bed detector): whether a
//! clip's source already has music under the voice.
//!
//! `bed_of` reads the source's decoded sound, before the voice chain (the
//! denoiser removes much of a bed), in the gaps of the voice of at least
//! 200 ms. The recogniser's word times are coarse (TE-51: its words cover
//! 88 s of every 90), so the gaps are found on the **cleaned** voice (the
//! chain's output, which keeps the speech and drops the rest): runs of
//! frames where it is at least `VOICE_GONE_DB` under its speech, less a frame
//! at each end; the words give the speech's level (P350). A gap holds a bed
//! when those frames' level is within `BED_NEAR_DB` of the speech's and their
//! sound is tonal: the spectral flatness of their mean power spectrum (100 Hz
//! to 8 kHz) under `BED_FLATNESS`. A quiet room is far below the speech; a
//! fan or street noise is near but flat. The source is `Music` when at least
//! `BED_SHARE` of its read gaps hold a bed, and `Quiet` otherwise, or with
//! fewer than `BED_MIN_GAPS` gaps to read (too little to tell: music is
//! added, as for any clip). The thresholds are TE-51's.

use offcut_types::{Hz, SoundBed};

use crate::music_fit::Fft;
use crate::resample::resample_mono;
use crate::{ChainConfig, Flow, run_chain};

const RATE: f64 = 48_000.0;
/// The shortest gap between two words that is read (D-763).
pub const BED_GAP_MIN_MS: u32 = 200;
/// A frame of a gap is read when the cleaned voice is this far under its speech (TE-51).
pub const VOICE_GONE_DB: f64 = 30.0;
/// A gap's level within this many dB of the speech's (plan §8; TE-51's strict setting).
pub const BED_NEAR_DB: f64 = 27.0;
/// The share of read gaps that must hold a bed (plan §8; TE-51).
pub const BED_SHARE: f64 = 0.5;
/// The flatness under which a gap's sound is tonal (plan §8; TE-51's strict setting).
pub const BED_FLATNESS: f64 = 0.06;
/// Fewer read gaps than this: `Quiet` (too little to tell; TE-51's strict setting).
pub const BED_MIN_GAPS: usize = 8;
/// The spectrum's frame: 2048 samples (42.7 ms), Hann-windowed, without overlap.
pub const BED_FRAME: usize = 2048;
/// The band the flatness is read on, in Hz: above the hum, below the hiss.
const BAND_LO_HZ: f64 = 100.0;
const BAND_HI_HZ: f64 = 8_000.0;
/// The floor under a power, so that digital silence has a level and a flatness.
const POWER_FLOOR: f64 = 1e-12;

/// One read gap: its voice-free frames' level against the speech's (dB), and their flatness.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BedGap {
    pub near_db: f64,
    pub flatness: f64,
    /// Its frames read.
    pub frames: usize,
}

/// What `bed_of` read, for TE-51's table.
#[derive(Clone, Debug, PartialEq)]
pub struct BedReading {
    /// The source's speech level, dB (mean power over the words).
    pub speech_db: f64,
    /// The gaps read (those with a voice-free frame).
    pub gaps: Vec<BedGap>,
    /// The gaps that hold a bed.
    pub bed_gaps: usize,
    /// What the source is.
    pub bed: SoundBed,
}

/// Whether the source `pcm48` (mono, 48 kHz, before the chain) has music
/// under the voice whose words are `words` (`(start, end)` in ms); `clean48`
/// is the chain's output of the same sound (as long, INV-10).
pub fn bed_of(pcm48: &[f32], clean48: &[f32], words: &[(u32, u32)]) -> SoundBed {
    bed_reading(pcm48, clean48, words).bed
}

/// `bed_of` with what it read.
pub fn bed_reading(pcm48: &[f32], clean48: &[f32], words: &[(u32, u32)]) -> BedReading {
    let speech_db = power_db(mean_power(
        words.iter().filter_map(|&(s, e)| span(pcm48, s, e)),
    ));
    let clean_db = power_db(mean_power(
        words.iter().filter_map(|&(s, e)| span(clean48, s, e)),
    ));
    let fft = Fft::new(BED_FRAME);
    let hann: Vec<f64> = (0..BED_FRAME)
        .map(|i| 0.5 - 0.5 * (2.0 * std::f64::consts::PI * i as f64 / (BED_FRAME - 1) as f64).cos())
        .collect();
    // The voice-free frames: the cleaned voice at least VOICE_GONE_DB under its speech.
    let free: Vec<bool> = clean48
        .as_chunks::<BED_FRAME>()
        .0
        .iter()
        .map(|c| power_db(mean_power(std::iter::once(c.as_slice()))) < clean_db - VOICE_GONE_DB)
        .collect();
    let frames: Vec<&[f32]> = pcm48
        .as_chunks::<BED_FRAME>()
        .0
        .iter()
        .map(<[f32; BED_FRAME]>::as_slice)
        .collect();
    // The gaps: runs of voice-free frames of at least BED_GAP_MIN_MS, less a frame at each end.
    let min_run = (f64::from(BED_GAP_MIN_MS) / 1000.0 * RATE / BED_FRAME as f64).ceil() as usize;
    let mut runs: Vec<(usize, usize)> = Vec::new();
    let mut open: Option<usize> = None;
    for (i, f) in free.iter().chain(std::iter::once(&false)).enumerate() {
        match (open, *f) {
            (None, true) => open = Some(i),
            (Some(a), false) => {
                if i - a >= min_run {
                    runs.push((a + 1, i - 1));
                }
                open = None;
            }
            _ => {}
        }
    }
    let gaps: Vec<BedGap> = runs
        .into_iter()
        .filter_map(|(a, b)| {
            let read: Vec<&[f32]> = frames.get(a..b)?.to_vec();
            (!read.is_empty()).then(|| BedGap {
                near_db: power_db(mean_power(read.iter().copied())) - speech_db,
                flatness: flatness(&read, &fft, &hann),
                frames: read.len(),
            })
        })
        .collect();
    let bed_gaps = gaps
        .iter()
        .filter(|g| g.near_db >= -BED_NEAR_DB && g.flatness < BED_FLATNESS)
        .count();
    let music = gaps.len() >= BED_MIN_GAPS && bed_gaps as f64 >= BED_SHARE * gaps.len() as f64;
    BedReading {
        speech_db,
        gaps,
        bed_gaps,
        bed: if music {
            SoundBed::Music
        } else {
            SoundBed::Quiet
        },
    }
}

// --- V6.7 (P354a, CP 1 Q9, D-763): the bed read once on the whole source ---
//
// A long source's shorts are dense: a 41 s short holds fewer than
// `BED_MIN_GAPS` voice-free runs, so it read `Quiet` although its source has
// music throughout (`two-80lpa`, CP 1). The source is read once instead, on
// TE-51's set-up: three 90 s windows (at 20, 50 and 80 % of it) of the sound
// the source keeps on disk (`pcm16.f32`, mono 16 kHz), each brought to
// 48 kHz and cleaned by the chain as a clip is, read by `bed_reading`; their
// gaps are pooled and judged as one sound, with `BED_MIN_GAPS` and a share of
// their own, `SOURCE_BED_SHARE` (P354c). Every short of the source takes that
// reading.
//
// Why not the clip's `BED_SHARE` (0.5): three windows of a talk without music
// read up to half their gaps as bed (`us-f1NNmiz547U`, CP 0's: 12 of 28 from
// ffmpeg's decode, 16 of 32 from the browser's), so at 0.5 the verdict turns
// on a gap or two. TE-51's sources read so: those without music 0.00 to 0.47
// (0.50 in the browser), those with it 0.81 (`two-80lpa`) and 1.00. The
// source's share sits between, on the side of precision (B4's pre-flight
// answer: a high-precision threshold that catches `two-80lpa`).

/// A long source's share of bed gaps for `Music` (TE-51, P354c).
pub const SOURCE_BED_SHARE: f64 = 0.65;

/// Where a long source's bed is read: the windows at these shares of it (TE-51's set-up).
pub const SOURCE_BED_AT: [f64; 3] = [0.2, 0.5, 0.8];

/// The windows of a source of `window_count` windows that `source_bed` reads:
/// those at `SOURCE_BED_AT`, each once, in order.
pub fn source_bed_windows(window_count: u32) -> Vec<u32> {
    let mut at: Vec<u32> = Vec::new();
    for share in SOURCE_BED_AT {
        let k = (share * f64::from(window_count)).floor() as u32;
        if k < window_count && !at.contains(&k) {
            at.push(k);
        }
    }
    at
}

/// The source's bed from its windows: each `(pcm16, words)` is mono 16 kHz
/// with its words' `(start, end)` in ms from the window's start, read by
/// `source_bed_window`; the gaps of all are judged together
/// (`source_bed_verdict`). A window the chain refuses (empty, not finite)
/// adds no gap.
pub fn source_bed(windows: &[SourceWindow<'_>]) -> SourceBedReading {
    let mut reading = SourceBedReading {
        windows: 0,
        gaps: 0,
        bed_gaps: 0,
        bed: SoundBed::Quiet,
    };
    for (pcm16, words) in windows {
        if let Some((gaps, bed_gaps)) = source_bed_window(pcm16, words) {
            reading.windows += 1;
            reading.gaps += gaps;
            reading.bed_gaps += bed_gaps;
        }
    }
    reading.bed = source_bed_verdict(reading.gaps, reading.bed_gaps);
    reading
}

/// One window of a source (`pcm16`, mono 16 kHz, its words from its start):
/// brought to 48 kHz, cleaned by the chain (`run_chain`, the default config),
/// read by `bed_reading`: its gaps and those holding a bed. `None` when the
/// chain refuses it (empty, not finite).
pub fn source_bed_window(pcm16: &[f32], words: &[(u32, u32)]) -> Option<(usize, usize)> {
    let pcm48 = resample_mono(pcm16, Hz::new(16_000), Hz::new(48_000));
    let clean = run_chain(&pcm48, &ChainConfig::default(), &mut |_| Flow::Continue).ok()??;
    let r = bed_reading(&pcm48, &clean.samples, words);
    Some((r.gaps.len(), r.bed_gaps))
}

/// The source's gaps judged together, by the rule of one sound: `Music` when
/// there are at least `BED_MIN_GAPS` and `SOURCE_BED_SHARE` of them hold a bed.
pub fn source_bed_verdict(gaps: usize, bed_gaps: usize) -> SoundBed {
    if gaps >= BED_MIN_GAPS && bed_gaps as f64 >= SOURCE_BED_SHARE * gaps as f64 {
        SoundBed::Music
    } else {
        SoundBed::Quiet
    }
}

/// `source_bed` on windows already at 48 kHz with their cleaned voice
/// (`(pcm48, clean48, words)`): each read by `bed_reading`, their gaps judged
/// together (`source_bed_verdict`).
pub fn source_bed_read(windows: &[CleanedWindow<'_>]) -> SourceBedReading {
    let (mut gaps, mut bed_gaps) = (0, 0);
    for (pcm48, clean48, words) in windows {
        let r = bed_reading(pcm48, clean48, words);
        gaps += r.gaps.len();
        bed_gaps += r.bed_gaps;
    }
    SourceBedReading {
        windows: windows.len(),
        gaps,
        bed_gaps,
        bed: source_bed_verdict(gaps, bed_gaps),
    }
}

/// A window of a source as it is kept: its mono 16 kHz sound and its words' `(start, end)` ms from its start.
pub type SourceWindow<'a> = (&'a [f32], Vec<(u32, u32)>);

/// A window at 48 kHz with its cleaned voice and its words: `(pcm48, clean48, words)`.
pub type CleanedWindow<'a> = (&'a [f32], &'a [f32], &'a [(u32, u32)]);

/// What `source_bed` read: the windows the chain cleaned, their gaps pooled.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SourceBedReading {
    pub windows: usize,
    pub gaps: usize,
    pub bed_gaps: usize,
    pub bed: SoundBed,
}

/// The samples of `[start, end)` ms, if any lie in `pcm`.
fn span(pcm: &[f32], start_ms: u32, end_ms: u32) -> Option<&[f32]> {
    let at = |ms: u32| ((f64::from(ms) * RATE / 1000.0) as usize).min(pcm.len());
    let (a, b) = (at(start_ms), at(end_ms));
    (b > a).then(|| pcm.get(a..b)).flatten()
}

/// The mean power of `spans` together (0 for none).
fn mean_power<'a>(spans: impl Iterator<Item = &'a [f32]>) -> f64 {
    let (sum, n) = spans.fold((0.0_f64, 0_usize), |(sum, n), s| {
        (
            sum + s.iter().map(|x| f64::from(*x) * f64::from(*x)).sum::<f64>(),
            n + s.len(),
        )
    });
    if n == 0 { 0.0 } else { sum / n as f64 }
}

fn power_db(power: f64) -> f64 {
    10.0 * power.max(POWER_FLOOR).log10()
}

/// The spectral flatness (geometric over arithmetic mean) of `frames`' mean
/// power spectrum over the band, each Hann-windowed: near 1 for noise, near
/// 0 for a few steady tones.
fn flatness(frames: &[&[f32]], fft: &Fft, hann: &[f64]) -> f64 {
    let lo = (BAND_LO_HZ * BED_FRAME as f64 / RATE).ceil() as usize;
    let hi = (BAND_HI_HZ * BED_FRAME as f64 / RATE).floor() as usize;
    let mut mean = vec![0.0_f64; hi.saturating_sub(lo) + 1];
    let mut buf = vec![(0.0_f64, 0.0_f64); BED_FRAME];
    for frame in frames {
        for (slot, (x, w)) in buf.iter_mut().zip(frame.iter().zip(hann)) {
            *slot = (f64::from(*x) * w, 0.0);
        }
        fft.run(&mut buf);
        for (m, (re, im)) in mean.iter_mut().zip(buf.iter().skip(lo)) {
            *m += re * re + im * im;
        }
    }
    let bins = mean.len() as f64;
    let arith = mean.iter().sum::<f64>() / bins;
    if frames.is_empty() || arith <= POWER_FLOOR {
        return 1.0;
    }
    let geo = (mean.iter().map(|p| p.max(POWER_FLOOR).ln()).sum::<f64>() / bins).exp();
    geo / arith
}
