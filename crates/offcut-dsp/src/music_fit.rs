//! The fit (v6.7 D-738, D-739): the music laid on the program so that it never
//! stops before the short does. A library track is fitted by whole bars, CP 0's
//! `arrange` ported: its own ending (`natural_end`) lands on the program's last
//! sample, with one whole-bar jump (fine-tuned ±40 ms) between 35% and 65% of
//! the short, under speech, at the best onset match, the start less than one
//! bar into the intro. When no jump fits, D-738's four steps in order: the wide
//! window without the speech condition; no jump (a short shorter than the
//! track); up to `MAX_BAR_JUMPS` whole-bar jumps back (a longer one); the loop
//! by time. Your own file is fitted by time. No time-stretch; the fit always
//! returns the program's length. Deterministic.

use std::f64::consts::{FRAC_PI_2, PI};

use crate::mix::{TrackTiming, apply_fades};
use crate::mix_config::{
    JUMP_MATCH_WINDOW_S, JUMP_START_PENALTY, JUMP_STEP_S, MixConfig, ms_samples,
};

const RATE: f64 = 48_000.0;
/// The onset envelope's frame, 10 ms (`onset_env` in CP 0's `audio.py`).
const ONSET_HOP: usize = 480;
/// The frame is read through a 512-point transform (zero-padded).
const FFT_LEN: usize = 512;

/// Which of D-738's steps (and D-739's) placed the music.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FitStep {
    /// One whole-bar jump in `JUMP_WINDOW`, under speech.
    Jump,
    /// Step 1: one jump in `JUMP_WINDOW_WIDE`, the speech condition dropped.
    Wide,
    /// Step 2: no jump; the track starts at the bar nearest `natural_end - length`.
    NoJump,
    /// Step 3: up to `MAX_BAR_JUMPS` whole-bar jumps back.
    JumpsBack,
    /// Step 4, and your own file when it is shorter than the short: a loop by
    /// time with equal-power cross-fades and the fade-out.
    Loop,
    /// Your own file, trimmed to the program with the fade-out.
    Trim,
}

/// One jump: at `at_s` on the program the track moves by `by_s` (negative: back).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Jump {
    pub at_s: f64,
    pub by_s: f64,
}

/// The music fitted to the program: two planes of its length, the step used,
/// where it starts in the track, its jumps, and where in the track the
/// program's last sample is (none for a loop).
#[derive(Clone, Debug, PartialEq)]
pub struct Fitted {
    pub planes: [Vec<f32>; 2],
    pub step: FitStep,
    pub start_s: f64,
    pub jumps: Vec<Jump>,
    pub end_in_track_s: Option<f64>,
}

/// One stretch of the track laid on the program: `len` samples of the track
/// from `track`, at `prog`, faded in (equal power) over its first `fade_in`
/// and out over its last `fade_out`.
#[derive(Clone, Copy, Debug)]
struct Piece {
    prog: usize,
    track: usize,
    len: usize,
    fade_in: usize,
    fade_out: usize,
}

/// A library track fitted to `length` samples (D-738). `track` is the track as
/// the mix uses it (after the EQ); `speech_mask` is the voice's, one value per
/// 10 ms frame.
pub fn fit_library(
    track: [&[f32]; 2],
    timing: &TrackTiming,
    length: usize,
    speech_mask: &[bool],
    cfg: &MixConfig,
) -> Fitted {
    let [l, r] = track;
    let file_s = l.len().min(r.len()) as f64 / RATE;
    let lend = timing.natural_end_s.min(file_s).max(0.0);
    let bar = 4.0 * 60.0 / timing.bpm;
    let m = length as f64 / RATE;
    if length == 0 || !(bar.is_finite() && bar > 0.0) || lend <= 0.0 {
        return looped(track, timing, length, cfg);
    }
    let ons = onset_env(l, r);
    let one = |window: (f64, f64), speech: bool| {
        best_jump(&ons, speech_mask, lend, m, bar, window, speech, cfg)
    };
    if let Some(j) = one(cfg.jump_window, true) {
        return one_jump(track, length, j, FitStep::Jump, cfg);
    }
    if let Some(j) = one(cfg.jump_window_wide, false) {
        return one_jump(track, length, j, FitStep::Wide, cfg);
    }
    let d = lend - m;
    if d >= 0.0 {
        return no_jump(track, timing, length, bar, lend, cfg);
    }
    jumps_back(track, &ons, speech_mask, lend, m, bar, length, cfg)
        .unwrap_or_else(|| looped(track, timing, length, cfg))
}

/// Your own file fitted to `length` samples (D-739): from its first sound (the
/// lead below `own_lead_dbfs` cut), trimmed with `own_fade_out_ms`; shorter
/// than the short, looped with `own_loop_xfade_ms` equal-power cross-fades.
pub fn fit_own(pcm: [&[f32]; 2], length: usize, cfg: &MixConfig) -> Fitted {
    let [l, r] = pcm;
    let floor = 10_f32.powf(cfg.own_lead_dbfs / 20.0);
    let lead = l
        .iter()
        .zip(r.iter())
        .position(|(a, b)| a.abs().max(b.abs()) >= floor)
        .unwrap_or(l.len().min(r.len()));
    let kept = l.len().min(r.len()).saturating_sub(lead);
    let (planes, step) = if kept >= length || kept == 0 {
        let p = render(pcm, &[piece(0, lead, length, 0, 0)], length);
        (p, FitStep::Trim)
    } else {
        let p = render(
            pcm,
            &loop_pieces(lead, kept, length, ms_samples(cfg.own_loop_xfade_ms)),
            length,
        );
        (p, FitStep::Loop)
    };
    let planes = planes.map(|mut p| {
        apply_fades(&mut p, 0, ms_samples(cfg.own_fade_out_ms));
        p
    });
    Fitted {
        planes,
        step,
        start_s: lead as f64 / RATE,
        jumps: Vec::new(),
        end_in_track_s: (step == FitStep::Trim).then_some((lead + length) as f64 / RATE),
    }
}

/// A jump found by the search: at `j` s on the program, by `dp` s, the track
/// started `s0` s in.
#[derive(Clone, Copy, Debug)]
struct Found {
    j: f64,
    dp: f64,
    s0: f64,
}

/// CP 0's search: one jump of a whole number of bars (fine-tuned) between
/// `window` shares of the short, at the best onset match, both ends at least
/// `jump_margin_s` from the track's start and end.
#[allow(clippy::too_many_arguments)]
fn best_jump(
    ons: &[f64],
    mask: &[bool],
    lend: f64,
    m: f64,
    bar: f64,
    window: (f64, f64),
    speech: bool,
    cfg: &MixConfig,
) -> Option<Found> {
    let d = lend - m;
    let k = (d / bar).floor();
    let fine = f64::from(cfg.jump_fine_ms) / 1_000.0;
    let step = f64::from(cfg.jump_fine_step_ms.max(1)) / 1_000.0;
    let steps = (fine / step).round() as i64;
    let cands: Vec<f64> = (-steps..=steps)
        .map(|i| k * bar + i as f64 * step)
        .collect();
    let (lo, hi) = (window.0 * m, window.1 * m);
    let count = ((hi - lo) / JUMP_STEP_S).ceil().max(0.0) as usize;
    let mut best: Option<(f64, Found)> = None;
    for i in 0..count {
        let j = lo + i as f64 * JUMP_STEP_S;
        if speech && !speaking(mask, j) {
            continue;
        }
        for &dp in &cands {
            let s0 = d - dp;
            if s0 < 0.0 {
                continue;
            }
            let (a, b) = (s0 + j, s0 + j + dp);
            if !inside(a, lend, cfg) || !inside(b, lend, cfg) {
                continue;
            }
            let Some(score) = match_score(ons, a, b) else {
                continue;
            };
            let score = score - JUMP_START_PENALTY * s0;
            if best.is_none_or(|(s, _)| score > s) {
                best = Some((score, Found { j, dp, s0 }));
            }
        }
    }
    best.map(|(_, f)| f)
}

fn inside(t: f64, lend: f64, cfg: &MixConfig) -> bool {
    t >= cfg.jump_margin_s && t <= lend - cfg.jump_margin_s
}

/// The voice speaks in the 10 ms frame at `t` s (the last frame past the end;
/// no frame at all reads as silence).
fn speaking(mask: &[bool], t: f64) -> bool {
    let f = (t * 100.0).max(0.0) as usize;
    mask.get(f.min(mask.len().saturating_sub(1)))
        .copied()
        .unwrap_or(false)
}

/// How alike the music is around `a` and `b`: the mean product of the onset
/// envelopes over `JUMP_MATCH_WINDOW_S` either side, read at the two times
/// themselves (linear between frames, where CP 0 read whole frames, so a jump
/// of whole bars at the exact tempo matches best). `None` when a window
/// leaves the track.
fn match_score(ons: &[f64], a: f64, b: f64) -> Option<f64> {
    let w = (JUMP_MATCH_WINDOW_S * 100.0).round() as i64;
    let (pa, pb) = (a * 100.0, b * 100.0);
    let mut sum = 0.0;
    for m in -w..w {
        sum += at_frame(ons, pa + m as f64)? * at_frame(ons, pb + m as f64)?;
    }
    Some(sum / (2 * w) as f64)
}

/// The envelope at a fractional frame, linear between its two frames.
fn at_frame(ons: &[f64], p: f64) -> Option<f64> {
    if p < 0.0 {
        return None;
    }
    let i = p.floor() as usize;
    let f = p - p.floor();
    let x = ons.get(i)?;
    let y = ons.get(i + 1)?;
    Some(x + (y - x) * f)
}

fn one_jump(track: [&[f32]; 2], n: usize, f: Found, step: FitStep, cfg: &MixConfig) -> Fitted {
    let t0 = (f.s0 * RATE) as usize;
    let p1 = (f.j * RATE) as usize;
    let t1 = ((f.s0 + f.j + f.dp) * RATE) as usize;
    let planes = seamed(track, t0, &[(p1, t1)], n, cfg);
    Fitted {
        planes,
        step,
        start_s: f.s0,
        jumps: vec![Jump {
            at_s: f.j,
            by_s: f.dp,
        }],
        end_in_track_s: Some((t1 + n - p1) as f64 / RATE),
    }
}

/// Step 2: no jump. The start is the last bar (from the first downbeat) at or
/// before `natural_end - length`, so the track's own ending comes with the
/// program's last sample or less than a bar after it, never before it
/// (D-738: the music never stops before the short does), and kept so the
/// file does not run out either.
///
/// V6.7 QT9: the start was the bar *nearest* `natural_end - length`. Half the
/// time that bar is the later one, the program then ran past the track's
/// ending, and a short program ended on up to half a bar of silence.
/// A start that lands on a bar to within this share of one is that bar (the
/// division's rounding must not send it a whole bar back).
const NO_JUMP_BAR_EPS: f64 = 1e-9;

fn no_jump(
    track: [&[f32]; 2],
    timing: &TrackTiming,
    n: usize,
    bar: f64,
    lend: f64,
    cfg: &MixConfig,
) -> Fitted {
    let [l, r] = track;
    let file = l.len().min(r.len());
    let target = lend - n as f64 / RATE;
    let first = timing.first_downbeat_s.max(0.0);
    let mut i = ((target - first) / bar + NO_JUMP_BAR_EPS).floor();
    // The bar before, when the nearest one is too late for the file.
    while i > 0.0 && ((first + i * bar) * RATE) as usize + n > file {
        i -= 1.0;
    }
    let start = (first + i * bar).max(0.0);
    let t0 = (start * RATE) as usize;
    let planes = seamed(track, t0, &[], n, cfg);
    Fitted {
        planes,
        step: FitStep::NoJump,
        start_s: start,
        jumps: Vec::new(),
        end_in_track_s: Some((t0 + n) as f64 / RATE),
    }
}

/// Step 3: whole-bar jumps back, as few as fit (at most `max_bar_jumps`), each
/// centred in the track and moved, together with its two ends, to a frame
/// where the voice speaks where it can be, at the best onset match. The start
/// is under one bar into the intro and the ending lands on the last sample.
#[allow(clippy::too_many_arguments)]
fn jumps_back(
    track: [&[f32]; 2],
    ons: &[f64],
    mask: &[bool],
    lend: f64,
    m: f64,
    bar: f64,
    n: usize,
    cfg: &MixConfig,
) -> Option<Fitted> {
    let d = lend - m;
    let total = (-d / bar).ceil() as usize;
    let per = ((lend - 2.0 * cfg.jump_margin_s) / bar).floor();
    if per < 1.0 || total == 0 {
        return None;
    }
    let per = per as usize;
    let count = total.div_ceil(per);
    if count > cfg.max_bar_jumps {
        return None;
    }
    let s0 = d + total as f64 * bar;
    // Near-equal shares of the bars, the larger first.
    let ks: Vec<usize> = (0..count)
        .map(|i| total / count + usize::from(i < total % count))
        .collect();
    // Centred: from (L + k bar) / 2 back to (L - k bar) / 2.
    let nominal: Vec<(f64, f64)> = ks
        .iter()
        .map(|&k| {
            let back = k as f64 * bar;
            ((lend + back) / 2.0, (lend - back) / 2.0)
        })
        .collect();
    // The program's stretches between jumps, nominal: T0, T1, ..., Tcount.
    let mut spans = Vec::with_capacity(count + 1);
    let mut from = s0;
    for &(a, b) in &nominal {
        spans.push(a - from);
        from = b;
    }
    spans.push(lend - from);

    let mut jumps = Vec::with_capacity(count);
    let mut seams = Vec::with_capacity(count);
    let mut prev_b = s0;
    let mut at = 0.0_f64;
    for (i, &(a, b)) in nominal.iter().enumerate() {
        let room = spans
            .get(i)
            .zip(spans.get(i + 1))
            .map_or(0.0, |(x, y)| (x.min(*y) / 2.0 - 1.0).max(0.0));
        let base_at = at + (a - prev_b);
        let delta = best_shift(ons, mask, a, b, base_at, room, lend, cfg);
        let (a, b) = (a + delta, b + delta);
        at += a - prev_b;
        jumps.push(Jump {
            at_s: at,
            by_s: b - a,
        });
        seams.push(((at * RATE) as usize, (b * RATE) as usize));
        prev_b = b;
    }
    let t0 = (s0 * RATE) as usize;
    let planes = seamed(track, t0, &seams, n, cfg);
    let end = seams
        .last()
        .map_or(t0 + n, |&(p, t)| t + n.saturating_sub(p));
    Some(Fitted {
        planes,
        step: FitStep::JumpsBack,
        start_s: s0,
        jumps,
        end_in_track_s: Some(end as f64 / RATE),
    })
}

/// The shift, within `room` s either way in `JUMP_STEP_S` steps, that puts a
/// jump from `a` to `b` (nominally at `at` s on the program) where the voice
/// speaks, at the best onset match; with no such place, the best match; with
/// no valid place, none.
#[allow(clippy::too_many_arguments)]
fn best_shift(
    ons: &[f64],
    mask: &[bool],
    a: f64,
    b: f64,
    at: f64,
    room: f64,
    lend: f64,
    cfg: &MixConfig,
) -> f64 {
    let steps = (room / JUMP_STEP_S).floor() as i64;
    let mut best: Option<(bool, f64, f64)> = None;
    for i in -steps..=steps {
        let delta = i as f64 * JUMP_STEP_S;
        let (x, y) = (a + delta, b + delta);
        if !inside(x, lend, cfg) || !inside(y, lend, cfg) {
            continue;
        }
        let Some(score) = match_score(ons, x, y) else {
            continue;
        };
        let speech = speaking(mask, at + delta);
        let better = best.is_none_or(|(s, sc, _)| (speech && !s) || (speech == s && score > sc));
        if better {
            best = Some((speech, score, delta));
        }
    }
    best.map_or(0.0, |(_, _, delta)| delta)
}

/// Step 4: the track from its first downbeat to its natural end, looped by
/// time with `own_loop_xfade_ms` equal-power cross-fades, the fade-in and the
/// `own_fade_out_ms` fade-out on the last sample.
fn looped(track: [&[f32]; 2], timing: &TrackTiming, n: usize, cfg: &MixConfig) -> Fitted {
    let [l, r] = track;
    let file = l.len().min(r.len());
    let start = ((timing.first_downbeat_s.max(0.0) * RATE) as usize).min(file);
    let end = ((timing.natural_end_s.max(0.0) * RATE) as usize).clamp(start, file);
    let len = if end > start {
        end - start
    } else {
        file - start
    };
    let pieces = loop_pieces(start, len, n, ms_samples(cfg.own_loop_xfade_ms));
    let planes = render(track, &pieces, n).map(|mut p| {
        apply_fades(
            &mut p,
            ms_samples(cfg.music_fade_in_ms),
            ms_samples(cfg.own_fade_out_ms),
        );
        p
    });
    Fitted {
        planes,
        step: FitStep::Loop,
        start_s: start as f64 / RATE,
        jumps: Vec::new(),
        end_in_track_s: None,
    }
}

/// The repeats of `len` samples from `start` covering `n`, each overlapping the
/// one before by `xfade` (at most half the stretch).
fn loop_pieces(start: usize, len: usize, n: usize, xfade: usize) -> Vec<Piece> {
    let x = xfade.min(len / 2);
    let hop = (len - x).max(1);
    let mut pieces = Vec::new();
    let mut prog = 0;
    while prog < n && len > 0 {
        let last = prog + len >= n;
        pieces.push(piece(
            prog,
            start,
            len.min(n - prog),
            if prog > 0 { x } else { 0 },
            if last { 0 } else { x },
        ));
        if last {
            break;
        }
        prog += hop;
    }
    pieces
}

const fn piece(prog: usize, track: usize, len: usize, fade_in: usize, fade_out: usize) -> Piece {
    Piece {
        prog,
        track,
        len,
        fade_in,
        fade_out,
    }
}

/// The track from `t0`, then at each `(p, t)` the program at sample `p` moves
/// to the track's sample `t` through a `seam_xfade_ms` equal-power cross-fade
/// centred on `p` (CP 0's seam); then the fade-in and the end fade.
fn seamed(
    track: [&[f32]; 2],
    t0: usize,
    seams: &[(usize, usize)],
    n: usize,
    cfg: &MixConfig,
) -> [Vec<f32>; 2] {
    let x = ms_samples(cfg.seam_xfade_ms);
    let h = x / 2;
    let mut pieces = Vec::with_capacity(seams.len() + 1);
    let mut cur = (0_usize, t0, 0_usize); // program start, track start, fade-in
    for &(p, t) in seams {
        let (cp, ct, cf) = cur;
        pieces.push(piece(cp, ct, (p + h).saturating_sub(cp), cf, x));
        cur = (p.saturating_sub(h), t.saturating_sub(h), x);
    }
    let (cp, ct, cf) = cur;
    pieces.push(piece(cp, ct, n.saturating_sub(cp), cf, 0));
    render(track, &pieces, n).map(|mut p| {
        apply_fades(
            &mut p,
            ms_samples(cfg.music_fade_in_ms),
            ms_samples(cfg.music_end_fade_ms),
        );
        p
    })
}

/// The pieces summed into two planes of `n` samples; a piece that runs past
/// the track or the program is cut there.
fn render(track: [&[f32]; 2], pieces: &[Piece], n: usize) -> [Vec<f32>; 2] {
    track.map(|plane| {
        let mut out = vec![0.0_f32; n];
        for p in pieces {
            let fi = p.fade_in.min(p.len);
            let fo = p.fade_out.min(p.len);
            let src = plane.iter().skip(p.track);
            for (k, (o, s)) in out.iter_mut().skip(p.prog).take(p.len).zip(src).enumerate() {
                let mut w = 1.0_f64;
                if k < fi {
                    w *= (FRAC_PI_2 * k as f64 / (fi.max(2) - 1) as f64).sin();
                }
                if k + fo >= p.len && fo > 0 {
                    let i = k + fo - p.len;
                    w *= (FRAC_PI_2 * i as f64 / (fo.max(2) - 1) as f64).cos();
                }
                *o = (f64::from(*o) + f64::from(*s) * w) as f32;
            }
        }
        out
    })
}

/// `onset_env` of CP 0's `audio.py`: spectral flux of the mono mix in 10 ms
/// frames (Hann window, log magnitude, positive differences summed), the first
/// frame 0, then normalised to zero mean and unit deviation. The frame is
/// zero-padded to a 512-point transform.
pub fn onset_env(left: &[f32], right: &[f32]) -> Vec<f64> {
    let hann: Vec<f64> = (0..ONSET_HOP)
        .map(|i| 0.5 - 0.5 * (2.0 * PI * i as f64 / (ONSET_HOP - 1) as f64).cos())
        .collect();
    let fft = Fft::new(FFT_LEN);
    let mut prev: Option<Vec<f64>> = None;
    let mut flux = Vec::with_capacity(left.len() / ONSET_HOP);
    let mut buf = vec![(0.0_f64, 0.0_f64); FFT_LEN];
    for (fl, fr) in left
        .as_chunks::<ONSET_HOP>()
        .0
        .iter()
        .zip(right.as_chunks::<ONSET_HOP>().0.iter())
    {
        for (slot, ((a, b), w)) in buf.iter_mut().zip(fl.iter().zip(fr).zip(&hann)) {
            *slot = ((f64::from(*a) + f64::from(*b)) / 2.0 * w, 0.0);
        }
        for slot in buf.iter_mut().skip(ONSET_HOP) {
            *slot = (0.0, 0.0);
        }
        fft.run(&mut buf);
        let spec: Vec<f64> = buf
            .iter()
            .take(FFT_LEN / 2 + 1)
            .map(|(re, im)| (re * re + im * im).sqrt().ln_1p())
            .collect();
        let f = prev.as_ref().map_or(0.0, |p| {
            spec.iter().zip(p).map(|(s, q)| (s - q).max(0.0)).sum()
        });
        flux.push(f);
        prev = Some(spec);
    }
    let len = flux.len().max(1) as f64;
    let mean = flux.iter().sum::<f64>() / len;
    let sd = (flux.iter().map(|f| (f - mean) * (f - mean)).sum::<f64>() / len).sqrt();
    flux.iter().map(|f| (f - mean) / (sd + 1e-9)).collect()
}

/// A radix-2 complex FFT, in place, of a fixed power-of-two length (also `bed.rs`').
pub(crate) struct Fft {
    len: usize,
    twiddles: Vec<(f64, f64)>,
}

impl Fft {
    pub(crate) fn new(len: usize) -> Fft {
        let twiddles = (0..len / 2)
            .map(|k| {
                let a = -2.0 * PI * k as f64 / len as f64;
                (a.cos(), a.sin())
            })
            .collect();
        Fft { len, twiddles }
    }

    pub(crate) fn run(&self, buf: &mut [(f64, f64)]) {
        let n = self.len.min(buf.len());
        let bits = n.trailing_zeros();
        if n < 2 || bits == 0 {
            return;
        }
        for i in 0..n {
            let j = i.reverse_bits() >> (usize::BITS - bits);
            if j > i {
                buf.swap(i, j);
            }
        }
        let mut size = 2;
        while size <= n {
            let stride = n / size;
            for chunk in buf.chunks_exact_mut(size) {
                let (lo, hi) = chunk.split_at_mut(size / 2);
                for ((a, b), w) in lo
                    .iter_mut()
                    .zip(hi.iter_mut())
                    .zip(self.twiddles.iter().step_by(stride))
                {
                    let t = (b.0 * w.0 - b.1 * w.1, b.0 * w.1 + b.1 * w.0);
                    *b = (a.0 - t.0, a.1 - t.1);
                    *a = (a.0 + t.0, a.1 + t.1);
                }
            }
            size *= 2;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_fft_matches_a_plain_dft() {
        let x: Vec<(f64, f64)> = (0..16).map(|i| ((i as f64 * 0.7).sin(), 0.0)).collect();
        let mut y = x.clone();
        Fft::new(16).run(&mut y);
        for (k, got) in y.iter().enumerate() {
            let want = x.iter().enumerate().fold((0.0, 0.0), |acc, (i, v)| {
                let a = -2.0 * PI * (k * i) as f64 / 16.0;
                (acc.0 + v.0 * a.cos(), acc.1 + v.0 * a.sin())
            });
            assert!((got.0 - want.0).abs() < 1e-9 && (got.1 - want.1).abs() < 1e-9);
        }
    }

    #[test]
    fn a_loop_covers_the_program_with_overlaps() {
        let p = loop_pieces(100, 1_000, 2_500, 200);
        let covered: usize = p.iter().map(|x| x.len).sum::<usize>() - 200 * (p.len() - 1);
        assert_eq!(covered, 2_500);
        assert_eq!(p.first().map(|x| x.fade_in), Some(0));
        assert_eq!(p.last().map(|x| x.fade_out), Some(0));
    }
}
