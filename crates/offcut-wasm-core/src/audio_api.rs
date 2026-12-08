//! The exports of `offcut-dsp` for the audio worker: the voice chain, the
//! prosody measure (v3implementation §10.1) and the program's audio
//! (v4implementation §11.2). The chain runs with `ChainConfig::default()`;
//! the binding takes no configuration (D-110). PCM crosses by copy.
//! V6.2 (D-487): the levelled voice, `level_only`, and the program on a
//! chosen voice, `assemble_voice`; the entries above are unchanged.
//! V6.3 (§12.2, D-545, D-546, P229; additive): `silence_profile` of `out48`,
//! `concat_parts` (a short's audio from its parts) and `assemble_cuts` (the
//! program on a map with cuts, founder B3-Q1); the entries above are
//! unchanged, so `assemble` still refuses a map that is not the identity.
//! V6.4 (D-571, P254; additive): `silence_profile_16k`, a long source's
//! `pcm16.f32` in 10 ms windows.
//! V6.6b (P315, D-686; additive): `assemble`, `assemble_voice` and
//! `assemble_cuts` answer a map that ends in the end card's hold through
//! `assemble_held` (`held_program`); every other map takes their lines as before.

use std::cell::Cell;

use js_sys::{Float32Array, Function, Object, Reflect};
use offcut_dsp::{ChainConfig, DspError, Flow, ProgramConfig};
use offcut_types::VoiceMode;
use offcut_types::{ErrorCode, OutSpan, Sentence, TimeMap, Word};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

// V6.3 (P229): what the short's entries add.
use js_sys::Array;
use offcut_dsp::PartPcm;
use offcut_types::DurMs;
use wasm_bindgen::JsCast;

use crate::{failure, to_js};
// V6.6b (P315, D-686): a map that ends in a hold.
use offcut_types::Segment;

/// `{ out48: Float32Array, loudness: number, peak: number }`, or
/// `{ cancelled: true }`. `on_block` is called once per second of audio with
/// the samples done so far; a truthy return cancels. A callback that throws
/// cancels too, and the call then fails with `E_INTERNAL` `Callback`.
#[wasm_bindgen]
pub fn run_chain(pcm48: &[f32], on_block: &Function) -> Result<JsValue, JsValue> {
    let threw = Cell::new(false);
    let mut each_block = |done: offcut_types::SampleCount| match on_block
        .call1(&JsValue::NULL, &JsValue::from_f64(done.get() as f64))
    {
        Ok(answer) if answer.is_truthy() => Flow::Cancel,
        Ok(_) => Flow::Continue,
        Err(_) => {
            threw.set(true);
            Flow::Cancel
        }
    };
    let result = offcut_dsp::run_chain(pcm48, &ChainConfig::default(), &mut each_block);
    if threw.get() {
        return Err(failure(ErrorCode::Internal, "Callback"));
    }
    match result {
        Ok(Some(out)) => {
            // A new array with its own buffer, so the worker can transfer it.
            let out48 = Float32Array::from(out.samples.as_slice());
            object(&[
                ("out48", out48.into()),
                ("loudness", JsValue::from_f64(f64::from(out.loudness.get()))),
                ("peak", JsValue::from_f64(f64::from(out.peak.get()))),
            ])
        }
        Ok(None) => object(&[("cancelled", JsValue::TRUE)]),
        Err(error) => Err(failure(ErrorCode::Dsp, dsp_detail(error))),
    }
}

/// `{ prog48: Float32Array, loudness: number }`: `out48` played on
/// `time_map` (a `TimeMap`), with `speech` (`OutSpan[]`) where music would
/// duck (V6.7). V4 takes the identity map only: any other is `E_DSP`
/// `Unsupported` (D-164).
#[wasm_bindgen]
pub fn assemble(out48: &[f32], time_map: JsValue, speech: JsValue) -> Result<JsValue, JsValue> {
    let map: TimeMap = serde_wasm_bindgen::from_value(time_map)
        .map_err(|_| failure(ErrorCode::Internal, "TimeMap"))?;
    let speech: Vec<OutSpan> = serde_wasm_bindgen::from_value(speech)
        .map_err(|_| failure(ErrorCode::Internal, "Speech"))?;
    // V6.6b (P315, D-686): a map that ends in the end card's hold.
    if let Some(answer) = held_program(out48, &map, &speech, ProgramConfig::default().voice) {
        return answer;
    }
    let program = offcut_dsp::assemble(out48, &map, &speech, None, &ProgramConfig::default())
        .map_err(|error| failure(ErrorCode::Dsp, dsp_detail(error)))?;
    // A new array with its own buffer, so the worker can transfer it.
    let prog48 = Float32Array::from(program.samples.as_slice());
    object(&[
        ("prog48", prog48.into()),
        (
            "loudness",
            JsValue::from_f64(f64::from(program.loudness.get())),
        ),
    ])
}

/// V6.2 (D-487): `{ lvl48: Float32Array, loudness: number, peak: number }`,
/// `pcm48` brought to the loudness target under the ceiling and nothing else
/// (`offcut_dsp::level_only` with `ChainConfig::default()`). Fast enough to
/// need no progress callback: one meter pass, one gain and the limiter.
#[wasm_bindgen]
pub fn level_only(pcm48: &[f32]) -> Result<JsValue, JsValue> {
    let out = offcut_dsp::level_only(pcm48, &ChainConfig::default())
        .map_err(|error| failure(ErrorCode::Dsp, dsp_detail(error)))?;
    // A new array with its own buffer, so the worker can transfer it.
    let lvl48 = Float32Array::from(out.samples.as_slice());
    object(&[
        ("lvl48", lvl48.into()),
        ("loudness", JsValue::from_f64(f64::from(out.loudness.get()))),
        ("peak", JsValue::from_f64(f64::from(out.peak.get()))),
    ])
}

/// V6.2 (D-487): `assemble` on the voice `voice` names (`"clean"` or
/// `"level"`): `voice48` is `out48` for `"clean"` and `lvl48` for `"level"`.
/// Answers as `assemble` does; a `voice` that is neither is `E_INTERNAL`
/// `Voice`.
#[wasm_bindgen]
pub fn assemble_voice(
    voice48: &[f32],
    voice: JsValue,
    time_map: JsValue,
    speech: JsValue,
) -> Result<JsValue, JsValue> {
    let voice: VoiceMode =
        serde_wasm_bindgen::from_value(voice).map_err(|_| failure(ErrorCode::Internal, "Voice"))?;
    let map: TimeMap = serde_wasm_bindgen::from_value(time_map)
        .map_err(|_| failure(ErrorCode::Internal, "TimeMap"))?;
    let speech: Vec<OutSpan> = serde_wasm_bindgen::from_value(speech)
        .map_err(|_| failure(ErrorCode::Internal, "Speech"))?;
    // V6.6b (P315, D-686): a map that ends in the end card's hold.
    if let Some(answer) = held_program(voice48, &map, &speech, voice) {
        return answer;
    }
    let program = offcut_dsp::assemble(voice48, &map, &speech, None, &ProgramConfig { voice })
        .map_err(|error| failure(ErrorCode::Dsp, dsp_detail(error)))?;
    let prog48 = Float32Array::from(program.samples.as_slice());
    object(&[
        ("prog48", prog48.into()),
        (
            "loudness",
            JsValue::from_f64(f64::from(program.loudness.get())),
        ),
    ])
}

/// V6.3 (D-545): the loudness of `out48` every 10 ms, in dB of full scale
/// (`SilenceProfile.rms_db_10ms`), in a buffer of its own. Not stored: the
/// page recomputes it from `out48` when it needs it again.
#[wasm_bindgen]
pub fn silence_profile(out48: &[f32]) -> Float32Array {
    Float32Array::from(offcut_dsp::silence_profile(out48).rms_db_10ms.as_slice())
}

/// V6.4 (D-571, P254): `silence_profile` of 16 kHz samples, a long source's
/// `pcm16.f32` read in whole windows; the media worker joins the reads into
/// the whole source's profile.
#[wasm_bindgen]
pub fn silence_profile_16k(pcm16: &[f32]) -> Float32Array {
    Float32Array::from(
        offcut_dsp::silence_profile_16k(pcm16)
            .rms_db_10ms
            .as_slice(),
    )
}

/// V6.3 (§12.2, D-546): a short's audio from its parts, `sum(body)` samples,
/// faded over `xfade_ms` at each join (`concat_parts`). `parts` is an array
/// of `{ pcm48: Float32Array, head, body, tail }`, counts in samples, with
/// `head + body + tail === pcm48.length`; anything else is `E_INTERNAL`
/// `Parts`. The answer has a buffer of its own, so the worker can transfer it.
#[wasm_bindgen]
pub fn concat_parts(parts: &Array, xfade_ms: u32) -> Result<Float32Array, JsValue> {
    let mut decoded: Vec<(Vec<f32>, [usize; 3])> = Vec::with_capacity(parts.length() as usize);
    for part in parts.iter() {
        let pcm48 = Reflect::get(&part, &JsValue::from_str("pcm48"))
            .ok()
            .and_then(|value| value.dyn_into::<Float32Array>().ok())
            .ok_or_else(|| failure(ErrorCode::Internal, "Parts"))?;
        let count = |name: &str| {
            Reflect::get(&part, &JsValue::from_str(name))
                .ok()
                .and_then(|value| value.as_f64())
                .and_then(sample_count)
                .ok_or_else(|| failure(ErrorCode::Internal, "Parts"))
        };
        let counts = [count("head")?, count("body")?, count("tail")?];
        decoded.push((pcm48.to_vec(), counts));
    }
    let parts = part_pcm(&decoded).ok_or_else(|| failure(ErrorCode::Internal, "Parts"))?;
    let out = offcut_dsp::concat_parts(&parts, DurMs::new(xfade_ms));
    Ok(Float32Array::from(out.as_slice()))
}

/// A count of samples as JavaScript gives it: a whole number, not negative.
fn sample_count(value: f64) -> Option<usize> {
    let whole = value.is_finite() && value >= 0.0 && value.fract() == 0.0;
    whole.then_some(value as usize)
}

/// The parts as `concat_parts` reads them, when each one's counts add up to
/// its samples.
fn part_pcm(decoded: &[(Vec<f32>, [usize; 3])]) -> Option<Vec<PartPcm<'_>>> {
    decoded
        .iter()
        .map(|(pcm48, [head, body, tail])| {
            let total = head.checked_add(*body)?.checked_add(*tail)?;
            (total == pcm48.len()).then_some(PartPcm {
                pcm48,
                head: *head,
                body: *body,
                tail: *tail,
            })
        })
        .collect()
}

/// V6.3 (founder B3-Q1, D-510): `assemble_voice` through `assemble_cuts`, so
/// a map with cuts is spliced (each join faded over `CUT_XFADE`); on the
/// identity map the answer is `assemble_voice`'s. Answers as it does.
#[wasm_bindgen]
pub fn assemble_cuts(
    voice48: &[f32],
    voice: JsValue,
    time_map: JsValue,
    speech: JsValue,
) -> Result<JsValue, JsValue> {
    let voice: VoiceMode =
        serde_wasm_bindgen::from_value(voice).map_err(|_| failure(ErrorCode::Internal, "Voice"))?;
    let map: TimeMap = serde_wasm_bindgen::from_value(time_map)
        .map_err(|_| failure(ErrorCode::Internal, "TimeMap"))?;
    let speech: Vec<OutSpan> = serde_wasm_bindgen::from_value(speech)
        .map_err(|_| failure(ErrorCode::Internal, "Speech"))?;
    // V6.6b (P315, D-686): a map that ends in the end card's hold.
    if let Some(answer) = held_program(voice48, &map, &speech, voice) {
        return answer;
    }
    let program = offcut_dsp::assemble_cuts(voice48, &map, &speech, None, &ProgramConfig { voice })
        .map_err(|error| failure(ErrorCode::Dsp, dsp_detail(error)))?;
    let prog48 = Float32Array::from(program.samples.as_slice());
    object(&[
        ("prog48", prog48.into()),
        (
            "loudness",
            JsValue::from_f64(f64::from(program.loudness.get())),
        ),
    ])
}

/// V6.6b (P315, D-686, DC-31): the answer of `assemble`, `assemble_voice`
/// and `assemble_cuts` for a map that ends in the end card's hold: the
/// program `offcut_dsp::assemble_held` makes on `voice`, as they answer.
/// `None` for a map that does not end in a hold, which takes their lines as
/// they were; `offcut_dsp::assemble` and `assemble_cuts` still refuse a hold.
fn held_program(
    voice48: &[f32],
    map: &TimeMap,
    speech: &[OutSpan],
    voice: VoiceMode,
) -> Option<Result<JsValue, JsValue>> {
    if !matches!(map.segments().last(), Some(Segment::Hold { .. })) {
        return None;
    }
    let program = match offcut_dsp::assemble_held(voice48, map, speech, &ProgramConfig { voice }) {
        Ok(program) => program,
        Err(error) => return Some(Err(failure(ErrorCode::Dsp, dsp_detail(error)))),
    };
    let prog48 = Float32Array::from(program.samples.as_slice());
    Some(object(&[
        ("prog48", prog48.into()),
        (
            "loudness",
            JsValue::from_f64(f64::from(program.loudness.get())),
        ),
    ]))
}

/// The variant's name: the `detail` of an `E_DSP` failure.
fn dsp_detail(error: DspError) -> &'static str {
    match error {
        DspError::Empty => "Empty",
        DspError::NonFinite => "NonFinite",
        DspError::Unsupported => "Unsupported",
    }
}

/// `Prosody`: `{ per_word: { energy_z, pitch_z }[] }`, one entry per word.
#[wasm_bindgen]
pub fn measure_prosody(
    out48: &[f32],
    words: JsValue,
    sentences: JsValue,
) -> Result<JsValue, JsValue> {
    let words: Vec<Word> =
        serde_wasm_bindgen::from_value(words).map_err(|_| failure(ErrorCode::Internal, "Words"))?;
    let sentences: Vec<Sentence> = serde_wasm_bindgen::from_value(sentences)
        .map_err(|_| failure(ErrorCode::Internal, "Sentences"))?;
    to_js(&offcut_dsp::measure_prosody(out48, &words, &sentences))
}

/// A plain object of these fields.
fn object(fields: &[(&str, JsValue)]) -> Result<JsValue, JsValue> {
    let target = Object::new();
    for (key, value) in fields {
        Reflect::set(&target, &JsValue::from_str(key), value)
            .map_err(|_| failure(ErrorCode::Internal, "Serialize"))?;
    }
    Ok(target.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_dsp_failure_is_named_by_its_variant() {
        assert_eq!(dsp_detail(DspError::Empty), "Empty");
        assert_eq!(dsp_detail(DspError::NonFinite), "NonFinite");
        assert_eq!(dsp_detail(DspError::Unsupported), "Unsupported");
    }

    #[test]
    fn a_sample_count_is_a_whole_number_not_negative() {
        assert_eq!(sample_count(0.0), Some(0));
        assert_eq!(sample_count(1_440.0), Some(1_440));
        for bad in [-1.0, 0.5, f64::NAN, f64::INFINITY] {
            assert_eq!(sample_count(bad), None, "{bad}");
        }
    }

    #[test]
    fn parts_whose_counts_do_not_add_up_are_refused() {
        let good = (vec![0.0f32; 10], [2, 6, 2]);
        let parts = part_pcm(std::slice::from_ref(&good)).unwrap_or_default();
        assert_eq!(parts.len(), 1);
        assert_eq!((parts[0].head, parts[0].body, parts[0].tail), (2, 6, 2));
        let short = (vec![0.0f32; 9], [2, 6, 2]);
        assert!(part_pcm(&[good, short]).is_none());
    }
}
