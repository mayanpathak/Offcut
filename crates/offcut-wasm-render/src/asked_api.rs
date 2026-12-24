//! V6.9 (v6.9implementation §6.3, D-925, D-926, P433): the doors of a wish
//! for the render worker. `shorts_request_asked` is the request for a part
//! of the video, with the list that leads its sentences back to the master's;
//! `validate_shorts_asked` is what is kept of an answer when the person asked
//! for something (`offcut_plan::shorts_asked`). Each takes one object and
//! answers one, and the whole source's silence profile (one value per 10 ms),
//! as the doors of `shorts_api.rs` do. Stateless.

use offcut_plan::{Asked, AskedShorts, ShortsRejected};
use offcut_types::{SentenceIdx, ShortsPlan, SilenceProfile, Transcript};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::{from_js, to_js};

/// What `shorts_request_asked` takes beside the profile.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RequestInput {
    master: Transcript,
    asked: Asked,
}

/// What `validate_shorts_asked` takes beside the profile: the answer, the
/// request's `map`, the master transcript and what was asked.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ValidateInput {
    plan: ShortsPlan,
    map: Vec<SentenceIdx>,
    transcript: Transcript,
    asked: Asked,
}

/// What `validate_shorts_asked` answers: `AskedShorts`, or the whole answer
/// refused (S-1), by name.
#[derive(Debug, PartialEq, Serialize)]
#[serde(untagged)]
enum AskedCheck {
    Kept(AskedShorts),
    Refused { refused: &'static str },
}

fn profile_of(silence: &[f32]) -> SilenceProfile {
    SilenceProfile {
        rms_db_10ms: silence.to_vec(),
    }
}

fn check(input: ValidateInput, profile: &SilenceProfile) -> AskedCheck {
    let ValidateInput {
        plan,
        map,
        transcript,
        asked,
    } = input;
    match offcut_plan::validate_asked(plan, &map, &transcript, profile, &asked) {
        Ok(kept) => AskedCheck::Kept(kept),
        Err(ShortsRejected::Format { .. }) => AskedCheck::Refused { refused: "Format" },
    }
}

/// `input` is `{ master: Transcript, asked: Asked }`: `{ request:
/// ShortsRequest, map: number[] }`, the request for `asked.part` (the whole
/// video without one) and the master's index of each of its sentences.
#[wasm_bindgen]
pub fn shorts_request_asked(input: JsValue, silence: &[f32]) -> Result<JsValue, JsValue> {
    let input: RequestInput = from_js(input, "ShortsRequestAskedInput")?;
    to_js(&offcut_plan::shorts_request_asked(
        &input.master,
        &profile_of(silence),
        &input.asked,
    ))
}

/// `input` is `{ plan: ShortsPlan, map: number[], transcript, asked: Asked }`:
/// `{ shorts: ShortSpec[], dropped: DroppedShort[], left_out: ("length" |
/// "have")[] }`, or `{ refused: "Format" }` when the plan's format is not
/// this version's (S-1).
#[wasm_bindgen]
pub fn validate_shorts_asked(input: JsValue, silence: &[f32]) -> Result<JsValue, JsValue> {
    let input: ValidateInput = from_js(input, "ValidateShortsAskedInput")?;
    to_js(&check(input, &profile_of(silence)))
}

#[cfg(test)]
mod tests {
    use offcut_types::{Confidence, PlanSource, Sentence, TimeMs, Word, WordIdx, WordRange};

    use super::*;

    /// `n` sentences of 4 s, each of eight 400 ms words, a sentence-end word
    /// last, 1 s between sentences; the profile loud under the words.
    fn talk(n: u32) -> (Transcript, SilenceProfile) {
        let mut words = Vec::new();
        let mut sentences = Vec::new();
        for s in 0..n {
            let start = s * 5_000;
            let first = u32::try_from(words.len()).unwrap();
            for w in 0..8u32 {
                let at = start + w * 500;
                let text = if w == 7 {
                    format!("end{s}.")
                } else {
                    format!("word{s}x{w}")
                };
                words.push(Word {
                    text,
                    start_ms: TimeMs::new(at),
                    end_ms: TimeMs::new(at + 400),
                    confidence: Confidence::new(1.0).unwrap(),
                });
            }
            sentences.push(Sentence {
                words: WordRange {
                    start: WordIdx::new(first),
                    end: WordIdx::new(first + 8),
                },
                start_ms: TimeMs::new(start),
                end_ms: TimeMs::new(start + 3_900),
            });
        }
        let mut rms_db_10ms = vec![-100.0; usize::try_from(n * 500).unwrap()];
        for w in &words {
            let (a, b) = (w.start_ms.get() / 10, w.end_ms.get() / 10);
            for v in &mut rms_db_10ms[usize::try_from(a).unwrap()..usize::try_from(b).unwrap()] {
                *v = -20.0;
            }
        }
        let t = Transcript {
            words,
            sentences,
            numbers: vec![],
            model_version: "test".into(),
        };
        (t, SilenceProfile { rms_db_10ms })
    }

    #[test]
    fn the_pages_objects_are_read_and_an_answer_goes_through_both_doors() {
        let (t, profile) = talk(40);
        let asked = r#"{"part":{"start":10,"end":30},"want":2,"wish":{"kind":"moments"},"have":[],"first_id":7}"#;
        let asked_wire: serde_json::Value = serde_json::from_str(asked).unwrap();
        let asked: Asked = serde_json::from_value(asked_wire.clone()).unwrap();
        let request = offcut_plan::shorts_request_asked(&t, &profile, &asked);
        assert_eq!(request.request.sentences.len(), 20);
        assert_eq!(request.request.want, 2);

        // The answer names the request's sentences 0..5: the master's 10..15.
        let plan = r#"{"format":1,"source":{"kind":"rules"},"shorts":[{"title":"A title","style":"story",
            "parts":[{"sentences":{"start":0,"end":5},"role":"body"}],"why":"A point."}]}"#;
        let mut plan: ShortsPlan = serde_json::from_str(plan).unwrap();
        plan.format = offcut_types::SHORTS_FORMAT;
        plan.source = PlanSource::Model {
            provider: "deepseek".into(),
            model: "m".into(),
        };
        let input = serde_json::json!({
            "plan": plan, "map": request.map, "transcript": t, "asked": asked_wire,
        });
        let input: ValidateInput = serde_json::from_value(input).unwrap();
        let wrong = ValidateInput {
            plan: ShortsPlan {
                format: 99,
                ..input.plan.clone()
            },
            map: input.map.clone(),
            transcript: input.transcript.clone(),
            asked: input.asked.clone(),
        };
        let AskedCheck::Kept(kept) = check(input, &profile) else {
            panic!("refused");
        };
        assert_eq!(kept.shorts.len(), 1);
        assert_eq!(kept.shorts[0].id().get(), 7);
        assert_eq!(kept.shorts[0].ranges()[0].start.get(), 10);
        let wire = serde_json::to_value(AskedCheck::Kept(kept)).unwrap();
        assert!(wire["shorts"].is_array() && wire["dropped"].is_array());
        assert_eq!(wire["left_out"], serde_json::json!([]));

        assert_eq!(
            check(wrong, &profile),
            AskedCheck::Refused { refused: "Format" }
        );
    }
}
