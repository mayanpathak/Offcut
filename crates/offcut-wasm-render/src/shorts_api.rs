//! V6.4 (§6, D-602, P254): the Director's stateless entries for the render
//! worker. `shorts_request_of` is the one request builder (the bytes P253's
//! real calls sent); `validate_shorts` keeps what S-1 to S-10 and S-6b keep
//! of a plan, topped up from the rules (S-10); `shorts_from_rules` is the
//! list without AI. Each takes the master transcript and the whole source's
//! silence profile (one value per 10 ms, `silence_profile_16k`'s); the
//! limits are the product's (`ShortsConfig::new`) for the source's duration.
//! A sentence's energy (D-572) is worked out here from the same profile, so
//! the page never computes it.

use offcut_plan::{ShortsConfig, ShortsRejected, rules_top_up, sentence_energy};
use offcut_types::{
    DetectedEvent, DroppedShort, DurMs, ShortSpec, ShortsPlan, SilenceProfile, Transcript,
};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::{from_js, to_js};

/// What `shorts_from_rules` takes beside the profile.
#[derive(Deserialize)]
struct RulesInput {
    transcript: Transcript,
    events: Vec<DetectedEvent>,
    duration: DurMs,
}

/// What `validate_shorts` takes beside the profile: the plan to check, and
/// what the rules' top-up needs.
#[derive(Deserialize)]
struct ValidateInput {
    plan: ShortsPlan,
    transcript: Transcript,
    events: Vec<DetectedEvent>,
    duration: DurMs,
}

/// What `validate_shorts` answers: the shorts kept (ids `0..`) and the
/// drafted ones dropped, by index; or the whole plan refused (S-1), by name.
#[derive(Debug, PartialEq, Serialize)]
#[serde(untagged)]
enum ShortsCheck {
    Kept {
        shorts: Vec<ShortSpec>,
        dropped: Vec<DroppedShort>,
    },
    Refused {
        refused: &'static str,
    },
}

fn profile_of(silence: &[f32]) -> SilenceProfile {
    SilenceProfile {
        rms_db_10ms: silence.to_vec(),
    }
}

fn check(input: ValidateInput, profile: &SilenceProfile) -> ShortsCheck {
    let cfg = ShortsConfig::new(input.duration);
    let t = &input.transcript;
    let energy = sentence_energy(t, profile);
    let top_up = rules_top_up(t, &input.events, &energy, profile, &cfg);
    match offcut_plan::validate_shorts(input.plan, t, profile, &cfg, top_up) {
        Ok((shorts, dropped)) => ShortsCheck::Kept { shorts, dropped },
        Err(ShortsRejected::Format { .. }) => ShortsCheck::Refused { refused: "Format" },
    }
}

fn rules(input: &RulesInput, profile: &SilenceProfile) -> ShortsPlan {
    let cfg = ShortsConfig::new(input.duration);
    let energy = sentence_energy(&input.transcript, profile);
    offcut_plan::shorts_from_rules(&input.transcript, &input.events, &energy, profile, &cfg)
}

/// D-602: the `ShortsRequest` of `master` (a `Transcript`), with each
/// sentence's energy and pause from `silence`. Only called with the AI
/// switch on (D-595).
#[wasm_bindgen]
pub fn shorts_request_of(master: JsValue, silence: &[f32]) -> Result<JsValue, JsValue> {
    let master: Transcript = from_js(master, "Transcript")?;
    to_js(&offcut_plan::shorts_request_of(
        &master,
        &profile_of(silence),
    ))
}

/// `input` is `{ plan: ShortsPlan, transcript, events, duration }`: `{
/// shorts: ShortSpec[], dropped: DroppedShort[] }`, or `{ refused: "Format" }`
/// when the plan's format is not this version's (S-1).
#[wasm_bindgen]
pub fn validate_shorts(input: JsValue, silence: &[f32]) -> Result<JsValue, JsValue> {
    let input: ValidateInput = from_js(input, "ValidateShortsInput")?;
    to_js(&check(input, &profile_of(silence)))
}

/// `input` is `{ transcript, events, duration }`: the rules list as a
/// `ShortsPlan` (`source: "rules"`), for `validate_shorts` like any other.
#[wasm_bindgen]
pub fn shorts_from_rules(input: JsValue, silence: &[f32]) -> Result<JsValue, JsValue> {
    let input: RulesInput = from_js(input, "ShortsRulesInput")?;
    to_js(&rules(&input, &profile_of(silence)))
}

#[cfg(test)]
mod tests {
    use offcut_types::{Confidence, PlanSource, Sentence, TimeMs, Word, WordIdx, WordRange};

    use super::*;

    /// `n` sentences of 4 s, each of eight 400 ms words a sentence-end word
    /// last, with a 1 s pause between sentences; the profile loud under words.
    fn talk(n: u32) -> (Transcript, SilenceProfile, DurMs) {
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
        let duration = n * 5_000;
        let mut rms_db_10ms = vec![-100.0; usize::try_from(duration / 10).unwrap()];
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
        (t, SilenceProfile { rms_db_10ms }, DurMs::new(duration))
    }

    #[test]
    fn the_rules_list_is_validated_whole_and_a_wrong_format_is_refused_by_name() {
        let (t, profile, duration) = talk(60);
        let input = RulesInput {
            transcript: t.clone(),
            events: vec![],
            duration,
        };
        let plan = rules(&input, &profile);
        assert_eq!(plan.source, PlanSource::Rules);
        assert!(!plan.shorts.is_empty());
        let drafted = plan.shorts.len();

        let checked = check(
            ValidateInput {
                plan: plan.clone(),
                transcript: t.clone(),
                events: vec![],
                duration,
            },
            &profile,
        );
        let ShortsCheck::Kept { shorts, dropped } = checked else {
            panic!("refused");
        };
        assert_eq!(shorts.len(), drafted);
        assert!(dropped.is_empty());
        assert_eq!(shorts[0].id().get(), 0);

        let wrong = ShortsPlan { format: 99, ..plan };
        let refused = check(
            ValidateInput {
                plan: wrong,
                transcript: t,
                events: vec![],
                duration,
            },
            &profile,
        );
        assert_eq!(refused, ShortsCheck::Refused { refused: "Format" });
    }

    #[test]
    fn an_empty_plan_is_topped_up_from_the_rules() {
        let (t, profile, duration) = talk(60);
        let empty = ShortsPlan {
            format: offcut_types::SHORTS_FORMAT,
            source: PlanSource::Model {
                provider: "deepseek".into(),
                model: "m".into(),
            },
            shorts: vec![],
        };
        let checked = check(
            ValidateInput {
                plan: empty,
                transcript: t,
                events: vec![],
                duration,
            },
            &profile,
        );
        let ShortsCheck::Kept { shorts, .. } = checked else {
            panic!("refused");
        };
        assert!(!shorts.is_empty());
        assert!(shorts.iter().all(|s| *s.source() == PlanSource::Rules));
    }
}
