//! V6.6b (v6.6bimplementation D-662, D-664): what validation gains for
//! catalog 4, beside `validate.rs`, which is not edited.
//!
//! - `admit`: V-1 for a stored plan of catalog 4. `validate` and
//!   `validate_clip` refuse a plan stamped above `CATALOG_VERSION`, and their
//!   tests say so; a caller that reads catalog 4 passes its plan through
//!   `admit` first. Which kinds are then kept is V-2's, by the config's
//!   catalog (`PlanConfig::for_catalog`): a plan of catalog 4 read at catalog
//!   2 keeps its old kinds and loses the rest (TS §41.3 rule 7).
//! - `written_in`: whether an item uses only what a catalog holds. The
//!   server's parse leaves out an item that does not (D-690), so a request of
//!   catalog 2 is answered with exactly the items a build of before V6.6b
//!   could read: that build's types had no name for the rest.
//! - `params`: the checks and the resolved params of catalog 4's own kinds,
//!   one arm a kind, called from `validate_params.rs`' dispatch. A kind
//!   answers `NotInThisBuild` until the prompt that makes it drawable writes
//!   its arm; it has no row before that, so V-2 has dropped it already.

use offcut_text::Token;
use offcut_types::{
    EditPlan, EmojiPlace, EventKind, EventParams, ItemParams, PlanItem, TimeMs, Transcript,
};

use crate::catalog::{CATALOG_VERSION, ItemSpec, ParamTy};
use crate::catalog_look::{CATALOG_LOOK, spec_at};
use crate::validate::DropReason;
use crate::validate_params::kind_of_params;

/// A plan stamped exactly `CATALOG_LOOK` as `validate` reads it: stamped
/// `CATALOG_VERSION`, with nothing else changed. Any other plan comes back
/// as it is, so a plan stamped 3, or 5 and above, is still refused by V-1.
pub fn admit(mut plan: EditPlan) -> EditPlan {
    if plan.catalog == CATALOG_LOOK {
        plan.catalog = CATALOG_VERSION;
    }
    plan
}

/// Whether `item` is written only with what `catalog` holds: its kind has a
/// row there, its params are of a kind that has a row there (whichever arm
/// they are written in), and an emoji's place is one that catalog's `emoji`
/// row offers. Nothing here checks the item against a transcript, a producer
/// or a limit: an item whose params are another kind's is `validate`'s to drop,
/// as it was before V6.6b.
pub fn written_in(catalog: u32, item: &PlanItem) -> bool {
    let has = |kind: EventKind| spec_at(catalog, kind).is_some();
    has(item.kind) && has(kind_of_params(&item.params)) && place_offered(catalog, &item.params)
}

/// An emoji's place is among the values of the catalog's `emoji` row; params
/// without a place pass.
fn place_offered(catalog: u32, params: &ItemParams) -> bool {
    let (ItemParams::Emoji { place, .. } | ItemParams::Detected(EventParams::Emoji { place, .. })) =
        params
    else {
        return true;
    };
    let name = match place {
        EmojiPlace::Beside => "beside",
        EmojiPlace::Under => "under",
        EmojiPlace::Big => "big",
    };
    spec_at(catalog, EventKind::Emoji).is_some_and(|row| {
        row.params.iter().any(|param| {
            param.name == "place"
                && matches!(param.ty, ParamTy::Enum(values) if values.contains(&name))
        })
    })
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
        for item in &items_of_catalog_4() {
            assert_eq!(
                params(item, row, &[], &t),
                Err(DropReason::NotInThisBuild),
                "{:?}",
                item.kind
            );
        }
    }

    /// One item of each of catalog 4's own kinds, as a model writes them.
    fn items_of_catalog_4() -> [PlanItem; 11] {
        let words = json!({ "start": 0, "end": 2 });
        let point = json!({ "at": 1, "label": "rent" });
        [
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
        ]
    }

    #[test]
    fn a_kind_of_catalog_2_is_never_resolved_here() {
        let t = normalize_transcript(Vec::new(), "test");
        let row = spec(EventKind::KeywordPop).unwrap();
        let pop = item(EventKind::KeywordPop, json!({ "word": 1 }));
        assert_eq!(params(&pop, row, &[], &t), Err(DropReason::ParamsMismatch));
    }

    /// One item of each of catalog 2's kinds, as a model writes them.
    fn items_of_catalog_2() -> [PlanItem; 9] {
        let words = json!({ "start": 0, "end": 2 });
        [
            item(
                EventKind::NumberReveal,
                json!({ "value": { "words": words }, "label": null }),
            ),
            item(
                EventKind::ListReveal,
                json!({ "header": null, "items": [{ "at": 1, "label": "rent" }] }),
            ),
            item(
                EventKind::FromTo,
                json!({ "from": { "words": words }, "to": { "words": words }, "label": null }),
            ),
            item(EventKind::KeywordPop, json!({ "word": 1 })),
            item(
                EventKind::Emphasis,
                json!({ "word": 1, "treatment": "colour", "size": "normal" }),
            ),
            item(
                EventKind::PunchIn,
                json!({ "scale": "mild", "motion": "snap" }),
            ),
            item(EventKind::IconPop, json!({ "word": 1, "icon": "calendar" })),
            item(
                EventKind::Emoji,
                json!({ "word": 1, "emoji": "fire", "place": "under" }),
            ),
            item(EventKind::HookTitle, json!({ "accent": 0 })),
        ]
    }

    #[test]
    fn every_item_of_catalog_2_is_written_in_both_catalogs() {
        for item in &items_of_catalog_2() {
            assert!(written_in(CATALOG_VERSION, item), "{:?}", item.kind);
            assert!(written_in(CATALOG_LOOK, item), "{:?}", item.kind);
        }
    }

    #[test]
    fn an_item_of_a_kind_without_a_row_is_not_written_in_that_catalog() {
        for item in &items_of_catalog_4() {
            assert!(!written_in(CATALOG_VERSION, item), "{:?}", item.kind);
            // P293: catalog 4 has no row of its own yet. A kind's prompt changes its line.
            assert_eq!(
                written_in(CATALOG_LOOK, item),
                spec_at(CATALOG_LOOK, item.kind).is_some(),
                "{:?}",
                item.kind
            );
        }
    }

    /// What a build of before V6.6b could not read is left out at catalog 2
    /// wherever the new name sits: in the params of an old kind, in the
    /// detector's arm, or as an emoji's place.
    #[test]
    fn a_new_name_inside_an_item_of_an_old_kind_is_not_catalog_2_s() {
        let quote = items_of_catalog_4()
            .into_iter()
            .find(|item| item.kind == EventKind::QuoteCard)
            .unwrap();
        let old_kind_new_params = PlanItem {
            kind: EventKind::Emoji,
            ..quote.clone()
        };
        assert!(!written_in(CATALOG_VERSION, &old_kind_new_params));
        let new_kind_old_params = PlanItem {
            kind: EventKind::QuoteCard,
            ..item(EventKind::KeywordPop, json!({ "word": 1 }))
        };
        assert!(!written_in(CATALOG_VERSION, &new_kind_old_params));
        let detected_new = PlanItem {
            kind: EventKind::KeywordPop,
            params: ItemParams::Detected(EventParams::QuoteCard {
                text: "Rent or buy".to_owned(),
            }),
            ..quote
        };
        assert!(!written_in(CATALOG_VERSION, &detected_new));
        let big = item(
            EventKind::Emoji,
            json!({ "word": 1, "emoji": "fire", "place": "big" }),
        );
        assert!(!written_in(CATALOG_VERSION, &big));
        // Catalog 4's `emoji` row offers `big` from P310 on; until then it is not catalog 4's.
        assert!(!written_in(CATALOG_LOOK, &big));
        let ItemParams::Emoji { word, emoji, place } = big.params.clone() else {
            panic!("an emoji item");
        };
        let detected_big = PlanItem {
            params: ItemParams::Detected(EventParams::Emoji { word, emoji, place }),
            ..big
        };
        assert!(!written_in(CATALOG_VERSION, &detected_big));
    }

    /// As before V6.6b: the parse keeps an item whose params are another old
    /// kind's, or the detector's; `validate` drops it with its reason.
    #[test]
    fn an_item_of_old_names_only_is_catalog_2_s_whatever_it_mixes() {
        let mixed = PlanItem {
            kind: EventKind::Emoji,
            ..item(EventKind::KeywordPop, json!({ "word": 1 }))
        };
        assert!(written_in(CATALOG_VERSION, &mixed));
        let detected = PlanItem {
            params: ItemParams::Detected(EventParams::KeywordPop {
                word: WordIdx::new(1),
            }),
            ..mixed
        };
        assert!(written_in(CATALOG_VERSION, &detected));
    }
}
