//! The fit (v6.7 P335, D-738, D-739): on click tracks at 80, 124 and 128 bpm
//! the jump is whole bars (within 1 ms) and the track's own ending lands on the
//! program's last sample, skipping and repeating; each of D-738's fallbacks at
//! 3 s, 8 s, a short with silence in its middle, 95 s, 120 s, 200 s and 300 s
//! on a track that ends at 58 s: the music's last sample is the program's and
//! it does not fall silent before the end; your own file's trim, fade and loop.

use offcut_dsp::{FitStep, Fitted, MixConfig, TrackTiming, fit_library, fit_own};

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

/// A click on every beat from `first` s (louder on the bar's first), over a
/// quiet noise bed, up to `end` s; then 3 s of silence.
fn click_track(bpm: f64, first: f64, end: f64) -> [Vec<f32>; 2] {
    let n = ((end + 3.0) * RATE) as usize;
    let beat = 60.0 / bpm;
    let stop = (end * RATE) as usize;
    let mut planes = [noise(1, n, 0.05), noise(2, n, 0.05)];
    for p in &mut planes {
        for s in p.iter_mut().skip(stop) {
            *s = 0.0;
        }
        let mut i = 0;
        loop {
            let t = first + i as f64 * beat;
            if t >= end {
                break;
            }
            let at = (t * RATE).round() as usize;
            let amp = if i % 4 == 0 { 0.8 } else { 0.4 };
            for (k, s) in p.iter_mut().skip(at).take(480).enumerate() {
                let x = k as f64;
                *s += (amp * (std::f64::consts::TAU * 1_500.0 * x / RATE).sin() * (-x / 60.0).exp())
                    as f32;
            }
            i += 1;
        }
    }
    planes
}

fn timing(bpm: f64, end: f64) -> TrackTiming {
    TrackTiming {
        bpm,
        first_downbeat_s: 0.5,
        natural_end_s: end,
        body_lufs: -16.0,
    }
}

fn all_speech(len_s: f64) -> Vec<bool> {
    vec![true; (len_s * 100.0) as usize]
}

fn fit(
    t: &[Vec<f32>; 2],
    tm: &TrackTiming,
    len_s: f64,
    mask: &[bool],
    cfg: &MixConfig,
) -> (Fitted, usize) {
    let [l, r] = t;
    let n = (len_s * RATE) as usize;
    (fit_library([l, r], tm, n, mask, cfg), n)
}

fn rms(x: &[f32]) -> f64 {
    (x.iter().map(|&s| f64::from(s) * f64::from(s)).sum::<f64>() / x.len().max(1) as f64).sqrt()
}

/// The program's length, and music up to the end fade: the second before the
/// last 300 ms is not silent.
fn reaches_the_end(f: &Fitted, n: usize, what: &str) {
    for p in &f.planes {
        assert_eq!(p.len(), n, "{what}: length");
        let from = n - (1.3 * RATE) as usize;
        let to = n - (0.3 * RATE) as usize;
        // Out of range reads as empty, whose level is 0: the check fails.
        let tail = rms(p.get(from..to).unwrap_or(&[]));
        assert!(tail > 0.01, "{what}: silent before the end ({tail})");
    }
}

fn whole_bars(by: f64, bar: f64) -> f64 {
    (by - (by / bar).round() * bar).abs()
}

#[test]
fn the_jump_is_whole_bars_and_the_ending_lands_on_the_last_sample() {
    let cfg = MixConfig::default();
    for bpm in [80.0, 124.0, 128.0] {
        let bar = 240.0 / bpm;
        let t = click_track(bpm, 0.5, 70.0);
        let tm = timing(bpm, 70.0);
        // Skip (a short shorter than the track) and repeat (a longer one).
        for (len, skip) in [(40.0, true), (85.0, false)] {
            let (f, n) = fit(&t, &tm, len, &all_speech(len), &cfg);
            let what = format!("{bpm} bpm, {len} s");
            assert_eq!(f.step, FitStep::Jump, "{what}");
            let [j] = f.jumps.as_slice() else {
                panic!("{what}: {:?}", f.jumps);
            };
            assert!(
                whole_bars(j.by_s, bar) <= 0.001,
                "{what}: jump {} s, bar {bar}",
                j.by_s
            );
            assert_eq!(j.by_s > 0.0, skip, "{what}: {}", j.by_s);
            assert!(
                j.at_s >= 0.35 * len && j.at_s < 0.65 * len,
                "{what}: at {}",
                j.at_s
            );
            assert!(
                f.start_s >= 0.0 && f.start_s < bar + 0.041,
                "{what}: start {}",
                f.start_s
            );
            let end = f.end_in_track_s.unwrap_or(f64::NAN);
            assert!(
                (end - 70.0).abs() <= 0.001,
                "{what}: ends at {end} in the track"
            );
            reaches_the_end(&f, n, &what);
        }
    }
}

#[test]
fn every_fallback_on_the_shortest_track_reaches_the_end() {
    let cfg = MixConfig::default();
    let bpm = 124.0;
    let bar = 240.0 / bpm;
    let t = click_track(bpm, 0.5, 58.0);
    let tm = timing(bpm, 58.0);
    // Speech everywhere but between 30% and 70% of a 30 s short.
    let mut gap = all_speech(30.0);
    for f in gap.iter_mut().take(2_100).skip(900) {
        *f = false;
    }
    let cases: [(f64, Vec<bool>, FitStep); 7] = [
        (3.0, all_speech(3.0), FitStep::NoJump),
        (8.0, all_speech(8.0), FitStep::NoJump),
        (30.0, gap, FitStep::Wide),
        (95.0, all_speech(95.0), FitStep::Jump),
        (120.0, all_speech(120.0), FitStep::JumpsBack),
        (200.0, all_speech(200.0), FitStep::JumpsBack),
        (300.0, all_speech(300.0), FitStep::Loop),
    ];
    for (len, mask, step) in cases {
        let (f, n) = fit(&t, &tm, len, &mask, &cfg);
        let what = format!("{len} s");
        assert_eq!(f.step, step, "{what}");
        reaches_the_end(&f, n, &what);
        match step {
            FitStep::NoJump => {
                // On a bar from the first downbeat; the program ends within one
                // bar before the track's own ending, never after it (QT9).
                let bars = (f.start_s - 0.5) / bar;
                assert!(
                    (bars - bars.round()).abs() < 1e-6,
                    "{what}: start {}",
                    f.start_s
                );
                let end = f.end_in_track_s.unwrap_or(f64::NAN);
                assert!(
                    end <= 58.0 + 1e-6 && end > 58.0 - bar - 1e-6,
                    "{what}: ends at {end}"
                );
            }
            FitStep::Jump | FitStep::Wide | FitStep::JumpsBack => {
                let end = f.end_in_track_s.unwrap_or(f64::NAN);
                assert!((end - 58.0).abs() <= 0.001, "{what}: ends at {end}");
                assert!(
                    f.start_s >= 0.0 && f.start_s < bar + 0.041,
                    "{what}: start {}",
                    f.start_s
                );
                for j in &f.jumps {
                    assert!(whole_bars(j.by_s, bar) <= 0.001, "{what}: jump {}", j.by_s);
                }
            }
            FitStep::Loop | FitStep::Trim => assert!(f.jumps.is_empty(), "{what}"),
        }
    }
    // Step 3 with fewer jumps allowed falls through to the loop.
    let few = MixConfig {
        max_bar_jumps: 2,
        ..MixConfig::default()
    };
    let (f, n) = fit(&t, &tm, 200.0, &all_speech(200.0), &few);
    assert_eq!(f.step, FitStep::Loop);
    reaches_the_end(&f, n, "200 s, 2 jumps at most");
}

/// Seconds of digital silence at the end of the fitted music.
fn silent_tail_s(f: &Fitted, n: usize) -> f64 {
    let last = f
        .planes
        .iter()
        .map(|p| p.iter().rposition(|s| s.abs() > 1e-4).map_or(0, |i| i + 1))
        .max()
        .unwrap_or(0);
    (n - last) as f64 / RATE
}

/// V6.7 QT9 (D-738: "the music never stops before the short does"). A program
/// short enough to take no jump started at the bar nearest `natural_end -
/// length` and, where that bar was the later one, ended on silence: 0.82 s,
/// 0.89 s and 0.50 s in three of these nine cases before the change. The end
/// fade's own last millisecond is under the threshold; nothing else may be.
#[test]
fn a_short_program_never_ends_in_silence() {
    let cfg = MixConfig::default();
    for (bpm, end) in [(124.0, 58.0), (99.99, 69.25), (92.0, 72.0)] {
        let t = click_track(bpm, 0.5, end);
        let tm = timing(bpm, end);
        for len in [5.3, 8.0, 10.0, 12.0] {
            let (f, n) = fit(&t, &tm, len, &all_speech(len), &cfg);
            let what = format!("{bpm} bpm, ending at {end} s, a {len} s program");
            let tail = silent_tail_s(&f, n);
            assert!(tail < 0.01, "{what}: {tail:.2} s of silence at the end");
            if f.step == FitStep::NoJump {
                let stop = f.end_in_track_s.unwrap_or(f64::NAN);
                assert!(stop <= end + 1e-6, "{what}: runs to {stop} in the track");
            }
        }
    }
}

/// QT12: a library track comes in over the fade in and leaves over the end
/// fade, whatever the fit: no step from silence, none into it.
#[test]
fn a_library_track_fades_in_and_out_at_every_fit() {
    let cfg = MixConfig::default();
    let end = 60.0;
    // Steady noise to the track's last sample: only the fades can shape it.
    let len = (end * RATE) as usize;
    let t = [noise(21, len, 0.3), noise(22, len, 0.3)];
    let tm = timing(120.0, end);
    let mut steps = Vec::new();
    for program in [8.0, 30.0, 150.0] {
        let (f, n) = fit(&t, &tm, program, &all_speech(program), &cfg);
        let what = format!("a {program} s program ({:?})", f.step);
        steps.push(f.step);
        let rise = (f64::from(cfg.music_fade_in_ms) / 1_000.0 * RATE) as usize;
        let fall = (f64::from(cfg.music_end_fade_ms) / 1_000.0 * RATE) as usize;
        for p in &f.planes {
            assert_eq!(p.len(), n, "{what}: length");
            let steady = rms(&p[RATE as usize..2 * RATE as usize]);
            assert!(steady > 0.1, "{what}: steady {steady}");
            let first = rms(&p[..rise / 10]);
            assert!(first < steady * 0.25, "{what}: starts at {first}");
            let before = rms(&p[n - 2 * fall..n - fall]);
            let last = rms(&p[n - fall / 10..]);
            assert!(before > steady * 0.5, "{what}: {before} before the fade");
            assert!(last < before * 0.2, "{what}: ends at {last} of {before}");
        }
    }
    assert!(steps.contains(&FitStep::NoJump), "{steps:?}");
    assert!(steps.iter().any(|s| *s != FitStep::NoJump), "{steps:?}");
}

#[test]
fn the_jumps_back_sit_under_speech_where_they_can() {
    let cfg = MixConfig::default();
    let t = click_track(124.0, 0.5, 58.0);
    let tm = timing(124.0, 58.0);
    // Speech only in the even ten-second stretches.
    let mask: Vec<bool> = (0..12_000).map(|f| (f / 1_000) % 2 == 0).collect();
    let (f, _) = fit(&t, &tm, 120.0, &mask, &cfg);
    assert_eq!(f.step, FitStep::JumpsBack);
    for j in &f.jumps {
        let frame = (j.at_s * 100.0) as usize;
        assert!(mask[frame], "jump at {} s is not under speech", j.at_s);
    }
}

#[test]
fn your_own_file_starts_at_its_first_sound_fades_and_loops() {
    let cfg = MixConfig::default();
    let lead = (0.5 * RATE) as usize;
    let body = (20.0 * RATE) as usize;
    let make = |seed| {
        let mut p = noise(seed, lead, 0.000_5);
        p.extend(noise(seed + 10, body, 0.3));
        p
    };
    let own = [make(3), make(4)];
    let [l, r] = &own;

    let n = (10.0 * RATE) as usize;
    let f = fit_own([l, r], n, &cfg);
    assert_eq!(f.step, FitStep::Trim);
    assert!((f.start_s - 0.5).abs() < 0.001, "start {}", f.start_s);
    assert_eq!(f.planes[0][0], l[lead]);
    let fade = (1.5 * RATE) as usize;
    for p in &f.planes {
        assert_eq!(p.len(), n);
        assert_eq!(p[n - 1], 0.0);
        let before = rms(&p[n - fade - 48_000..n - fade]);
        let last = rms(&p[n - 4_800..]);
        assert!(last < before * 0.1, "fade: {last} against {before}");
    }

    let n = (50.0 * RATE) as usize;
    let f = fit_own([l, r], n, &cfg);
    assert_eq!(f.step, FitStep::Loop);
    let x = (2.0 * RATE) as usize;
    let first_seam = body - x;
    for p in &f.planes {
        assert_eq!(p.len(), n);
        assert_eq!(p[n - 1], 0.0);
        // Equal power: the cross-fade of two unrelated stretches keeps the level.
        let steady = rms(&p[(2.0 * RATE) as usize..(10.0 * RATE) as usize]);
        let seam = rms(&p[first_seam..first_seam + x]);
        let db = 20.0 * (seam / steady).log10();
        assert!(db.abs() < 1.5, "the loop's cross-fade is {db:.2} dB off");
        reaches_the_end(&f, n, "own, looped");
    }
}
