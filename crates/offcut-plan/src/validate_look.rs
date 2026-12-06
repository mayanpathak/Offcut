//! V6.6b (v6.6bimplementation D-662, D-664): what validation gains for
//! catalog 4, beside `validate.rs`, which is not edited.
//!
//! - `admit`: V-1 for a stored plan of catalog 4. `validate` and
//!   `validate_clip` refuse a plan stamped above `CATALOG_VERSION`, and their
//!   tests say so; a caller that reads catalog 4 passes its plan through
//!   `admit` first. Which kinds are then kept is V-2's, by the config's
//!   catalog (`PlanConfig::for_catalog`): a plan of catalog 4 read at catalog
//!   2 keeps its old kinds and loses the rest (TS §41.3 rule 7).
//! - `params`: the checks and the resolved params of catalog 4's own kinds,
//!   one arm a kind, called from `validate_params.rs`' dispatch. A kind
//!   answers `NotInThisBuild` until the prompt that makes it drawable writes
//!   its arm; it has no row before that, so V-2 has dropped it already.

use offcut_text::Token;
use offcut_types::{EditPlan, EventParams, ItemParams, PlanItem, TimeMs, Transcript};

use crate::catalog::{CATALOG_VERSION, ItemSpec};
use crate::catalog_look::CATALOG_LOOK;
use crate::validate::DropReason;

/// A plan stamped exactly `CATALOG_LOOK` as `validate` reads it: stamped
/// `CATALOG_VERSION`, with nothing else changed. Any other plan comes back
/// as it is, so a plan stamped 3, or 5 and above, is still refused by V-1.
pub fn admit(mut plan: EditPlan) -> EditPlan {
    if plan.catalog == CATALOG_LOOK {
        plan.catalog = CATALOG_VERSION;
    }
    plan
}

/// The resolved params and the marks of an item of one of catalog 4's own
/// kinds (V-3 to V-5 for it), or why it is dropped.
pub(crate) fn params(
    item: &PlanItem,
    _row: &ItemSpec,
    _tokens: &[Token],
    _t: &Transcript,
) -> Result<(EventParams, Vec<TimeMs>), DropReason> {
    match &item.params {
        ItemParams::ListBuilder { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::NumberMoment { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::QuoteCard { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::Versus { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::DefinitionCard { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::StepTracker { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::Timeline { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::Checklist { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::ShapeFrame { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::Transition { .. } => Err(DropReason::NotInThisBuild),
        ItemParams::EndCard { .. } => Err(DropReason::NotInThisBuild),
        // Catalog 2's kinds are resolved in `validate_params.rs`; none is sent here.
        ItemParams::Detected(_)
        | ItemParams::NumberReveal { .. }
        | ItemParams::ListReveal { .. }
        | ItemParams::FromTo { .. }
        | ItemParams::KeywordPop { .. }
        | ItemParams::Emphasis { .. }
        | ItemParams::PunchIn { .. }
        | ItemParams::IconPop { .. }
        | ItemParams::Emoji { .. }
        | ItemParams::HookTitle { .. } => Err(DropReason::ParamsMismatch),
    }
}

#[cfg(test)]
mod tests {
    use offcut_text::{RawWord, normalize_transcript};
    use offcut_types::{EventId, EventKind, WordIdx, WordRange};
    use serde_json::json;

    use super::*;
    use crate::catalog::spec;

    #[test]
    fn a_plan_stamped_4_is_read_as_catalog_2_and_nothing_else_changes() {
        let mut stored = EditPlan::empty_rules(CATALOG_LOOK);
        stored.extras.post_caption = Some("as stored".to_owned());
        let admitted = admit(stored.clone());
        assert_eq!(admitted.catalog, CATALOG_VERSION);
        assert_eq!(
            admitted,
            EditPlan {
                catalog: CATALOG_VERSION,
                ..stored
            }
        );
    }

    #[test]
    fn every_other_stamp_comes_back_as_it_is() {
        for stamp in [0, 1, 2, 3, 5, 6, u32::MAX] {
            let plan = EditPlan::empty_rules(stamp);
            assert_eq!(admit(plan.clone()), plan, "{stamp}");
        }
    }

    fn item(kind: EventKind, params: serde_json::Value) -> PlanItem {
        let name = serde_json::to_value(kind).unwrap();
        PlanItem {
            id: EventId::new(1),
            kind,
            anchors: WordRange {
                start: WordIdx::new(0),
                end: WordIdx::new(4),
            },
            params: serde_json::from_value(json!({ "kind": name, "params": params })).unwrap(),
            confidence: None,
        }
    }

    /// P293: no kind of catalog 4 is in this build yet. A kind's prompt takes
    /// its line out of this list with its arm.
    #[test]
    fn each_kind_of_catalog_4_is_not_in_this_build_yet() {
        let words = ["Rent", "or", "buy", "today."];
        let raw = (0u32..)
            .zip(words)
            .map(|(i, text)| RawWord {
                text: text.to_owned(),
                start_ms: 500 + i * 400,
                end_ms: 800 + i * 400,
                confidence: 1.0,
            })
            .collect();
        let t = normalize_transcript(raw, "test");
        let row = spec(EventKind::Emoji).unwrap();
        let words = json!({ "start": 0, "end": 2 });
        let point = json!({ "at": 1, "label": "rent" });
        let items = [
            item(
                EventKind::ListBuilder,
                json!({ "header": "Two ways", "items": [point] }),
            ),
            item(
                EventKind::NumberMoment,
                json!({ "value": { "words": words }, "form": "count", "label": null }),
            ),
            item(EventKind::QuoteCard, json!({ "quote": words })),
            item(
                EventKind::Versus,
                json!({ "left": "rent", "right": "buy", "left_value": null, "right_value": null }),
            ),
            item(
                EventKind::DefinitionCard,
                json!({ "term": "rent", "gloss": "paying to stay" }),
            ),
            item(EventKind::StepTracker, json!({ "steps": [point] })),
            item(EventKind::Timeline, json!({ "points": [point] })),
            item(EventKind::Checklist, json!({ "items": [point] })),
            item(EventKind::ShapeFrame, json!({ "shape": "circle" })),
            item(
                EventKind::Transition,
                json!({ "at": 2, "kind": "circle_wipe" }),
            ),
            item(EventKind::EndCard, json!({ "cta": "Buy today" })),
        ];
        for item in &items {
            assert_eq!(
                params(item, row, &[], &t),
                Err(DropReason::NotInThisBuild),
                "{:?}",
                item.kind
            );
        }
    }

    #[test]
    fn a_kind_of_catalog_2_is_never_resolved_here() {
        let t = normalize_transcript(Vec::new(), "test");
        let row = spec(EventKind::KeywordPop).unwrap();
        let pop = item(EventKind::KeywordPop, json!({ "word": 1 }));
        assert_eq!(params(&pop, row, &[], &t), Err(DropReason::ParamsMismatch));
    }
}
