//! The AI plan (TS §40.7, v6.2implementation §7.1): what the client sends to
//! `POST /plan` and what it gets back. The request holds the ASR words, never
//! the person's edits (TS §40.7); the server forwards them to the AI provider
//! and keeps none of them (P-14).

use offcut_types::{DurMs, EditPlan, TimeMs, WordRange};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// One word of the transcript, with how it was said.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct PlanWord {
    pub text: String,
    pub start: TimeMs,
    pub end: TimeMs,
    /// How much louder than the speaker's average, in standard deviations.
    pub energy_z: f32,
    /// How much higher than the speaker's average, in standard deviations.
    pub pitch_z: f32,
}

/// The body of `POST /plan`: one clip's transcript.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct PlanRequest {
    /// The client's `CATALOG_VERSION`; another than the server's is refused (409).
    pub catalog: u32,
    pub duration: DurMs,
    pub words: Vec<PlanWord>,
    /// Each sentence's words, in order.
    pub sentences: Vec<WordRange>,
    /// V6.3 (D-530, F-8): `true` asks for prompt v3, with cuts; `false`, the
    /// default, is v2. Left out of the body while `false`, so a V6.2 client's
    /// body is unchanged; `deny_unknown_fields` still refuses any other field.
    #[serde(default, skip_serializing_if = "is_false")]
    #[ts(optional, as = "Option<bool>")]
    pub cuts: bool,
}

/// The serde skip of `PlanRequest.cuts`: `false` is not written.
fn is_false(cuts: &bool) -> bool {
    !*cuts
}

/// The answer of `POST /plan`: the model's plan as the server read it, not
/// yet validated (the client validates it, INV-21).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct PlanResponse {
    pub plan: EditPlan,
    /// The plans left this month on a quota that blocks (Free); `None` on Creator.
    pub plans_remaining: Option<u32>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_request_reads_and_refuses_an_unknown_field() {
        let good = r#"{"catalog":2,"duration":1000,"words":[{"text":"Hi.","start":0,"end":300,"energy_z":0.5,"pitch_z":-0.25}],"sentences":[{"start":0,"end":1}]}"#;
        let parsed: PlanRequest = serde_json::from_str(good).unwrap();
        assert_eq!(serde_json::to_string(&parsed).unwrap(), good);
        let edited = good.replace(r#""sentences""#, r#""edits":{},"sentences""#);
        assert!(serde_json::from_str::<PlanRequest>(&edited).is_err());
        let extra_word = good.replace(r#""pitch_z":-0.25"#, r#""pitch_z":-0.25,"hidden":true"#);
        assert!(serde_json::from_str::<PlanRequest>(&extra_word).is_err());
    }

    /// V6.3 (D-530, F-8): `cuts` reads when given, defaults to `false`, and is
    /// written only when `true`; a V6.2 body is unchanged byte for byte.
    #[test]
    fn the_cuts_field_is_optional_and_written_only_when_true() {
        let v62 = r#"{"catalog":2,"duration":1000,"words":[],"sentences":[]}"#;
        let parsed: PlanRequest = serde_json::from_str(v62).unwrap();
        assert!(!parsed.cuts);
        assert_eq!(serde_json::to_string(&parsed).unwrap(), v62);
        let off = v62.replace(r#""sentences":[]"#, r#""sentences":[],"cuts":false"#);
        let parsed: PlanRequest = serde_json::from_str(&off).unwrap();
        assert_eq!(serde_json::to_string(&parsed).unwrap(), v62);
        let on = v62.replace(r#""sentences":[]"#, r#""sentences":[],"cuts":true"#);
        let parsed: PlanRequest = serde_json::from_str(&on).unwrap();
        assert!(parsed.cuts);
        assert_eq!(serde_json::to_string(&parsed).unwrap(), on);
        let wrong = v62.replace(r#""sentences":[]"#, r#""sentences":[],"cuts":"yes""#);
        assert!(serde_json::from_str::<PlanRequest>(&wrong).is_err());
    }
}
