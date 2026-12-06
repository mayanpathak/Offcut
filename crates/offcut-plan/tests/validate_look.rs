//! V6.6b (v6.6bimplementation D-662, D-664): validation by catalog, through
//! `validate` and `validate_clip`. A plan of catalog 2 validates the same
//! under the config of either catalog; a stored plan stamped 4 is read through
//! `admit`; a kind with no row in the config's catalog is dropped and the rest
//! of the plan is kept. `tests/validate.rs` and `validate_v62.rs` are not
//! touched: V-1 inside `validate` still refuses a stamp above 2.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::collections::{BTreeMap, BTreeSet};

use offcut_plan::validate_look::admit;
use offcut_plan::{
    CATALOG_LOOK, CATALOG_VERSION, DropReason, Dropped, PlanConfig, RejectReason, ValidPlan,
    catalog, catalog_look, spec_at, validate, validate_clip,
};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    Cut, DurMs, EditPlan, EmojiId, EmojiPlace, EmphasisSize, EventId, EventKind, IconId,
    ItemParams, Label, PlanItem, PlanSource, QuantityRef, Transcript, Treatment, WordIdx,
    WordRange, ZoomMotion, ZoomScale,
};
use serde_json::json;

/// "Here is one trick. I saved 10 hours a week. You batch every edit on
/// Sunday. Then you rest for a day.": 22 words, word `i` from `500 + 700 i`
/// for 300 ms.
fn transcript() -> Transcript {
    let words = [
        "Here", "is", "one", "trick.", "I", "saved", "10", "hours", "a", "week.", "You", "batch",
        "every", "edit", "on", "Sunday.", "Then", "you", "rest", "for", "a", "day.",
    ];
    let words = (0u32..)
        .zip(words)
        .map(|(i, text)| RawWord {
            text: text.to_owned(),
            start_ms: 500 + i * 700,
            end_ms: 800 + i * 700,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(words, "test")
}

fn at(start: u32, end: u32) -> WordRange {
    WordRange {
        start: WordIdx::new(start),
        end: WordIdx::new(end),
    }
}

fn label(text: &str) -> Label {
    serde_json::from_value(json!(text)).unwrap()
}

fn item(id: u64, kind: EventKind, anchors: WordRange, params: ItemParams) -> PlanItem {
    PlanItem {
        id: EventId::new(id),
        kind,
        anchors,
        params,
        confidence: None,
    }
}

fn emphasis(id: u64, word: u32) -> PlanItem {
    let params = ItemParams::Emphasis {
        word: WordIdx::new(word),
        treatment: Treatment::Colour,
        size: EmphasisSize::Normal,
    };
    item(id, EventKind::Emphasis, at(word, word + 1), params)
}

fn icon(id: u64, word: u32) -> PlanItem {
    let params = ItemParams::IconPop {
        word: WordIdx::new(word),
        icon: IconId::Calendar,
    };
    item(id, EventKind::IconPop, at(word, word + 1), params)
}

fn emoji(id: u64, word: u32) -> PlanItem {
    let params = ItemParams::Emoji {
        word: WordIdx::new(word),
        emoji: EmojiId::Fire,
        place: EmojiPlace::Under,
    };
    item(id, EventKind::Emoji, at(word, word + 1), params)
}

/// A model's plan of catalog 2: one of each kind a model may write, and
/// items that break V-3, V-6 and the kind's own distance, so every drop path
/// of the row lookups is walked.
fn plan_of_catalog_2() -> EditPlan {
    let mut plan = EditPlan::empty_rules(CATALOG_VERSION);
    plan.source = PlanSource::Model {
        provider: "deepseek".to_owned(),
        model: "test".to_owned(),
    };
    plan.extras.hook = Some(label("One trick saves hours"));
    let number = ItemParams::NumberReveal {
        value: QuantityRef { words: at(6, 8) },
        label: Some(label("saved")),
    };
    let zoom = ItemParams::PunchIn {
        scale: ZoomScale::Mild,
        motion: ZoomMotion::Snap,
    };
    plan.items = vec![
        item(
            1,
            EventKind::HookTitle,
            at(0, 22),
            ItemParams::HookTitle { accent: 1 },
        ),
        item(2, EventKind::NumberReveal, at(6, 8), number),
        emphasis(3, 3),
        item(4, EventKind::PunchIn, at(11, 13), zoom),
        // Just after the number, in its zone: dropped.
        icon(5, 8),
        icon(6, 13),
        // Just after the icon before it: dropped.
        icon(7, 14),
        emoji(8, 19),
        // Outside the transcript: dropped.
        emphasis(9, 40),
    ];
    plan
}

fn run(plan: EditPlan, cfg: &PlanConfig) -> (ValidPlan, Vec<Dropped>) {
    validate(plan, &transcript(), &BTreeMap::new(), cfg).unwrap()
}

fn kinds(valid: &ValidPlan) -> BTreeSet<EventKind> {
    valid.items().iter().map(|item| item.kind).collect()
}

fn reasons(dropped: &[Dropped]) -> Vec<(Option<EventKind>, DropReason)> {
    dropped.iter().map(|d| (d.kind, d.reason)).collect()
}

/// One item of each of catalog 4's own kinds, as a model writes them.
fn items_of_catalog_4(first_id: u64) -> Vec<PlanItem> {
    let words = json!({ "start": 12, "end": 16 });
    let point = json!({ "at": 13, "label": "batch" });
    let wire = [
        (
            EventKind::ListBuilder,
            json!({ "header": "One trick", "items": [point] }),
        ),
        (
            EventKind::NumberMoment,
            json!({ "value": { "words": { "start": 6, "end": 8 } }, "form": "count", "label": null }),
        ),
        (EventKind::QuoteCard, json!({ "quote": words })),
        (
            EventKind::Versus,
            json!({ "left": "edit", "right": "batch", "left_value": null, "right_value": null }),
        ),
        (
            EventKind::DefinitionCard,
            json!({ "term": "batch", "gloss": "every edit on Sunday" }),
        ),
        (EventKind::StepTracker, json!({ "steps": [point] })),
        (EventKind::Timeline, json!({ "points": [point] })),
        (EventKind::Checklist, json!({ "items": [point] })),
        (EventKind::ShapeFrame, json!({ "shape": "circle" })),
        (
            EventKind::Transition,
            json!({ "at": 12, "kind": "circle_wipe" }),
        ),
        (EventKind::EndCard, json!({ "cta": "batch every edit" })),
    ];
    (first_id..)
        .zip(wire)
        .map(|(id, (kind, params))| {
            let name = serde_json::to_value(kind).unwrap();
            let params = serde_json::from_value(json!({ "kind": name, "params": params })).unwrap();
            item(id, kind, at(12, 18), params)
        })
        .collect()
}

#[test]
fn the_default_config_is_catalog_2_s() {
    assert_eq!(
        PlanConfig::default(),
        PlanConfig::for_catalog(CATALOG_VERSION)
    );
    assert_eq!(PlanConfig::default().catalog, CATALOG_VERSION);
    assert_eq!(PlanConfig::for_catalog(CATALOG_LOOK).catalog, CATALOG_LOOK);
}

#[test]
fn a_plan_of_catalog_2_validates_the_same_under_both_configs() {
    let old = run(plan_of_catalog_2(), &PlanConfig::default());
    let look = run(plan_of_catalog_2(), &PlanConfig::for_catalog(CATALOG_LOOK));
    assert_eq!(old, look);
    // The plan is not a trivial one: items of six kinds are kept and three are dropped.
    assert_eq!(
        kinds(&old.0),
        BTreeSet::from([
            EventKind::NumberReveal,
            EventKind::Emphasis,
            EventKind::PunchIn,
            EventKind::IconPop,
            EventKind::Emoji,
            EventKind::HookTitle,
        ])
    );
    assert_eq!(old.0.items().len(), 6);
    assert_eq!(
        reasons(&old.1),
        [
            (Some(EventKind::Emphasis), DropReason::AnchorsOutOfRange),
            (Some(EventKind::IconPop), DropReason::ZoneTaken),
            (Some(EventKind::IconPop), DropReason::TooClose),
        ]
    );
}

#[test]
fn a_clip_s_plan_of_catalog_2_validates_the_same_under_both_configs() {
    let plan = || {
        let mut plan = plan_of_catalog_2();
        plan.cuts = vec![
            Cut::Lead {
                keep: DurMs::new(150),
            },
            Cut::Trail {
                keep: DurMs::new(250),
            },
        ];
        plan
    };
    let (t, edits, duration) = (transcript(), BTreeMap::new(), DurMs::new(16_000));
    let old = validate_clip(plan(), &t, &edits, &PlanConfig::default(), duration).unwrap();
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let look = validate_clip(plan(), &t, &edits, &cfg, duration).unwrap();
    assert_eq!(old, look);
    assert_eq!(old.0.cuts().len(), 2, "{:?}", old.1);
}

#[test]
fn a_plan_stamped_4_is_accepted_through_admit() {
    let stored = || EditPlan {
        catalog: CATALOG_LOOK,
        ..plan_of_catalog_2()
    };
    let t = transcript();
    for cfg in [PlanConfig::for_catalog(CATALOG_LOOK), PlanConfig::default()] {
        // Without `admit`, V-1 is as before V6.6b under either config.
        let refused = validate(stored(), &t, &BTreeMap::new(), &cfg).unwrap_err();
        assert_eq!(refused.reason, RejectReason::Catalog);
        // Through it, the plan is read, and reads as the same plan stamped 2.
        let read = run(admit(stored()), &cfg);
        assert_eq!(read, run(plan_of_catalog_2(), &cfg));
        let clip = validate_clip(
            admit(stored()),
            &t,
            &BTreeMap::new(),
            &cfg,
            DurMs::new(16_000),
        );
        assert!(clip.is_ok());
    }
}

#[test]
fn a_stamp_of_3_or_above_4_is_still_refused() {
    let t = transcript();
    for stamp in [3, 5, 6, u32::MAX] {
        for cfg in [PlanConfig::for_catalog(CATALOG_LOOK), PlanConfig::default()] {
            let plan = EditPlan {
                catalog: stamp,
                ..plan_of_catalog_2()
            };
            let refused = validate(admit(plan), &t, &BTreeMap::new(), &cfg).unwrap_err();
            assert_eq!(refused.reason, RejectReason::Catalog, "{stamp}");
        }
    }
}

/// D-662, D-664: at catalog 2 a kind of catalog 4 has no row, so V-2 drops it
/// (`UnknownKind`, the reason catalog 2's code gives a kind without a row) and
/// every other item of the plan is kept as if it were not there.
#[test]
fn an_unknown_kind_at_catalog_2_is_dropped_and_the_rest_is_kept() {
    let cfg = PlanConfig::default();
    let without = run(plan_of_catalog_2(), &cfg);
    let mut plan = plan_of_catalog_2();
    plan.items.extend(items_of_catalog_4(100));
    let (valid, dropped) = run(plan, &cfg);
    assert_eq!(valid, without.0);
    let new: Vec<(Option<EventKind>, DropReason)> = reasons(&dropped)
        .into_iter()
        .filter(|(kind, _)| kind.is_some_and(|kind| spec_at(CATALOG_VERSION, kind).is_none()))
        .collect();
    assert_eq!(new.len(), 11);
    for (kind, reason) in &new {
        assert_eq!(*reason, DropReason::UnknownKind, "{kind:?}");
    }
    assert_eq!(dropped.len(), without.1.len() + 11);
}

/// D-664 (TS §41.3 rule 7): a stored plan of catalog 4 opened by a build
/// without the look keeps its nine old kinds and loses the rest.
#[test]
fn a_plan_of_catalog_4_read_at_catalog_2_keeps_its_old_kinds() {
    let mut stored = plan_of_catalog_2();
    stored.catalog = CATALOG_LOOK;
    stored.items.extend(items_of_catalog_4(100));
    let (valid, dropped) = run(admit(stored), &PlanConfig::for_catalog(CATALOG_VERSION));
    assert_eq!(valid, run(plan_of_catalog_2(), &PlanConfig::default()).0);
    let lost = dropped
        .iter()
        .filter(|d| d.reason == DropReason::UnknownKind)
        .count();
    assert_eq!(lost, 11);
}

/// P293: catalog 4 has no row of its own yet, so its config drops the same
/// kinds as catalog 2's. This test is for the time before the first row: the
/// prompt that adds a row replaces it (the first assertion says so).
#[test]
fn no_kind_of_catalog_4_is_kept_before_its_row() {
    assert_eq!(
        catalog_look(),
        catalog(),
        "catalog 4 has a row of its own: replace this test with what now holds"
    );
    let mut plan = plan_of_catalog_2();
    plan.catalog = CATALOG_LOOK;
    plan.items.extend(items_of_catalog_4(100));
    let look = run(admit(plan.clone()), &PlanConfig::for_catalog(CATALOG_LOOK));
    let old = run(admit(plan), &PlanConfig::default());
    assert_eq!(look, old);
    assert_eq!(kinds(&look.0).len(), 6);
}
