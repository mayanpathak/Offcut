//! V6.7 (P337, D-735, D-756): the mix for the audio worker. `mix_program`
//! takes the voice program the page already makes, the fitted-to-be track
//! and the placed sounds, and answers the stereo mix of the voice's length;
//! `mix_version` is `MIX_VERSION`, part of the render-cache key (D-760). The
//! binding takes no configuration: it mixes with `MixConfig::default()`, as
//! the chain's binding runs `ChainConfig::default()` (D-110), so a tuning is
//! a change of `mix_config.rs` and of `MIX_VERSION`. Each plane crosses once
//! in (a copy into this module's memory) and once out (a new array the worker
//! transfers).

use js_sys::{Array, Float32Array, Object, Reflect};
use offcut_dsp::{
    DspError, MIX_VERSION, MixConfig, MusicBed, PlacedSound, StereoProgram, TrackTiming,
};
use offcut_types::{Align, ErrorCode};
use wasm_bindgen::prelude::wasm_bindgen;
use wasm_bindgen::{JsCast, JsValue};

use crate::failure;

/// The track as it arrives: two planes and its timing (a library track) or
/// its body loudness (your own file).
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum MusicIn {
    Library {
        planes: [Vec<f32>; 2],
        timing: TrackTiming,
    },
    Own {
        planes: [Vec<f32>; 2],
        body_lufs: f32,
    },
}

/// One cue's sound as it arrives.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct SoundIn {
    pub planes: [Vec<f32>; 2],
    pub at_s: f64,
    pub align: Align,
    pub rel_db: f32,
    pub body_lufs: f32,
    pub peak_offset_s: f64,
}

/// The mix of owned inputs with the product's configuration.
pub(crate) fn mix(
    voice: &[f32],
    music: Option<&MusicIn>,
    sounds: &[SoundIn],
) -> Result<StereoProgram, DspError> {
    let bed = music.map(|m| match m {
        MusicIn::Library {
            planes: [l, r],
            timing,
        } => MusicBed::Library {
            pcm: [l.as_slice(), r.as_slice()],
            timing: *timing,
        },
        MusicIn::Own {
            planes: [l, r],
            body_lufs,
        } => MusicBed::Own {
            pcm: [l.as_slice(), r.as_slice()],
            body_lufs: *body_lufs,
        },
    });
    let placed: Vec<PlacedSound<'_>> = sounds
        .iter()
        .map(|s| {
            let [l, r] = &s.planes;
            PlacedSound {
                pcm: [l.as_slice(), r.as_slice()],
                at_s: s.at_s,
                align: s.align,
                rel_db: s.rel_db,
                body_lufs: s.body_lufs,
                peak_offset_s: s.peak_offset_s,
            }
        })
        .collect();
    offcut_dsp::mix_program(voice, bed, &placed, &MixConfig::default())
}

/// `{ left: Float32Array, right: Float32Array, loudness: number }`.
/// `music` is `undefined`/`null`, `{ kind: "library", left, right, timing:
/// { bpm, firstDownbeatS, naturalEndS, bodyLufs } }` or `{ kind: "own",
/// left, right, bodyLufs }`; `sounds` is an array of `{ left, right, atS,
/// align: "peak" | "onset", relDb, bodyLufs, peakOffsetS }`. A shape it cannot
/// read fails with `E_INTERNAL` `Music` or `Sounds`; the mix's own refusal with
/// `E_DSP` `Empty` or `NonFinite`.
#[wasm_bindgen]
pub fn mix_program(voice48: &[f32], music: JsValue, sounds: JsValue) -> Result<JsValue, JsValue> {
    let music = music_in(&music).ok_or_else(|| failure(ErrorCode::Internal, "Music"))?;
    let sounds = sounds_in(&sounds).ok_or_else(|| failure(ErrorCode::Internal, "Sounds"))?;
    let out = mix(voice48, music.as_ref(), &sounds)
        .map_err(|e| failure(ErrorCode::Dsp, dsp_detail(e)))?;
    let answer = Object::new();
    let set = |key: &str, value: JsValue| Reflect::set(&answer, &JsValue::from_str(key), &value);
    set("left", Float32Array::from(out.left.as_slice()).into())?;
    set("right", Float32Array::from(out.right.as_slice()).into())?;
    set("loudness", JsValue::from_f64(f64::from(out.loudness.get())))?;
    Ok(answer.into())
}

/// `MIX_VERSION` (D-760).
#[wasm_bindgen]
pub fn mix_version() -> u32 {
    MIX_VERSION
}

/// V6.7 (P346, D-746): the loudness range of the voice program `pcm48` in
/// LU (`offcut_dsp::lra::loudness_range`); `undefined` under 3 s.
#[wasm_bindgen]
pub fn loudness_range(pcm48: &[f32]) -> Option<f32> {
    offcut_dsp::lra::loudness_range(pcm48)
}

/// V6.7 (P350, D-763): whether the source `pcm48` (before the chain) has
/// music under the voice: `"music"` or `"quiet"` (`offcut_dsp::bed::bed_of`).
/// `clean48` is the chain's output of the same sound; `spans` is the words'
/// `[start_ms, end_ms]` pairs, flat.
#[wasm_bindgen]
pub fn bed_of(pcm48: &[f32], clean48: &[f32], spans: &[u32]) -> String {
    let words: Vec<(u32, u32)> = spans
        .as_chunks::<2>()
        .0
        .iter()
        .map(|[s, e]| (*s, *e))
        .collect();
    match offcut_dsp::bed::bed_of(pcm48, clean48, &words) {
        offcut_types::SoundBed::Music => "music",
        offcut_types::SoundBed::Quiet => "quiet",
    }
    .to_owned()
}

/// V6.7 (P354a, CP 1 Q9): the windows of a source of `window_count` 90 s
/// windows whose bed is read (`offcut_dsp::bed::source_bed_windows`).
#[wasm_bindgen]
pub fn source_bed_windows(window_count: u32) -> Vec<u32> {
    offcut_dsp::bed::source_bed_windows(window_count)
}

/// V6.7 (P354a, CP 1 Q9, D-763): one window of a long source read for its
/// bed (`offcut_dsp::bed::source_bed_window`): `pcm16` mono 16 kHz, `spans`
/// its words' `[start_ms, end_ms]` pairs from its start, flat. Answers
/// `[gaps, bed_gaps]`, or nothing when the chain refuses the window.
#[wasm_bindgen]
pub fn source_bed_window(pcm16: &[f32], spans: &[u32]) -> Vec<u32> {
    let words: Vec<(u32, u32)> = spans
        .as_chunks::<2>()
        .0
        .iter()
        .map(|[s, e]| (*s, *e))
        .collect();
    offcut_dsp::bed::source_bed_window(pcm16, &words).map_or_else(Vec::new, |(g, b)| {
        vec![
            u32::try_from(g).unwrap_or(u32::MAX),
            u32::try_from(b).unwrap_or(u32::MAX),
        ]
    })
}

/// V6.7 (P354a): a long source's windows' gaps judged together
/// (`offcut_dsp::bed::source_bed_verdict`): `"music"` or `"quiet"`.
#[wasm_bindgen]
pub fn source_bed_verdict(gaps: u32, bed_gaps: u32) -> String {
    match offcut_dsp::bed::source_bed_verdict(gaps as usize, bed_gaps as usize) {
        offcut_types::SoundBed::Music => "music",
        offcut_types::SoundBed::Quiet => "quiet",
    }
    .to_owned()
}

fn dsp_detail(e: DspError) -> &'static str {
    match e {
        DspError::Empty => "Empty",
        DspError::NonFinite => "NonFinite",
        DspError::Unsupported => "Unsupported",
    }
}

/// `Some(None)` for no music; `None` for a shape that cannot be read.
fn music_in(v: &JsValue) -> Option<Option<MusicIn>> {
    if v.is_undefined() || v.is_null() {
        return Some(None);
    }
    let planes = [plane(v, "left")?, plane(v, "right")?];
    match get(v, "kind")?.as_string()?.as_str() {
        "library" => {
            let t = get(v, "timing")?;
            let timing = TrackTiming {
                bpm: num(&t, "bpm")?,
                first_downbeat_s: num(&t, "firstDownbeatS")?,
                natural_end_s: num(&t, "naturalEndS")?,
                body_lufs: num(&t, "bodyLufs")? as f32,
            };
            Some(Some(MusicIn::Library { planes, timing }))
        }
        "own" => Some(Some(MusicIn::Own {
            planes,
            body_lufs: num(v, "bodyLufs")? as f32,
        })),
        _other => None,
    }
}

fn sounds_in(v: &JsValue) -> Option<Vec<SoundIn>> {
    let list = v.dyn_ref::<Array>()?;
    list.iter()
        .map(|s| {
            let align = match get(&s, "align")?.as_string()?.as_str() {
                "peak" => Align::Peak,
                "onset" => Align::Onset,
                _other => return None,
            };
            Some(SoundIn {
                planes: [plane(&s, "left")?, plane(&s, "right")?],
                at_s: num(&s, "atS")?,
                align,
                rel_db: num(&s, "relDb")? as f32,
                body_lufs: num(&s, "bodyLufs")? as f32,
                peak_offset_s: num(&s, "peakOffsetS")?,
            })
        })
        .collect()
}

fn get(v: &JsValue, key: &str) -> Option<JsValue> {
    Reflect::get(v, &JsValue::from_str(key)).ok()
}

fn num(v: &JsValue, key: &str) -> Option<f64> {
    get(v, key)?.as_f64()
}

/// V6.7 (P352, D-761): your own file's body loudness (`TRACK_BODY`): on its
/// two channels `left` and `right` (the kept PCM, at 48 kHz), after the music
/// EQ, over the whole of it (`offcut_dsp::mix::track_body_lufs` with no
/// natural end); `undefined` when it cannot be measured (silence, or too
/// short to gate).
#[wasm_bindgen]
pub fn own_body_lufs(left: &[f32], right: &[f32]) -> Option<f32> {
    offcut_dsp::mix::track_body_lufs([left, right], None, &MixConfig::default())
}

fn plane(v: &JsValue, key: &str) -> Option<Vec<f32>> {
    Some(get(v, key)?.dyn_into::<Float32Array>().ok()?.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(n: usize, hz: f32, a: f32) -> Vec<f32> {
        (0..n)
            .map(|i| (std::f32::consts::TAU * hz * i as f32 / 48_000.0).sin() * a)
            .collect()
    }

    #[test]
    fn bed_of_reads_a_chord_in_the_voice_free_gaps_as_music_and_silence_as_quiet() {
        let word = tone(14_400, 140.0, 0.3);
        let (mut source, mut quiet, mut clean, mut spans) =
            (Vec::new(), Vec::new(), Vec::new(), Vec::new());
        for k in 0..12_u32 {
            spans.extend([k * 900, k * 900 + 300]);
            source.extend(&word);
            quiet.extend(&word);
            clean.extend(&word);
            source.extend(tone(28_800, 220.0, 0.03));
            quiet.extend(std::iter::repeat_n(0.0, 28_800));
            clean.extend(std::iter::repeat_n(0.0, 28_800));
        }
        assert_eq!(bed_of(&source, &clean, &spans), "music");
        assert_eq!(bed_of(&quiet, &clean, &spans), "quiet");
        assert_eq!(bed_of(&[], &[], &[]), "quiet");
    }

    #[test]
    fn a_long_source_is_read_window_by_window_and_judged_together() {
        assert_eq!(source_bed_windows(10), vec![2, 5, 8]);
        // An empty window is not read; a quiet one answers its gaps.
        assert!(source_bed_window(&[], &[0, 300]).is_empty());
        let mut quiet = Vec::new();
        let mut spans = Vec::new();
        for k in 0..12_u32 {
            spans.extend([k * 900, k * 900 + 300]);
            quiet.extend(tone(4_800, 140.0, 0.3));
            quiet.extend(std::iter::repeat_n(0.0, 9_600));
        }
        assert_eq!(source_bed_window(&quiet, &spans).len(), 2);
        assert_eq!(source_bed_verdict(8, 6), "music");
        assert_eq!(source_bed_verdict(8, 5), "quiet");
        assert_eq!(source_bed_verdict(32, 16), "quiet");
        assert_eq!(source_bed_verdict(7, 7), "quiet");
    }

    #[test]
    fn no_music_and_no_sound_give_the_voice_in_both_channels() {
        let voice = tone(48_000, 300.0, 0.3);
        let out = mix(&voice, None, &[]).unwrap();
        assert_eq!(out.left, voice);
        assert_eq!(out.right, voice);
    }

    #[test]
    fn a_library_track_and_a_sound_keep_the_length_and_twice_the_same() {
        let voice = tone(96_000, 300.0, 0.3);
        let music = MusicIn::Library {
            planes: [tone(480_000, 220.0, 0.2), tone(480_000, 330.0, 0.2)],
            timing: TrackTiming {
                bpm: 120.0,
                first_downbeat_s: 0.0,
                natural_end_s: 10.0,
                body_lufs: -17.0,
            },
        };
        let sound = SoundIn {
            planes: [tone(4_800, 1_000.0, 0.5), tone(4_800, 1_000.0, 0.5)],
            at_s: 1.0,
            align: Align::Onset,
            rel_db: -9.0,
            body_lufs: -9.0,
            peak_offset_s: 0.0,
        };
        let a = mix(&voice, Some(&music), std::slice::from_ref(&sound)).unwrap();
        let b = mix(&voice, Some(&music), &[sound]).unwrap();
        assert_eq!(a.left.len(), 96_000);
        assert_eq!(a.right.len(), 96_000);
        assert_eq!(a, b);
        assert_ne!(a.left, voice);
        assert_eq!(mix_version(), 2);
    }

    #[test]
    fn own_body_lufs_is_the_track_body_over_the_whole_kept_pcm() {
        let (l, r) = (tone(48_000 * 8, 220.0, 0.25), tone(48_000 * 8, 330.0, 0.25));
        let body = own_body_lufs(&l, &r).unwrap();
        let direct =
            offcut_dsp::mix::track_body_lufs([&l, &r], None, &MixConfig::default()).unwrap();
        assert!((body - direct).abs() < 1e-6);
        assert!(body > -30.0 && body < -5.0, "{body}");
        // Twice as loud is about 6 dB more.
        let (l2, r2): (Vec<f32>, Vec<f32>) = (
            l.iter().map(|x| x * 2.0).collect(),
            r.iter().map(|x| x * 2.0).collect(),
        );
        assert!((own_body_lufs(&l2, &r2).unwrap() - body - 6.02).abs() < 0.2);
        assert_eq!(own_body_lufs(&[0.0; 48_000], &[0.0; 48_000]), None);
    }

    #[test]
    fn an_empty_voice_is_refused() {
        assert_eq!(mix(&[], None, &[]), Err(DspError::Empty));
        assert_eq!(dsp_detail(DspError::NonFinite), "NonFinite");
    }
}
