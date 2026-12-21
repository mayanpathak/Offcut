//! The AI plan (TS §40.7, v6.2implementation §7.1): what the client sends to
//! `POST /plan` and what it gets back. The request holds the ASR words, never
//! the person's edits (TS §40.7); the server forwards them to the AI provider
//! and keeps none of them (P-14).

use offcut_types::{DurMs, EditPlan, TimeMs, WordRange};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

// V6.7 (v6.7implementation D-748, D-750, DC-34): the music ask and its answer.
use offcut_types::MusicAnswer;
// V6.8 (P405, D-871): a B-roll row's words, as every word of the API.
use offcut_types::WordIdx;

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
    /// V6.7 (D-748, DC-34): the music ask, sent only with `music` on and
    /// catalog 4. Left out of the body while `None`, so every body of before
    /// V6.7 is unchanged byte for byte; `deny_unknown_fields` still refuses
    /// any other field (and an API without V6.7 refuses this one, D-751).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub music: Option<MusicAsk>,
    /// V6.8 (D-868, DC-48): the B-roll ask, sent only with `layers` on and a
    /// labelled clip, or `stock_broll` on. Left out while `None`, so every
    /// body of before V6.8 is unchanged byte for byte.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub broll: Option<BrollAsk>,
}

/// V6.8 (D-868, D-871): the person's labelled clips, each under an alias made
/// for this one request, and whether a stock search may be suggested. No id,
/// file name, picture or sound: a label only (plan §15.4).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct BrollAsk {
    /// At most 50 (`BROLL_CLIPS_MOST` on the server), else 400.
    pub clips: Vec<BrollClip>,
    pub stock: bool,
}

/// V6.8 (D-871): one labelled clip as the model reads it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct BrollClip {
    /// `a1`, `a2` …: made for this request; the page alone knows the clip.
    pub alias: String,
    pub kind: BrollClipKind,
    /// The person's label, at most 40 characters, else 400.
    pub label: String,
}

/// V6.8: what a labelled clip is.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum BrollClipKind {
    Video,
    Picture,
}

/// V6.8 (D-871, DC-48): one row of the model's B-roll answer, as the server
/// kept it: the words (half-open, as every range of words) and **either** a
/// clip's alias **or** a stock search.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct BrollPick {
    /// `[start, end]`: `start` is the first word, `end` one past the last.
    pub words: [WordIdx; 2],
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub clip: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub search: Option<String>,
}

/// V6.7 (D-748): what the client adds to a plan request with `music` on: the
/// library it holds and the one number the server cannot compute from the
/// words, the voice's loudness range (D-746). No frame, sound or file name.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct MusicAsk {
    /// The client's `MUSIC_LIBRARY`; another than the server's is refused (409).
    pub library: u32,
    /// The voice's loudness range in LU; left out when not measured (under 3 s).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub loudness_range_lu: Option<f32>,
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
    /// V6.7 (D-750, DC-34): the model's music answer, only to a request that
    /// carried `music`; left out when `None`, so the answer to any other
    /// request is unchanged byte for byte.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub music: Option<MusicAnswer>,
    /// V6.8 (D-870, DC-48): the B-roll rows the server kept, only to a
    /// request that carried `broll` (an empty list when none was right); left
    /// out when `None`, so the answer to any other request is unchanged.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub broll: Option<Vec<BrollPick>>,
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

    /// V6.7 (D-748, DC-34): a request without `music` is written byte for byte
    /// as the base's types wrote it (the two bodies above are the base's own
    /// output: its tests hold them); `music` reads when given and is written
    /// only when present; a malformed one is refused.
    #[test]
    fn a_request_without_music_is_unchanged_byte_for_byte() {
        let base = r#"{"catalog":4,"duration":1000,"words":[{"text":"Hi.","start":0,"end":300,"energy_z":0.5,"pitch_z":-0.25}],"sentences":[{"start":0,"end":1}],"cuts":true}"#;
        let parsed: PlanRequest = serde_json::from_str(base).unwrap();
        assert_eq!(parsed.music, None);
        assert_eq!(serde_json::to_string(&parsed).unwrap(), base);
        let v62 = r#"{"catalog":2,"duration":1000,"words":[],"sentences":[]}"#;
        let parsed: PlanRequest = serde_json::from_str(v62).unwrap();
        assert_eq!(serde_json::to_string(&parsed).unwrap(), v62);

        let with = base.replace(
            r#""cuts":true"#,
            r#""cuts":true,"music":{"library":1,"loudness_range_lu":6.5}"#,
        );
        let parsed: PlanRequest = serde_json::from_str(&with).unwrap();
        assert_eq!(
            parsed.music,
            Some(MusicAsk {
                library: 1,
                loudness_range_lu: Some(6.5)
            })
        );
        assert_eq!(serde_json::to_string(&parsed).unwrap(), with);
        let unmeasured = base.replace(r#""cuts":true"#, r#""cuts":true,"music":{"library":1}"#);
        let parsed: PlanRequest = serde_json::from_str(&unmeasured).unwrap();
        assert_eq!(
            parsed.music,
            Some(MusicAsk {
                library: 1,
                loudness_range_lu: None
            })
        );
        assert_eq!(serde_json::to_string(&parsed).unwrap(), unmeasured);
        for bad in [
            r#""music":{"library":1,"pcm":[]}"#,
            r#""music":{"loudness_range_lu":3}"#,
            r#""music":"calm""#,
        ] {
            let body = base.replace(r#""cuts":true"#, &format!(r#""cuts":true,{bad}"#));
            assert!(serde_json::from_str::<PlanRequest>(&body).is_err(), "{bad}");
        }
    }

    /// V6.7 (D-750, DC-34): an answer without `music` is written as the base's
    /// two fields, in order, byte for byte (a recorded catalog-4 answer); with
    /// one, `music` follows them; a malformed one is refused.
    #[test]
    fn an_answer_without_music_is_unchanged_byte_for_byte() {
        let recorded: serde_json::Value =
            serde_json::from_str(include_str!("../../../fixtures/plans/look-a01.json")).unwrap();
        let plan: EditPlan = serde_json::from_value(recorded["plan"].clone()).unwrap();
        let base = format!(
            r#"{{"plan":{},"plans_remaining":39}}"#,
            serde_json::to_string(&plan).unwrap()
        );
        let parsed: PlanResponse = serde_json::from_str(&base).unwrap();
        assert_eq!(parsed.music, None);
        assert_eq!(serde_json::to_string(&parsed).unwrap(), base);
        let creator = PlanResponse {
            plan: plan.clone(),
            plans_remaining: None,
            music: None,
            broll: None,
        };
        assert_eq!(
            serde_json::to_string(&creator).unwrap(),
            format!(
                r#"{{"plan":{},"plans_remaining":null}}"#,
                serde_json::to_string(&plan).unwrap()
            )
        );

        let with = format!(
            r#"{{"plan":{},"plans_remaining":39,"music":{{"energy":"calm","tracks":["calm-lofi"]}}}}"#,
            serde_json::to_string(&plan).unwrap()
        );
        let parsed: PlanResponse = serde_json::from_str(&with).unwrap();
        assert_eq!(parsed.music.as_ref().map(|m| m.tracks.len()), Some(1));
        assert_eq!(serde_json::to_string(&parsed).unwrap(), with);
        let empty = with.replace(r#"["calm-lofi"]"#, "[]");
        assert!(serde_json::from_str::<PlanResponse>(&empty).is_err());
    }

    /// V6.8 (D-868, DC-48): `broll` reads when given and is written only when
    /// present, after `music`; a malformed one is refused; the answer's rows
    /// write only the member they hold.
    #[test]
    fn the_broll_ask_and_its_rows_are_optional_members() {
        let base = r#"{"catalog":4,"duration":1000,"words":[],"sentences":[],"cuts":true}"#;
        let with = base.replace(
            r#""cuts":true"#,
            r#""cuts":true,"music":{"library":1},"broll":{"clips":[{"alias":"a1","kind":"video","label":"my office"}],"stock":true}"#,
        );
        let parsed: PlanRequest = serde_json::from_str(&with).unwrap();
        let ask = parsed.broll.clone().unwrap();
        assert_eq!(ask.clips[0].kind, BrollClipKind::Video);
        assert!(ask.stock);
        assert_eq!(serde_json::to_string(&parsed).unwrap(), with);
        for bad in [
            r#""broll":{"clips":[],"stock":true,"ids":[]}"#,
            r#""broll":{"clips":[{"alias":"a1","kind":"film","label":"x"}],"stock":false}"#,
            r#""broll":{"clips":[{"alias":"a1","kind":"video","label":"x","file":"a.mp4"}],"stock":false}"#,
            r#""broll":{"stock":true}"#,
        ] {
            let body = base.replace(r#""cuts":true"#, &format!(r#""cuts":true,{bad}"#));
            assert!(serde_json::from_str::<PlanRequest>(&body).is_err(), "{bad}");
        }

        let rows = vec![
            BrollPick {
                words: [WordIdx::new(41), WordIdx::new(45)],
                clip: Some("a1".to_owned()),
                search: None,
            },
            BrollPick {
                words: [WordIdx::new(88), WordIdx::new(92)],
                clip: None,
                search: Some("city at night".to_owned()),
            },
        ];
        assert_eq!(
            serde_json::to_string(&rows).unwrap(),
            r#"[{"words":[41,45],"clip":"a1"},{"words":[88,92],"search":"city at night"}]"#
        );
    }
}
