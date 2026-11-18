//! V6.3 (D-533, P224): the render worker's cut entries, apart from
//! `scene_api.rs`. `build_time_map` (D-551) validates a plan on the clip
//! (`validate_clip`) and builds its map (`timemap::build`); restoring a cut
//! calls it again (D-516). `validate_clip` is `validate_plan` with the clip's
//! duration, and also answers the cuts V-7 kept. A third `#[wasm_bindgen]
//! impl RenderSession` block gives the page the scene's joins and join points
//! (`video-source.ts`, P230).

use std::collections::{BTreeMap, BTreeSet};

use offcut_plan::timemap::{AppliedCut, BuildInput, Unplaced, build};
use offcut_plan::{Dropped, PlanConfig, ValidPlan};
use offcut_types::{
    Cut, CutKey, DurMs, EditPlan, ErrorCode, SilenceProfile, Span, TimeMap, Transcript, WordIdx,
};
use serde::{Deserialize, Serialize};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::scene_api::refused_name;
use crate::session::RenderSession;
use crate::{failure, from_js, to_js, word_edits};

/// What `validate_clip` takes: `validate_plan`'s input and the clip's duration.
#[derive(Deserialize)]
struct ClipCheckInput {
    transcript: Transcript,
    plan: EditPlan,
    #[serde(rename = "wordEdits")]
    word_edits: BTreeMap<String, String>,
    duration: DurMs,
}

/// What `build_time_map` takes (D-551), but the silence profile, which comes
/// as a `Float32Array` beside it, as `run_chain` and `assemble` take samples.
#[derive(Deserialize)]
struct TimeMapInput {
    transcript: Transcript,
    plan: EditPlan,
    #[serde(rename = "wordEdits")]
    word_edits: BTreeMap<String, String>,
    duration: DurMs,
    /// `EditState.cut_restores`: not applied.
    restores: BTreeSet<CutKey>,
    /// `EditState.filler_cuts`: `Words` cuts apply only when on.
    fillers: bool,
}

/// A cut V-7 kept, as the page reads it.
#[derive(Debug, PartialEq, Serialize)]
struct CutValue {
    key: CutKey,
    cut: Cut,
    removes: Span,
}

/// The text extras that passed, as `validate_plan` answers them.
#[derive(Debug, Default, PartialEq, Serialize)]
struct ExtrasValue {
    hook: Option<String>,
    post_caption: Option<String>,
    hashtags: Vec<String>,
}

/// What `validate_clip` answers: `validate_plan`'s `{ kept, dropped, extras }`
/// and the kept `cuts`, ascending; or `{ refused }`.
#[derive(Debug, PartialEq, Serialize)]
#[serde(untagged)]
enum ClipCheck {
    Valid {
        kept: u32,
        dropped: Vec<Dropped>,
        extras: ExtrasValue,
        cuts: Vec<CutValue>,
    },
    Refused {
        refused: &'static str,
    },
}

/// A cut `build` did not apply, and why.
#[derive(Debug, PartialEq, Serialize)]
struct UnplacedValue {
    key: CutKey,
    why: Unplaced,
}

/// What `build_time_map` answers (D-551).
#[derive(Debug, PartialEq, Serialize)]
struct TimeMapAnswer {
    #[serde(rename = "timeMap")]
    time_map: TimeMap,
    applied: Vec<AppliedCut>,
    unplaced: Vec<UnplacedValue>,
}

/// `validate_clip` on `plan`, or the name of why it was refused.
fn valid_on_clip(
    plan: EditPlan,
    transcript: &Transcript,
    edits: &BTreeMap<WordIdx, String>,
    duration: DurMs,
) -> Result<(ValidPlan, Vec<Dropped>), &'static str> {
    offcut_plan::validate_clip(plan, transcript, edits, &PlanConfig::default(), duration)
        .map_err(|rejected| refused_name(rejected.reason))
}

fn check_clip(input: ClipCheckInput) -> Result<ClipCheck, &'static str> {
    let edits = word_edits(input.word_edits).ok_or("ClipCheckInput")?;
    let (plan, dropped) = match valid_on_clip(input.plan, &input.transcript, &edits, input.duration)
    {
        Ok(valid) => valid,
        Err(refused) => return Ok(ClipCheck::Refused { refused }),
    };
    let kept = u32::try_from(plan.items().len()).map_err(|_| "ClipCheckInput")?;
    let valid = plan.extras();
    let extras = ExtrasValue {
        hook: valid.hook.clone(),
        post_caption: valid.post_caption.clone(),
        hashtags: valid.hashtags.clone(),
    };
    let cuts = plan
        .cuts()
        .iter()
        .map(|c| CutValue {
            key: c.key.clone(),
            cut: c.cut.clone(),
            removes: c.removes,
        })
        .collect();
    Ok(ClipCheck::Valid {
        kept,
        dropped,
        extras,
        cuts,
    })
}

/// D-551: the plan validated on the clip, its cuts placed on `silence` (one
/// loudness value per 10 ms, `silence_profile`'s), and the map. A refused
/// plan is a failure here: the page validated it first (`validate_clip`).
fn time_map_of(input: TimeMapInput, silence: &[f32]) -> Result<TimeMapAnswer, &'static str> {
    let edits = word_edits(input.word_edits).ok_or("TimeMapInput")?;
    let (plan, _) = valid_on_clip(input.plan, &input.transcript, &edits, input.duration)?;
    let silence = SilenceProfile {
        rms_db_10ms: silence.to_vec(),
    };
    let built = build(&BuildInput {
        cuts: plan.cuts(),
        restores: &input.restores,
        fillers: input.fillers,
        transcript: &input.transcript,
        silence: &silence,
        duration: input.duration,
    });
    let unplaced = built.unplaced.into_iter();
    Ok(TimeMapAnswer {
        time_map: built.map,
        applied: built.applied,
        unplaced: unplaced
            .map(|(key, why)| UnplacedValue { key, why })
            .collect(),
    })
}

/// V6.3 (P224): what V-7 keeps of a plan on a clip of `duration`, before the
/// page chooses it. `input` is `{ transcript, plan, wordEdits, duration }`;
/// the answer `{ kept, dropped, extras, cuts }` or `{ refused }`.
#[wasm_bindgen]
pub fn validate_clip(input: JsValue) -> Result<JsValue, JsValue> {
    let input: ClipCheckInput = from_js(input, "ClipCheckInput")?;
    let check = check_clip(input).map_err(|detail| failure(ErrorCode::Internal, detail))?;
    to_js(&check)
}

/// V6.3 (D-551): `input` is `{ transcript, plan, wordEdits, duration,
/// restores, fillers }` and `silence` the clip's silence profile; the answer
/// `{ timeMap, applied, unplaced: { key, why }[] }`, which `set_scene` takes
/// as `timeMap` and `appliedCuts`.
#[wasm_bindgen]
pub fn build_time_map(input: JsValue, silence: &[f32]) -> Result<JsValue, JsValue> {
    let input: TimeMapInput = from_js(input, "TimeMapInput")?;
    let answer =
        time_map_of(input, silence).map_err(|detail| failure(ErrorCode::Internal, detail))?;
    to_js(&answer)
}

#[wasm_bindgen]
impl RenderSession {
    /// V6.3 (P224): the program times where the scene's map joins two kept
    /// parts; empty before a scene is set and on the identity map.
    pub fn joins(&self) -> Vec<u32> {
        let scene = self.scene.as_ref();
        scene.map_or_else(Vec::new, |s| s.joins().iter().map(|j| j.get()).collect())
    }

    /// V6.3 (P224, TS §44.3): a short's join points on program time; empty
    /// before a scene is set and for a dropped clip.
    pub fn join_points(&self) -> Vec<u32> {
        let scene = self.scene.as_ref();
        scene.map_or_else(Vec::new, |s| {
            s.join_points().iter().map(|j| j.get()).collect()
        })
    }
}

#[cfg(test)]
mod tests {
    use offcut_plan::CATALOG_VERSION;
    use offcut_types::{OutMs, PlanSource, TimeMs};
    use serde_json::{Value, json};

    use super::*;

    /// Six words, a 2.4 s pause after the third, a 2.3 s one after the fifth;
    /// 12 s long. Three sentences, as `normalize_transcript` would end them.
    fn transcript() -> Transcript {
        let word = |text: &str, start: u32| json!({ "text": text, "start_ms": start, "end_ms": start + 400, "confidence": 1.0 });
        let sentence = |start: u32, end: u32, from: u32, to: u32| json!({ "words": { "start": start, "end": end }, "start_ms": from, "end_ms": to });
        serde_json::from_value(json!({
            "words": [
                word("We", 500), word("start", 1_000), word("here.", 1_500),
                word("Then", 4_300), word("this.", 5_300), word("Done.", 8_000),
            ],
            "sentences": [
                sentence(0, 3, 500, 1_900),
                sentence(3, 5, 4_300, 5_700),
                sentence(5, 6, 8_000, 8_400),
            ],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap()
    }

    fn plan(cuts: Vec<Cut>) -> EditPlan {
        EditPlan {
            cuts,
            ..EditPlan::empty_rules(CATALOG_VERSION)
        }
    }

    fn gap(after: u32) -> Cut {
        Cut::Gap {
            after: WordIdx::new(after),
            keep: DurMs::new(400),
        }
    }

    fn input(cuts: Vec<Cut>, change: impl FnOnce(&mut Value)) -> TimeMapInput {
        let mut value = json!({
            "transcript": transcript(),
            "plan": plan(cuts),
            "wordEdits": {},
            "duration": 12_000,
            "restores": [],
            "fillers": false,
        });
        change(&mut value);
        serde_json::from_value(value).unwrap()
    }

    /// Quiet everywhere: every edge snaps where it asks.
    const QUIET: [f32; 1_200] = [-70.0; 1_200];

    #[test]
    fn build_time_map_applies_the_plans_cuts_and_answers_the_map() {
        let answer = time_map_of(input(vec![gap(2), gap(4)], |_| {}), &QUIET).unwrap();
        let keys: Vec<&str> = answer.applied.iter().map(|c| c.key.as_str()).collect();
        assert_eq!(keys, ["gap:2", "gap:4"]);
        assert_eq!(answer.unplaced, []);
        let removed: u32 = answer
            .applied
            .iter()
            .map(|c| c.removed.end.get() - c.removed.start.get())
            .sum();
        assert_eq!(answer.time_map.out_duration(), DurMs::new(12_000 - removed));
        assert_eq!(answer.time_map.joins().len(), 2);
        // The words either side of a join keep their order and their times
        // relative to the join.
        assert_eq!(
            answer.time_map.to_out(TimeMs::new(500)),
            Some(OutMs::new(500))
        );
        let json = serde_json::to_value(&answer).unwrap();
        assert!(json.get("timeMap").is_some() && json.get("applied").is_some());
        assert_eq!(json.pointer("/applied/0/kind"), Some(&json!("gap")));
    }

    #[test]
    fn a_restored_cut_is_not_applied_and_restoring_all_is_the_identity() {
        let one = input(vec![gap(2), gap(4)], |v| v["restores"] = json!(["gap:2"]));
        let answer = time_map_of(one, &QUIET).unwrap();
        let keys: Vec<&str> = answer.applied.iter().map(|c| c.key.as_str()).collect();
        assert_eq!(keys, ["gap:4"]);
        let all = input(vec![gap(2), gap(4)], |v| {
            v["restores"] = json!(["gap:2", "gap:4"]);
        });
        let answer = time_map_of(all, &QUIET).unwrap();
        assert_eq!(answer.time_map, TimeMap::identity(DurMs::new(12_000)));
        assert_eq!(answer.applied, []);
    }

    #[test]
    fn a_cut_too_short_to_place_is_unplaced_with_its_reason() {
        // As `timemap_build.rs` does it: "Done." ends at 8,400, the trail keeps
        // 400 and the clip is 8,810 long. The grid point 8,766 is louder than
        // 8,800, so the trail starts at 8,800 and 10 ms remain, under `CUT_XFADE`.
        let trail = Cut::Trail {
            keep: DurMs::new(400),
        };
        let mut silence = vec![-70.0f32; 881];
        silence[876] = -20.0;
        let clip = input(vec![trail], |v| v["duration"] = json!(8_810));
        let answer = time_map_of(clip, &silence).unwrap();
        assert_eq!(answer.applied, []);
        assert_eq!(answer.time_map, TimeMap::identity(DurMs::new(8_810)));
        let json = serde_json::to_value(&answer.unplaced).unwrap();
        assert_eq!(json, json!([{ "key": "trail", "why": "too_short" }]));
    }

    #[test]
    fn a_refused_plan_or_a_bad_input_is_a_failure_detail() {
        let refused = input(vec![], |v| v["plan"]["format"] = json!(2));
        assert_eq!(time_map_of(refused, &QUIET), Err("PlanFormat"));
        let bad = input(vec![], |v| v["wordEdits"] = json!({ "01": "x" }));
        assert_eq!(time_map_of(bad, &QUIET), Err("TimeMapInput"));
        // A bad key among the restores is not an input at all.
        let value = json!({
            "transcript": transcript(), "plan": plan(vec![]), "wordEdits": {},
            "duration": 12_000, "restores": ["gap:02"], "fillers": false,
        });
        assert!(serde_json::from_value::<TimeMapInput>(value).is_err());
    }

    #[test]
    fn validate_clip_answers_the_kept_cuts_beside_validate_plans_answer() {
        let check = |plan: EditPlan| {
            let value = json!({
                "transcript": transcript(), "plan": plan, "wordEdits": {}, "duration": 12_000,
            });
            check_clip(serde_json::from_value(value).unwrap()).unwrap()
        };
        let ClipCheck::Valid { kept, cuts, .. } = check(plan(vec![gap(2), gap(4)])) else {
            panic!("refused");
        };
        assert_eq!(kept, 0);
        let keys: Vec<&str> = cuts.iter().map(|c| c.key.as_str()).collect();
        assert_eq!(keys, ["gap:2", "gap:4"]);
        // A rules plan's `Words` cut is dropped (V-7 step 1), with its reason.
        let words = Cut::Words {
            range: offcut_types::WordRange {
                start: WordIdx::new(3),
                end: WordIdx::new(4),
            },
            why: offcut_types::CutWhy::Filler,
        };
        let ClipCheck::Valid { dropped, cuts, .. } = check(plan(vec![words])) else {
            panic!("refused");
        };
        assert_eq!((dropped.len(), cuts.len()), (1, 0));
        let mut newer = plan(vec![]);
        newer.format = 2;
        assert_eq!(
            check(newer),
            ClipCheck::Refused {
                refused: "PlanFormat"
            }
        );
        let model = EditPlan {
            source: PlanSource::Model {
                provider: "test".to_owned(),
                model: "test".to_owned(),
            },
            ..plan(vec![gap(2)])
        };
        let ClipCheck::Valid { cuts, .. } = check(model) else {
            panic!("refused");
        };
        assert_eq!(cuts.len(), 1);
    }
}
