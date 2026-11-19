//! V6.3 (P236a, the founder's CP 2b answer): the transcript as the voice has
//! it, for the page's cuts path. `offcut_plan::heard::heard_words` moves each
//! word's edges to the quiet stretches of the clip's silence profile; the
//! page then plans, cuts and draws captions on it, and stores the
//! recogniser's transcript.

use offcut_types::{DurMs, SilenceProfile, Transcript};
use serde::Deserialize;
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::{from_js, to_js};

/// What `heard_transcript` takes beside the profile.
#[derive(Deserialize)]
struct HeardInput {
    transcript: Transcript,
    duration: DurMs,
}

/// `input` is `{ transcript, duration }` and `silence` the clip's silence
/// profile (one loudness value per 10 ms, `silence_profile`'s); the answer is
/// the transcript with its words' edges where the voice has them.
#[wasm_bindgen]
pub fn heard_transcript(input: JsValue, silence: &[f32]) -> Result<JsValue, JsValue> {
    let input: HeardInput = from_js(input, "HeardInput")?;
    let silence = SilenceProfile {
        rms_db_10ms: silence.to_vec(),
    };
    to_js(&offcut_plan::heard::heard_words(
        &input.transcript,
        &silence,
        input.duration,
    ))
}
