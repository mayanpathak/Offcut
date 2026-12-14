//! TE-53 (v6.7 P341, plan §16, M4 line 1): every library track as the page
//! decodes it (Chrome's `decodeAudioData` at 48 kHz through `decode.ts`, saved
//! by the kit's scratch page on `dist-sound`'s origin) fitted by the product's
//! `fit_library` at 3, 8, 20, 45, 90, 95 and 120 s, with the manifest's timing
//! (`web/src/config/sound/library-v1.json`). Every jump is a whole number of
//! bars at the track's bpm within 10 ms (|Dp − k·bar| ≤ 10 ms); the step used,
//! the start, each jump and its seam's beat phase (CP 0's `verify.py`, reported
//! only) are written to `<dir>/fit.json` and printed.
//!
//! Not part of the suite: `#[ignore]`, reading the decoded PCM outside the
//! repository (`<id>.f32`, interleaved stereo f32le). Run with
//! `OFFCUT_TE53_DIR=<kit>/te53 cargo test -p offcut-dsp --test te53_fit --
//! --ignored --nocapture`.

use std::path::{Path, PathBuf};

use offcut_dsp::mix::{music_eq, speech_mask};
use offcut_dsp::music_fit::onset_env;
use offcut_dsp::{Fitted, MixConfig, TrackTiming, fit_library};
use serde_json::{Value, json};

const RATE: f64 = 48_000.0;
/// The shorts' lengths TE-53 fits each track to, in seconds.
const LENGTHS_S: [f64; 7] = [3.0, 8.0, 20.0, 45.0, 90.0, 95.0, 120.0];
/// TE-53's bound on a jump's distance from whole bars.
const WHOLE_BARS_S: f64 = 0.010;
/// The fit's fine-tune moves a jump by whole 10 ms steps from k·bar, so a
/// jump exactly on the bound reads 10 ms plus the float's rounding: this much.
const FLOAT_EPS_S: f64 = 1e-9;
/// A voice's rhythm for the speech mask: speech then a pause, in 10 ms frames.
const SPEECH_FRAMES: usize = 260;
const PAUSE_FRAMES: usize = 40;

fn manifest() -> Result<Value, String> {
    let path =
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../../web/src/config/sound/library-v1.json");
    let text = std::fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    serde_json::from_str(&text).map_err(|e| format!("library-v1.json: {e}"))
}

fn num(v: &Value, path: &[&str]) -> Result<f64, String> {
    let mut at = v;
    for key in path {
        at = &at[*key];
    }
    at.as_f64().ok_or_else(|| format!("{path:?} is a number"))
}

/// `<dir>/<id>.f32` as two planes.
fn planes(dir: &Path, id: &str) -> Result<[Vec<f32>; 2], String> {
    let path = dir.join(format!("{id}.f32"));
    let bytes = std::fs::read(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    let samples: Vec<f32> = bytes
        .as_chunks::<4>()
        .0
        .iter()
        .map(|b| f32::from_le_bytes(*b))
        .collect();
    let left = samples.iter().step_by(2).copied().collect();
    let right = samples.iter().skip(1).step_by(2).copied().collect();
    Ok([left, right])
}

/// A voice of `n` samples whose speech follows `SPEECH_FRAMES` / `PAUSE_FRAMES`,
/// for the product's own `speech_mask`.
fn voice(n: usize) -> Vec<f32> {
    let frame = (RATE / 100.0) as usize;
    (0..n)
        .map(|i| {
            let f = i / frame;
            let speaking = f % (SPEECH_FRAMES + PAUSE_FRAMES) < SPEECH_FRAMES;
            if speaking {
                0.3 * ((i as f64) * 2.0 * std::f64::consts::PI * 180.0 / RATE).sin() as f32
            } else {
                0.0
            }
        })
        .collect()
}

/// The distance of `by` from the nearest whole number of bars.
fn whole_bars(by: f64, bar: f64) -> f64 {
    (by - (by / bar).round() * bar).abs()
}

/// CP 0's `beat_phase`: the phase (frames) of a pulse train of `period` frames
/// best matching the onsets in `[a, b)`.
fn beat_phase(ons: &[f64], period: f64, a: usize, b: usize) -> f64 {
    let seg = ons
        .get(a.min(ons.len())..b.min(ons.len()))
        .unwrap_or_default();
    let mut best = (0.0, f64::NEG_INFINITY);
    let mut ph = 0.0;
    while ph < period {
        let mut sum = 0.0;
        let mut count = 0.0;
        let mut t = ph;
        while let Some(v) = seg.get(t as usize) {
            sum += v;
            count += 1.0;
            t += period;
        }
        let mean = if count > 0.0 { sum / count } else { 0.0 };
        if mean > best.1 {
            best = (ph + a as f64, mean);
        }
        ph += 0.5;
    }
    best.0 % period
}

/// The seam's beat shift (ms): the beat phase after the jump less before it (CP 0's `verify.py`).
fn seam_shift_ms(fit: &Fitted, at_s: f64, bpm: f64) -> f64 {
    let ons = onset_env(&fit.planes[0], &fit.planes[1]);
    let period = 6000.0 / bpm;
    let jf = (at_s * 100.0) as usize;
    let before = beat_phase(&ons, period, jf.saturating_sub(600), jf.saturating_sub(20));
    let after = beat_phase(&ons, period, jf + 20, jf + 600);
    ((after - before + period / 2.0).rem_euclid(period) - period / 2.0) * 10.0
}

#[test]
#[ignore = "reads the decoded tracks from OFFCUT_TE53_DIR (TE-53, the kit)"]
fn every_library_track_fits_by_whole_bars_as_the_page_decodes_it() {
    let dir = PathBuf::from(std::env::var("OFFCUT_TE53_DIR").expect("OFFCUT_TE53_DIR"));
    let cfg = MixConfig::default();
    let lib = manifest().unwrap();
    let tracks = lib["tracks"].as_array().expect("tracks");
    assert_eq!(tracks.len(), 11, "library version 1 holds 11 tracks");
    let mut out = Vec::new();
    let mut failures = Vec::new();
    for t in tracks {
        let id = t["id"].as_str().expect("id");
        let pcm = planes(&dir, id).unwrap();
        assert_eq!(
            pcm[0].len() as f64,
            num(t, &["timing", "decoded_samples"]).unwrap(),
            "{id}: the page's decode is the manifest's length"
        );
        let timing = TrackTiming {
            bpm: num(t, &["timing", "bpm"]).unwrap(),
            first_downbeat_s: num(t, &["timing", "first_downbeat_s"]).unwrap(),
            natural_end_s: num(t, &["timing", "natural_end_s"]).unwrap(),
            body_lufs: num(t, &["levels", "body_lufs"]).unwrap() as f32,
        };
        let bar = 240.0 / timing.bpm;
        let eq = [music_eq(&pcm[0], &cfg), music_eq(&pcm[1], &cfg)];
        let mut fits = Vec::new();
        for m in LENGTHS_S {
            let n = (m * RATE) as usize;
            let mask = speech_mask(&voice(n), &cfg);
            let fit = fit_library([&eq[0], &eq[1]], &timing, n, &mask, &cfg);
            assert!(
                fit.planes.iter().all(|p| p.len() == n),
                "{id} {m} s: the music is the program's length"
            );
            let jumps: Vec<Value> = fit
                .jumps
                .iter()
                .map(|j| {
                    let err = whole_bars(j.by_s, bar);
                    if err > WHOLE_BARS_S + FLOAT_EPS_S {
                        failures.push(format!(
                            "{id} {m} s: jump {:.9} s is {:.9} ms off whole bars ({bar:.9} s)",
                            j.by_s,
                            err * 1000.0
                        ));
                    }
                    json!({
                        "at_s": (j.at_s * 1000.0).round() / 1000.0,
                        "by_s": (j.by_s * 10_000.0).round() / 10_000.0,
                        "bars": (j.by_s / bar).round(),
                        "error_ms": (err * 10_000.0).round() / 10.0,
                        "seam_beat_shift_ms": seam_shift_ms(&fit, j.at_s, timing.bpm).round(),
                    })
                })
                .collect();
            println!(
                "{id:17} {m:>5} s  {:?}  start {:.3} s  jumps {}",
                fit.step,
                fit.start_s,
                jumps
                    .iter()
                    .map(|j| format!("{}", j))
                    .collect::<Vec<_>>()
                    .join(" ")
            );
            fits.push(json!({
                "length_s": m,
                "step": format!("{:?}", fit.step),
                "start_s": (fit.start_s * 1000.0).round() / 1000.0,
                "end_in_track_s": fit.end_in_track_s.map(|e| (e * 1000.0).round() / 1000.0),
                "jumps": jumps,
            }));
        }
        out.push(json!({ "id": id, "bpm": timing.bpm, "bar_s": bar, "fits": fits }));
    }
    let path = dir.join("fit.json");
    std::fs::write(&path, serde_json::to_string_pretty(&out).expect("json")).expect("fit.json");
    assert!(failures.is_empty(), "TE-53: {failures:#?}");
}
