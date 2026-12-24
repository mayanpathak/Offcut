//! (V6.4) The Director's route (TS §45.2-§45.3, v6.4implementation §10,
//! D-573, D-579, D-580): what the client sends to `POST /shorts` and
//! `POST /shorts/allowance`, and what it gets back. The request holds the
//! master transcript's sentences as transcribed, sent only with the AI switch
//! on (P-15, D-595); the server forwards them to the provider and keeps none
//! of them (P-14). `shots` (V6.5) and `memory` (V6.10) join later as optional
//! fields with `#[serde(default)]`.

use offcut_types::{DurMs, ShortsPlan};
// The request is built by `offcut-plan` (D-602), which may not depend on this
// crate (TS §7), so it is defined in `offcut-types` and re-exported here (P251).
pub use offcut_types::{SHORTS_MAX_SENTENCES, SHORTS_WANT, ShortsRequest, ShortsSentence};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The answer of `POST /shorts`: the model's shorts as the server read them,
/// not yet validated (the client runs `validate_shorts`, INV-25).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ShortsResponse {
    pub plan: ShortsPlan,
    /// Long videos left this month on a quota that blocks (Free); `None` on Creator.
    pub long_videos_remaining: Option<u32>,
}

/// The body of `POST /shorts/allowance`: the client's SHA-256 of the source's
/// `sourceHashPrefix`, 64 lower-case hex characters, and the source's
/// duration. The server keys its grant by `SHA-256(user_id ‖ prefix_hash ‖
/// duration_ms)` (D-599), so the allowance needs the duration to find the
/// same key (P252, as read: D-580's struct had the hash alone), and never
/// stores the hash as it is.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ShortsAllowanceRequest {
    pub prefix_hash: String,
    pub duration: DurMs,
}

/// The answer of `POST /shorts/allowance` (D-580), asked before any work: no AI.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ShortsAllowanceResponse {
    /// Long videos left this month (Free); `None` on Creator.
    pub long_videos_remaining: Option<u32>,
    /// This source already has its grant this month, so it costs none.
    pub this_source_granted: bool,
}

#[cfg(test)]
mod tests {
    use offcut_types::{
        Label, PartDraft, PartRole, PlanSource, SHORTS_FORMAT, SentenceIdx, SentenceRange,
        ShortDraft, ShortStyle,
    };

    use offcut_types::SourceMs;

    use super::*;

    fn request() -> ShortsRequest {
        ShortsRequest {
            duration: DurMs::new(1_500_000),
            sentences: vec![
                ShortsSentence {
                    text: "Here is the claim.".to_owned(),
                    start: SourceMs::new(1_200),
                    end: SourceMs::new(2_900),
                    energy_z: 1.25,
                    pause_before: DurMs::new(0),
                },
                ShortsSentence {
                    text: "And the proof.".to_owned(),
                    start: SourceMs::new(3_400),
                    end: SourceMs::new(4_100),
                    energy_z: -0.5,
                    pause_before: DurMs::new(500),
                },
            ],
            want: SHORTS_WANT,
            wish: None,
        }
    }

    #[test]
    fn a_request_round_trips_with_integer_times() {
        let r = request();
        let json = serde_json::to_string(&r).unwrap();
        assert!(json.contains("\"start\":1200,\"end\":2900,\"energy_z\":1.25,\"pause_before\":0"));
        assert_eq!(serde_json::from_str::<ShortsRequest>(&json).unwrap(), r);
    }

    #[test]
    fn unknown_fields_are_refused() {
        let mut v = serde_json::to_value(request()).unwrap();
        v["shots"] = serde_json::json!([]);
        assert!(serde_json::from_value::<ShortsRequest>(v).is_err());
        let mut v = serde_json::to_value(request()).unwrap();
        v["sentences"][0]["pitch_z"] = serde_json::json!(0.0);
        assert!(serde_json::from_value::<ShortsRequest>(v).is_err());
        let allowance = serde_json::json!({ "prefix_hash": "ab", "duration": 3, "size": 9 });
        assert!(serde_json::from_value::<ShortsAllowanceRequest>(allowance).is_err());
    }

    #[test]
    fn a_response_and_the_allowance_round_trip() {
        let response = ShortsResponse {
            plan: ShortsPlan {
                format: SHORTS_FORMAT,
                source: PlanSource::Model {
                    provider: "deepseek".to_owned(),
                    model: "deepseek-reasoner".to_owned(),
                },
                shorts: vec![ShortDraft {
                    title: Label::new("The claim and its proof".to_owned()),
                    style: ShortStyle::Story,
                    parts: vec![PartDraft {
                        sentences: SentenceRange {
                            start: SentenceIdx::new(0),
                            end: SentenceIdx::new(2),
                        },
                        role: PartRole::Body,
                    }],
                    why: Label::new("One point, made and proved.".to_owned()),
                }],
            },
            long_videos_remaining: Some(0),
        };
        let json = serde_json::to_string(&response).unwrap();
        assert_eq!(
            serde_json::from_str::<ShortsResponse>(&json).unwrap(),
            response
        );

        let ask = ShortsAllowanceRequest {
            prefix_hash: "0".repeat(64),
            duration: DurMs::new(1_500_000),
        };
        let json = serde_json::to_string(&ask).unwrap();
        assert_eq!(
            serde_json::from_str::<ShortsAllowanceRequest>(&json).unwrap(),
            ask
        );
        let answer = ShortsAllowanceResponse {
            long_videos_remaining: None,
            this_source_granted: true,
        };
        let json = serde_json::to_string(&answer).unwrap();
        assert_eq!(
            json,
            "{\"long_videos_remaining\":null,\"this_source_granted\":true}"
        );
        assert_eq!(
            serde_json::from_str::<ShortsAllowanceResponse>(&json).unwrap(),
            answer
        );
    }
}
