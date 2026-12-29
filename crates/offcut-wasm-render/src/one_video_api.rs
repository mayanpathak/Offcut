//! App (docs/app D-1015, D-1017, §6.8b; P513): the door of one video for the
//! render worker, beside `pick_short`'s (`asked_api.rs`): the spec of a
//! recording that stays one, or why there is none
//! (`offcut_plan::one_video`). Stateless; no request leaves the device.

use offcut_plan::{PickRefused, pick_one_video as pick};
use offcut_types::{DurMs, ONE_VIDEO_MAX, ShortId, ShortSpec, Transcript};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::{from_js, to_js};

/// What `pick_one_video` takes: the master transcript, the source's length
/// and the id the spec takes.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct OneVideoInput {
    transcript: Transcript,
    duration: DurMs,
    id: u32,
}

/// What it answers, in `pick_short`'s shape.
#[derive(Debug, PartialEq, Serialize)]
#[serde(untagged)]
enum OneVideoCheck {
    Made { short: ShortSpec },
    Refused { refused: PickRefused },
}

fn made(input: &OneVideoInput) -> OneVideoCheck {
    let id = ShortId::new(input.id);
    match pick(&input.transcript, input.duration, id, ONE_VIDEO_MAX) {
        Ok(short) => OneVideoCheck::Made { short },
        Err(refused) => OneVideoCheck::Refused { refused },
    }
}

/// `input` is `{ transcript, duration, id }`: `{ short: ShortSpec }`, one part
/// over the whole recording, or `{ refused: "too_long" | "too_few_words" |
/// "outside" }`.
#[wasm_bindgen]
pub fn pick_one_video(input: JsValue) -> Result<JsValue, JsValue> {
    let input: OneVideoInput = from_js(input, "PickOneVideoInput")?;
    to_js(&made(&input))
}

#[cfg(test)]
mod tests {
    use offcut_types::{Confidence, Sentence, TimeMs, Word, WordIdx, WordRange};

    use super::*;

    #[test]
    fn the_page_s_object_is_read_and_answered_as_a_spec_or_a_reason() {
        let words: Vec<Word> = (0..60u32)
            .map(|i| Word {
                text: "talk".to_owned(),
                start_ms: TimeMs::new(i * 2_000),
                end_ms: TimeMs::new(i * 2_000 + 300),
                confidence: Confidence::new(1.0).unwrap(),
            })
            .collect();
        let t = Transcript {
            sentences: vec![Sentence {
                words: WordRange {
                    start: WordIdx::new(0),
                    end: WordIdx::new(60),
                },
                start_ms: words[0].start_ms,
                end_ms: words[59].end_ms,
            }],
            words,
            numbers: vec![],
            model_version: "test".into(),
        };
        let input = |duration: u32| -> OneVideoInput {
            serde_json::from_value(
                serde_json::json!({ "transcript": t, "duration": duration, "id": 1 }),
            )
            .unwrap()
        };
        let wire = serde_json::to_value(made(&input(120_000))).unwrap();
        assert_eq!(wire["short"]["id"], 1);
        assert_eq!(wire["short"]["assembly"]["parts"][0]["src"]["end"], 120_000);
        let wire = serde_json::to_value(made(&input(300_001))).unwrap();
        assert_eq!(wire, serde_json::json!({ "refused": "too_long" }));
        let unknown = serde_json::json!({ "transcript": t, "duration": 1, "id": 1, "limit": 2 });
        assert!(serde_json::from_value::<OneVideoInput>(unknown).is_err());
    }
}
