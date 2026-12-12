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

use offcut_plan::validate_look::{admit, quote_text, quotes_as_edited, wipes_kept};
// P321e (D-711): the text moment's own rule, after `validate`.
use offcut_plan::validate_moment::{anchors_mended, moments_kept};
use offcut_plan::validate_shape::frames_kept;
use offcut_plan::{
    CATALOG_LOOK, CATALOG_VERSION, DropReason, Dropped, PlanConfig, RejectReason, ValidPlan,
    catalog, catalog_look, spec_at, validate, validate_clip,
};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    Cut, DurMs, EditPlan, EmojiId, EmojiPlace, EmphasisSize, EventId, EventKind, EventParams,
    IconId, ItemParams, Label, ListItem, NumberForm, PlanItem, PlanSource, QuantityRef, ShapeId,
    TimeMs, Transcript, TransitionId, Treatment, Unit, WordIdx, WordRange, ZoomMotion, ZoomScale,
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
    // "10 hours": outside these items' anchors.
    let number = json!({ "words": { "start": 6, "end": 8 } });
    let wire = [
        (
            EventKind::ListBuilder,
            json!({ "header": "One trick", "items": [point] }),
        ),
        (
            EventKind::NumberMoment,
            json!({ "value": number, "form": "count", "label": null }),
        ),
        (EventKind::QuoteCard, json!({ "quote": words })),
        (
            EventKind::Versus,
            json!({ "left": "edit", "right": "batch", "left_value": number, "right_value": number }),
        ),
        (
            EventKind::DefinitionCard,
            json!({ "term": "batch", "gloss": "every 20 edits on Sunday" }),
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
        // P321e: its words run into the next sentence (and its key is outside them).
        (EventKind::KineticMoment, json!({ "key": 2, "also": null })),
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
    assert_eq!(new.len(), 12);
    for (kind, reason) in &new {
        assert_eq!(*reason, DropReason::UnknownKind, "{kind:?}");
    }
    assert_eq!(dropped.len(), without.1.len() + 12);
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
    assert_eq!(lost, 12);
}

/// The kinds of catalog 4 that have a row (each from its own prompt on).
fn rowed() -> Vec<EventKind> {
    catalog_look()
        .iter()
        .map(|row| row.kind)
        .filter(|kind| spec_at(CATALOG_VERSION, *kind).is_none())
        .collect()
}

/// P298 (replaces P293's "no kind of catalog 4 is kept before its row"):
/// under catalog 4's config a kind is read by its row once it has one, and a
/// kind without a row is still dropped as unknown; under catalog 2's config
/// every kind of catalog 4 is unknown, whatever rows catalog 4 has.
#[test]
fn a_kind_of_catalog_4_is_read_only_under_its_catalog_and_only_with_a_row() {
    assert_ne!(catalog_look(), catalog(), "catalog 4 has rows of its own");
    assert_eq!(
        rowed(),
        [
            EventKind::ListBuilder,
            EventKind::NumberMoment,
            EventKind::QuoteCard,
            EventKind::Versus,
            EventKind::DefinitionCard,
            EventKind::StepTracker,
            EventKind::Timeline,
            EventKind::Checklist,
            EventKind::ShapeFrame,
            EventKind::Transition,
            EventKind::EndCard,
            EventKind::KineticMoment
        ]
    );
    let mut plan = plan_of_catalog_2();
    plan.catalog = CATALOG_LOOK;
    plan.items.extend(items_of_catalog_4(100));
    let look = run(admit(plan.clone()), &PlanConfig::for_catalog(CATALOG_LOOK));
    let old = run(admit(plan), &PlanConfig::default());
    let unknown = |dropped: &[Dropped]| {
        dropped
            .iter()
            .filter(|d| d.reason == DropReason::UnknownKind)
            .count()
    };
    assert_eq!(unknown(&old.1), 12);
    assert_eq!(unknown(&look.1), 12 - rowed().len());
    // The old kinds are kept as under catalog 2's config, whatever else is read.
    for item in old.0.items() {
        assert!(look.0.items().contains(item), "{:?}", item.kind);
    }
    // `items_of_catalog_4`'s list has one point: read by its row, and dropped by it.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::ListBuilder)
                && d.reason == DropReason::ParamsMismatch)
    );
    // P318: its steps are one point, too few: dropped by its row as well.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::StepTracker)
                && d.reason == DropReason::ParamsMismatch)
    );
    // P319: its timeline has one point, too few: dropped by its row as well.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::Timeline) && d.reason == DropReason::ParamsMismatch)
    );
    // P320: its checklist has one item, too few: dropped by its row as well.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::Checklist) && d.reason == DropReason::ParamsMismatch)
    );
    // Its number moment points at words outside its anchors: dropped by its row too.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::NumberMoment) && d.reason == DropReason::AnchorRule)
    );
    // Its quote is not the item's own words: dropped by its row as well.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::QuoteCard) && d.reason == DropReason::AnchorRule)
    );
    // Its comparison's numbers are outside its anchors too: dropped by its row.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::Versus) && d.reason == DropReason::AnchorRule)
    );
    // P317: its definition's gloss holds a number nobody said: dropped by its row.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::DefinitionCard)
                && d.reason == DropReason::LabelDigits)
    );
    // P323: its shape frame starts while the plan's punch-in holds the video: read by its
    // row, and dropped for the zone.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::ShapeFrame) && d.reason == DropReason::ZoneTaken)
    );
    // P324: its transition is anchored to six words, not to one: dropped by its row.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::Transition) && d.reason == DropReason::AnchorRule)
    );
    // P316: its end card is not anchored to the whole clip: dropped by its row.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::EndCard) && d.reason == DropReason::AnchorRule)
    );
    // P321e: its text moment runs over two sentences: dropped by its row.
    assert!(
        look.1
            .iter()
            .any(|d| d.kind == Some(EventKind::KineticMoment) && d.reason == DropReason::AnchorRule)
    );
}

/// A model's plan of catalog 4 holding `items` only.
fn look_plan(items: Vec<PlanItem>) -> EditPlan {
    let mut plan = EditPlan::empty_rules(CATALOG_LOOK);
    plan.source = PlanSource::Model {
        provider: "deepseek".to_owned(),
        model: "test".to_owned(),
    };
    plan.items = items;
    plan
}

fn at_4(items: Vec<PlanItem>) -> (ValidPlan, Vec<Dropped>) {
    run(
        admit(look_plan(items)),
        &PlanConfig::for_catalog(CATALOG_LOOK),
    )
}

/// An item of a kind of catalog 4, from its params as a model writes them.
fn look_item(id: u64, kind: EventKind, anchors: WordRange, params: serde_json::Value) -> PlanItem {
    let name = serde_json::to_value(kind).unwrap();
    let params = serde_json::from_value(json!({ "kind": name, "params": params })).unwrap();
    item(id, kind, anchors, params)
}

/// "You batch every edit on Sunday. Then you rest for a day." as a list of
/// two: words 10 to 22, its rows at "batch" and "rest".
fn list(id: u64, params: serde_json::Value) -> PlanItem {
    look_item(id, EventKind::ListBuilder, at(10, 22), params)
}

fn two_rows() -> serde_json::Value {
    json!({ "header": "One trick", "items": [
        { "at": 11, "label": "Batch every edit" },
        { "at": 18, "label": "Rest for a day" },
    ] })
}

#[test]
fn a_list_builder_is_kept_with_its_rows_at_their_words_starts() {
    let (valid, dropped) = at_4(vec![list(1, two_rows())]);
    assert_eq!(dropped, [], "nothing is dropped");
    let [kept] = valid.items() else {
        panic!("one item");
    };
    assert_eq!(kept.kind, EventKind::ListBuilder);
    // Word `i` starts at 500 + 700 i: "batch" (11) and "rest" (18).
    let (first, second) = (TimeMs::new(8_200), TimeMs::new(13_100));
    assert_eq!(kept.marks, [first, second]);
    assert_eq!(
        kept.params,
        EventParams::ListBuilder {
            header: "One trick".to_owned(),
            items: vec![
                ListItem {
                    ordinal: 1,
                    text: "Batch every edit".to_owned(),
                    at: first,
                },
                ListItem {
                    ordinal: 2,
                    text: "Rest for a day".to_owned(),
                    at: second,
                },
            ],
        }
    );
    // Without a header: kept, the header empty. A digit the transcript says: kept.
    let bare = json!({ "header": null, "items": [
        { "at": 11, "label": "Save 10 hours" },
        { "at": 18, "label": "Rest" },
    ] });
    let (valid, dropped) = at_4(vec![list(1, bare)]);
    assert_eq!(dropped, []);
    let EventParams::ListBuilder { header, items } = &valid.items()[0].params else {
        panic!("a list");
    };
    assert_eq!((header.as_str(), items.len()), ("", 2));
    // The same plan under catalog 2's config: the kind is unknown there.
    let (valid, dropped) = run(
        admit(look_plan(vec![list(1, two_rows())])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::ListBuilder), DropReason::UnknownKind)]
    );
}

#[test]
fn a_list_builder_is_dropped_for_each_thing_its_row_refuses() {
    let row = |at: u32, label: &str| json!({ "at": at, "label": label });
    let with = |items: Vec<serde_json::Value>| json!({ "header": "One trick", "items": items });
    let two = || vec![row(11, "Batch every edit"), row(18, "Rest for a day")];
    let seven: Vec<serde_json::Value> = (11..18).map(|at| row(at, "Batch")).collect();
    let header = |text: &str| json!({ "header": text, "items": two() });
    let cases = [
        // One point is not a list.
        (
            with(vec![row(11, "Batch every edit")]),
            DropReason::ParamsMismatch,
        ),
        // More than the row's six.
        (with(seven), DropReason::ParamsMismatch),
        // A digit the transcript does not say.
        (
            with(vec![
                row(11, "Batch every edit"),
                row(18, "Rest for 2 days"),
            ]),
            DropReason::LabelDigits,
        ),
        (header("Trick number 7"), DropReason::LabelDigits),
        // Over 32 characters; a header over 24.
        (
            with(vec![
                row(11, "Batch every single edit on a Sunday"),
                row(18, "Rest"),
            ]),
            DropReason::LabelTooLong,
        ),
        (
            header("One trick that saves you a week"),
            DropReason::LabelTooLong,
        ),
        // A point outside the item's anchors (word 4 is before them).
        (
            with(vec![row(4, "Save"), row(18, "Rest")]),
            DropReason::AnchorRule,
        ),
        // A row with nothing to read.
        (
            with(vec![row(11, "  "), row(18, "Rest")]),
            DropReason::ParamsMismatch,
        ),
    ];
    for (params, reason) in cases {
        let (valid, dropped) = at_4(vec![list(1, params.clone())]);
        assert!(valid.items().is_empty(), "{params}");
        assert_eq!(
            reasons(&dropped),
            [(Some(EventKind::ListBuilder), reason)],
            "{params}"
        );
    }
    // One word of anchors: the row takes 2 to 400.
    let short = look_item(1, EventKind::ListBuilder, at(11, 12), two_rows());
    assert_eq!(
        reasons(&at_4(vec![short]).1),
        [(Some(EventKind::ListBuilder), DropReason::AnchorRule)]
    );
    // The detector never writes one (`Producers::Model`): from the rules it is refused.
    let mut rules = EditPlan::empty_rules(CATALOG_LOOK);
    rules.items = vec![list(1, two_rows())];
    let (_, dropped) = run(admit(rules), &PlanConfig::for_catalog(CATALOG_LOOK));
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::ListBuilder), DropReason::WrongProducer)]
    );
}

/// A talk of `count` words, each 300 ms long and 700 ms after the last.
fn long_transcript(count: u32) -> Transcript {
    let words = (0..count)
        .map(|i| RawWord {
            text: if i % 10 == 9 { "end." } else { "word" }.to_owned(),
            start_ms: 500 + i * 700,
            end_ms: 800 + i * 700,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(words, "test")
}

/// D-666: at most two lists in a clip, at least 8 s apart.
#[test]
fn a_third_list_in_a_clip_is_over_the_limit_and_one_too_close_is_dropped() {
    let t = long_transcript(150);
    let list_at = |id: u64, word: u32| {
        let rows = json!({ "header": null, "items": [
            { "at": word, "label": "First" },
            { "at": word + 2, "label": "Second" },
        ] });
        look_item(id, EventKind::ListBuilder, at(word, word + 4), rows)
    };
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let validated = |items: Vec<PlanItem>| {
        validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap()
    };
    // Three lists 28 s apart: the third is one too many.
    let (valid, dropped) = validated(vec![list_at(1, 0), list_at(2, 40), list_at(3, 80)]);
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1), EventId::new(2)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::ListBuilder), DropReason::OverLimit)]
    );
    // A second list 7 words (4.9 s) after the first ends: too close.
    let (valid, dropped) = validated(vec![list_at(1, 0), list_at(2, 10)]);
    assert_eq!(valid.items().len(), 1);
    assert_eq!(dropped.len(), 1);
    assert!(
        matches!(
            dropped[0].reason,
            DropReason::TooClose | DropReason::ZoneTaken
        ),
        "{:?}",
        dropped[0].reason
    );
}

/// "I saved 10 hours" as a number moment: the item's anchors and the words
/// its value points at, its form and its label.
fn number(id: u64, anchors: WordRange, value: (u32, u32), form: &str, label: &str) -> PlanItem {
    let label = if label.is_empty() {
        serde_json::Value::Null
    } else {
        json!(label)
    };
    let value = json!({ "words": { "start": value.0, "end": value.1 } });
    let params = json!({ "value": value, "form": form, "label": label });
    look_item(id, EventKind::NumberMoment, anchors, params)
}

#[test]
fn a_number_moment_is_kept_with_its_number_read_from_the_words() {
    let (valid, dropped) = at_4(vec![number(1, at(5, 8), (6, 8), "count", "saved a week")]);
    assert_eq!(dropped, [], "nothing is dropped");
    let [kept] = valid.items() else {
        panic!("one item");
    };
    assert_eq!(kept.kind, EventKind::NumberMoment);
    assert_eq!(kept.marks, [], "a number has no steps");
    let EventParams::NumberMoment { value, form, label } = &kept.params else {
        panic!("a number moment");
    };
    // "10 hours" (words 6 and 7), as V-5 reads it: never the model's text.
    assert_eq!((value.value, &value.unit), (10.0, &Unit::Hours));
    assert_eq!(*form, NumberForm::Count);
    assert_eq!(label.as_deref(), Some("saved a week"));
    // Without a label, and a blank one: kept, with none.
    for blank in ["", "   "] {
        let (valid, dropped) = at_4(vec![number(1, at(6, 8), (6, 8), "count", blank)]);
        assert_eq!(dropped, []);
        let EventParams::NumberMoment { label, .. } = &valid.items()[0].params else {
            panic!("a number moment");
        };
        assert_eq!(*label, None);
    }
    // Under catalog 2's config the kind is unknown.
    let plan = look_plan(vec![number(1, at(6, 8), (6, 8), "count", "")]);
    let (valid, dropped) = run(admit(plan), &PlanConfig::default());
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::NumberMoment), DropReason::UnknownKind)]
    );
}

/// D-668: `bar` is for a percentage from 0 to 100. On any other quantity the
/// item is kept as written, and the scene draws it as a count.
#[test]
fn a_bar_on_dollars_is_kept() {
    let words = ["It", "cost", "50", "dollars", "to", "make."];
    let raw = (0u32..)
        .zip(words)
        .map(|(i, text)| RawWord {
            text: text.to_owned(),
            start_ms: 500 + i * 700,
            end_ms: 800 + i * 700,
            confidence: 1.0,
        })
        .collect();
    let t = normalize_transcript(raw, "test");
    let plan = look_plan(vec![number(1, at(2, 4), (2, 4), "bar", "")]);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let (valid, dropped) = validate(admit(plan), &t, &BTreeMap::new(), &cfg).unwrap();
    assert_eq!(dropped, []);
    let EventParams::NumberMoment { value, form, .. } = &valid.items()[0].params else {
        panic!("a number moment");
    };
    assert_eq!((value.value, &value.unit), (50.0, &Unit::Usd));
    assert_eq!(*form, NumberForm::Bar, "kept as written");
}

#[test]
fn a_number_moment_is_dropped_for_each_thing_its_row_refuses() {
    let cases = [
        // "I saved" says no number.
        (
            number(1, at(4, 6), (4, 6), "count", ""),
            DropReason::NumberUnresolved,
        ),
        // The value points outside the item's anchors.
        (
            number(1, at(10, 12), (6, 8), "count", ""),
            DropReason::AnchorRule,
        ),
        // Seven words: more than the row's six.
        (
            number(1, at(4, 11), (6, 8), "count", ""),
            DropReason::AnchorRule,
        ),
        // A label of 25 characters.
        (
            number(1, at(6, 8), (6, 8), "count", "hours saved in every week"),
            DropReason::LabelTooLong,
        ),
        // A digit the transcript does not say.
        (
            number(1, at(6, 8), (6, 8), "count", "of 40 hours"),
            DropReason::LabelDigits,
        ),
    ];
    for (item, reason) in cases {
        let (valid, dropped) = at_4(vec![item]);
        assert!(valid.items().is_empty(), "{reason:?}");
        assert_eq!(reasons(&dropped), [(Some(EventKind::NumberMoment), reason)]);
    }
    // A rule never writes one (the row is the model's).
    let mut plan = look_plan(vec![number(1, at(6, 8), (6, 8), "count", "")]);
    plan.source = PlanSource::Rules;
    let (valid, dropped) = run(admit(plan), &PlanConfig::for_catalog(CATALOG_LOOK));
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::NumberMoment), DropReason::WrongProducer)]
    );
}

/// A talk that says a number every tenth word: "... saved 10 hours ...".
fn numbers_transcript(count: u32) -> Transcript {
    let words = (0..count)
        .map(|i| RawWord {
            text: match i % 10 {
                0 => "10",
                1 => "hours",
                9 => "end.",
                _ => "word",
            }
            .to_owned(),
            start_ms: 500 + i * 700,
            end_ms: 800 + i * 700,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(words, "test")
}

/// D-666: at most four number moments in a clip, at least 2 s apart.
#[test]
fn a_fifth_number_moment_is_over_the_limit_and_one_too_close_is_dropped() {
    let t = numbers_transcript(80);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let validated = |items: Vec<PlanItem>| {
        validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap()
    };
    let at_word =
        |id: u64, word: u32| number(id, at(word, word + 2), (word, word + 2), "count", "");
    // Five, 7 s apart: the fifth is one too many.
    let five = (0..5).map(|i| at_word(u64::from(i) + 1, i * 10)).collect();
    let (valid, dropped) = validated(five);
    assert_eq!(valid.items().len(), 4);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::NumberMoment), DropReason::OverLimit)]
    );
    // Two 7 s apart are both kept.
    let (valid, dropped) = validated(vec![at_word(1, 0), at_word(2, 10)]);
    assert_eq!((valid.items().len(), dropped.len()), (2, 0));
}

/// A quote of the words `start..end`: the item's anchors and its `quote`.
fn quote(id: u64, start: u32, end: u32) -> PlanItem {
    let words = json!({ "quote": { "start": start, "end": end } });
    look_item(id, EventKind::QuoteCard, at(start, end), words)
}

/// The text of a plan's one quote.
fn quoted(valid: &ValidPlan) -> &str {
    let [kept] = valid.items() else {
        panic!("one item");
    };
    let EventParams::QuoteCard { text } = &kept.params else {
        panic!("a quote");
    };
    text
}

fn with_edits(
    items: Vec<PlanItem>,
    edits: &BTreeMap<WordIdx, String>,
) -> (ValidPlan, Vec<Dropped>) {
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let (valid, dropped) = validate(admit(look_plan(items)), &transcript(), edits, &cfg).unwrap();
    // As the worker does: the quote's text is finished from the edits themselves.
    (quotes_as_edited(valid, &transcript(), edits), dropped)
}

/// D-667: the card's text is the transcript's words, never a text the model
/// wrote: "You batch every edit on Sunday." without the mark that closes it.
#[test]
fn a_quote_card_is_kept_with_the_words_as_they_were_said() {
    let (valid, dropped) = at_4(vec![quote(1, 10, 16)]);
    assert_eq!(dropped, [], "nothing is dropped");
    assert_eq!(quoted(&valid), "You batch every edit on Sunday");
    assert_eq!(valid.items()[0].marks, [], "a quote has no steps");
    // Part of a sentence: its own words, a comma at its end left out too.
    let (valid, _) = at_4(vec![quote(1, 4, 8)]);
    assert_eq!(quoted(&valid), "I saved 10 hours");
    // Under catalog 2's config the kind is unknown.
    let plan = look_plan(vec![quote(1, 10, 16)]);
    let (valid, dropped) = run(admit(plan), &PlanConfig::default());
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::QuoteCard), DropReason::UnknownKind)]
    );
}

/// The acceptance: with a word edited, the card's text is the transcript's
/// words as the person has them, letter for letter.
#[test]
fn a_quote_card_s_text_follows_the_person_s_edits() {
    let edit = |pairs: &[(u32, &str)]| -> BTreeMap<WordIdx, String> {
        pairs
            .iter()
            .map(|(word, text)| (WordIdx::new(*word), (*text).to_owned()))
            .collect()
    };
    // "Sunday." corrected to "Monday.": the card says Monday, as typed.
    let edits = edit(&[(15, "Monday.")]);
    let (valid, dropped) = with_edits(vec![quote(1, 10, 16)], &edits);
    assert_eq!(dropped, []);
    assert_eq!(quoted(&valid), "You batch every edit on Monday");
    // An edit that only changes a word's letters' case, and one that puts
    // two words in the place of one.
    let edits = edit(&[(11, "BATCH"), (13, "rough cut")]);
    let (valid, _) = with_edits(vec![quote(1, 10, 16)], &edits);
    assert_eq!(quoted(&valid), "You BATCH every rough cut on Sunday");
    // A hidden word is left out.
    let edits = edit(&[(14, "")]);
    let (valid, _) = with_edits(vec![quote(1, 10, 16)], &edits);
    assert_eq!(quoted(&valid), "You batch every edit Sunday");
    // `validate` alone reads an edit as lower-case tokens: the same words.
    let edits = edit(&[(15, "Monday.")]);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let plan = admit(look_plan(vec![quote(1, 10, 16)]));
    let (valid, _) = validate(plan, &transcript(), &edits, &cfg).unwrap();
    assert_eq!(quoted(&valid), "You batch every edit on monday");
    // Every word hidden: there is nothing to quote, and the item is dropped.
    let hidden: Vec<(u32, &str)> = (10..16).map(|word| (word, "")).collect();
    let (valid, dropped) = with_edits(vec![quote(1, 10, 16)], &edit(&hidden));
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::QuoteCard), DropReason::ParamsMismatch)]
    );
    // A plan without a quote comes back from `quotes_as_edited` as it is.
    let (valid, _) = at_4(vec![number(1, at(6, 8), (6, 8), "count", "")]);
    assert_eq!(
        quotes_as_edited(valid.clone(), &transcript(), &edits),
        valid
    );
}

#[test]
fn a_quote_s_text_is_its_words_joined_without_the_mark_that_closes_it() {
    let text = |words: &[&str]| quote_text(words.iter().copied());
    assert_eq!(text(&["Keep", "showing", "up."]), "Keep showing up");
    assert_eq!(text(&["Why", "not?"]), "Why not");
    assert_eq!(text(&["Wait,", "what...", ""]), "Wait, what");
    assert_eq!(text(&["rough  cut", " now! "]), "rough cut now");
    assert_eq!(text(&["", "  "]), "");
}

#[test]
fn a_quote_card_is_dropped_for_each_thing_its_row_refuses() {
    let cases = [
        // Across two sentences ("... on Sunday. Then you rest ...").
        quote(1, 13, 19),
        // Two words: fewer than the row's three.
        quote(1, 10, 12),
        // Seventeen words: more than the row's sixteen.
        quote(1, 4, 21),
        // The quote is not the item's own words.
        look_item(
            1,
            EventKind::QuoteCard,
            at(10, 16),
            json!({ "quote": { "start": 11, "end": 16 } }),
        ),
    ];
    for item in cases {
        let anchors = item.anchors;
        let (valid, dropped) = at_4(vec![item]);
        assert!(valid.items().is_empty(), "{anchors:?}");
        assert_eq!(
            reasons(&dropped),
            [(Some(EventKind::QuoteCard), DropReason::AnchorRule)],
            "{anchors:?}"
        );
    }
    // A rule never writes one.
    let mut plan = look_plan(vec![quote(1, 10, 16)]);
    plan.source = PlanSource::Rules;
    let (_, dropped) = run(admit(plan), &PlanConfig::for_catalog(CATALOG_LOOK));
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::QuoteCard), DropReason::WrongProducer)]
    );
}

/// D-666: at most two quotes in a clip, at least 6 s apart.
#[test]
fn a_third_quote_card_is_over_the_limit_and_one_too_close_is_dropped() {
    // Sentences of ten words: a quote of four words at the start of each.
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let validated = |items: Vec<PlanItem>| {
        validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap()
    };
    let (valid, dropped) = validated(vec![quote(1, 0, 4), quote(2, 40, 44), quote(3, 80, 84)]);
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1), EventId::new(2)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::QuoteCard), DropReason::OverLimit)]
    );
    // A second quote 6 words (4.2 s) after the first ends: too close.
    let (valid, dropped) = validated(vec![quote(1, 0, 4), quote(2, 10, 14)]);
    assert_eq!(valid.items().len(), 1);
    assert_eq!(dropped.len(), 1);
    assert!(
        matches!(
            dropped[0].reason,
            DropReason::TooClose | DropReason::ZoneTaken
        ),
        "{:?}",
        dropped[0].reason
    );
}

/// "Editing took 12 hours by hand. A batch takes 3 hours. So batch it.": 14
/// words, word `i` from `500 + 700 i` for 300 ms.
fn versus_transcript() -> Transcript {
    let words = [
        "Editing", "took", "12", "hours", "by", "hand.", "A", "batch", "takes", "3", "hours.",
        "So", "batch", "it.",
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

/// The words a side's number points at; none: no number on that side.
type Pointed = Option<(u32, u32)>;
/// A side's number as it was read, with its unit.
type Read<'a> = Option<(f64, &'a Unit)>;

/// A comparison: its anchors, its two labels, and the words each side's
/// number points at.
fn versus(
    id: u64,
    anchors: WordRange,
    (left, right): (&str, &str),
    values: (Pointed, Pointed),
) -> PlanItem {
    let value = |words: Pointed| match words {
        Some((start, end)) => json!({ "words": { "start": start, "end": end } }),
        None => serde_json::Value::Null,
    };
    let params = json!({
        "left": left,
        "right": right,
        "left_value": value(values.0),
        "right_value": value(values.1),
    });
    look_item(id, EventKind::Versus, anchors, params)
}

/// The labels and the numbers of a plan's one item, a comparison.
fn compared(valid: &ValidPlan) -> (&str, &str, Read<'_>, Read<'_>) {
    let [item] = valid.items() else {
        panic!("one item");
    };
    let EventParams::Versus {
        left,
        right,
        left_value,
        right_value,
    } = &item.params
    else {
        panic!("a comparison");
    };
    (left, right, read(left_value), read(right_value))
}

/// A side's number and its unit.
fn read(q: &Option<offcut_types::Quantity>) -> Read<'_> {
    q.as_ref().map(|q| (q.value, &q.unit))
}

#[test]
fn a_versus_is_kept_with_its_numbers_read_from_the_words() {
    let t = versus_transcript();
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let both = (Some((2, 4)), Some((9, 11)));
    let item = versus(1, at(0, 11), (" By hand ", "In a batch"), both);
    let plan = look_plan(vec![item.clone()]);
    let (valid, dropped) = validate(admit(plan), &t, &BTreeMap::new(), &cfg).unwrap();
    assert_eq!(dropped, [], "nothing is dropped");
    // "12 hours" and "3 hours", as V-5 reads them: never the model's text.
    assert_eq!(
        compared(&valid),
        (
            "By hand",
            "In a batch",
            Some((12.0, &Unit::Hours)),
            Some((3.0, &Unit::Hours))
        )
    );
    // The right side's mark: the start of "3", the right number's first word.
    assert_eq!(valid.items()[0].kind, EventKind::Versus);
    assert_eq!(valid.items()[0].marks, [TimeMs::new(500 + 700 * 9)]);
    // Under catalog 2's config the kind is unknown.
    let plan = look_plan(vec![item]);
    let (valid, dropped) =
        validate(admit(plan), &t, &BTreeMap::new(), &PlanConfig::default()).unwrap();
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Versus), DropReason::UnknownKind)]
    );
}

/// The prompt's rule: both numbers or neither. One alone is left out, and
/// the item is kept as two labels, with no mark.
#[test]
fn a_versus_with_one_number_alone_is_kept_without_numbers() {
    let t = versus_transcript();
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let cases = [
        (None, None),
        (Some((2, 4)), None),
        (None, Some((9, 11))),
        // One alone is never read: not where it points, not what it says.
        (Some((11, 13)), None),
        (None, Some((0, 2))),
    ];
    for values in cases {
        let item = versus(1, at(0, 11), ("By hand", "In a batch"), values);
        let plan = look_plan(vec![item]);
        let (valid, dropped) = validate(admit(plan), &t, &BTreeMap::new(), &cfg).unwrap();
        assert_eq!(dropped, [], "{values:?}");
        assert_eq!(
            compared(&valid),
            ("By hand", "In a batch", None, None),
            "{values:?}"
        );
        assert_eq!(valid.items()[0].marks, [], "{values:?}");
    }
}

/// D-85, as a change's two ends: a bare number takes the other side's unit.
#[test]
fn a_versus_bare_number_takes_the_other_side_s_unit() {
    let words = ["It", "went", "from", "12", "to", "3", "hours."];
    let raw = (0u32..)
        .zip(words)
        .map(|(i, text)| RawWord {
            text: text.to_owned(),
            start_ms: 500 + i * 700,
            end_ms: 800 + i * 700,
            confidence: 1.0,
        })
        .collect();
    let t = normalize_transcript(raw, "test");
    let item = versus(
        1,
        at(0, 7),
        ("Before", "After"),
        (Some((3, 4)), Some((5, 7))),
    );
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let (valid, dropped) =
        validate(admit(look_plan(vec![item])), &t, &BTreeMap::new(), &cfg).unwrap();
    assert_eq!(dropped, []);
    assert_eq!(
        compared(&valid),
        (
            "Before",
            "After",
            Some((12.0, &Unit::Hours)),
            Some((3.0, &Unit::Hours))
        )
    );
    let EventParams::Versus { left_value, .. } = &valid.items()[0].params else {
        panic!("a comparison");
    };
    assert_eq!(left_value.as_ref().unwrap().display, "12 hours");
}

#[test]
fn a_versus_is_dropped_for_each_thing_its_row_refuses() {
    let t = versus_transcript();
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let both = (Some((2, 4)), Some((9, 11)));
    let sides = ("By hand", "In a batch");
    let cases = [
        // A label of 37 characters, on either side.
        (
            versus(
                1,
                at(0, 11),
                ("Editing every single clip all by hand", "Batch"),
                both,
            ),
            DropReason::LabelTooLong,
        ),
        (
            versus(
                1,
                at(0, 11),
                ("By hand", "Batching every clip in one single day"),
                both,
            ),
            DropReason::LabelTooLong,
        ),
        // A digit the transcript does not say.
        (
            versus(1, at(0, 11), ("By hand", "In 40 batches"), both),
            DropReason::LabelDigits,
        ),
        // A blank label.
        (
            versus(1, at(0, 11), ("   ", "In a batch"), (None, None)),
            DropReason::ParamsMismatch,
        ),
        // A number outside the item's anchors, on either side.
        (versus(1, at(6, 11), sides, both), DropReason::AnchorRule),
        (versus(1, at(0, 6), sides, both), DropReason::AnchorRule),
        // "by hand" says no number.
        (
            versus(1, at(0, 11), sides, (Some((4, 6)), Some((9, 11)))),
            DropReason::NumberUnresolved,
        ),
        // Two words: fewer than the row's three.
        (
            versus(1, at(11, 13), sides, (None, None)),
            DropReason::AnchorRule,
        ),
    ];
    for (item, reason) in cases {
        let plan = look_plan(vec![item]);
        let (valid, dropped) = validate(admit(plan), &t, &BTreeMap::new(), &cfg).unwrap();
        assert!(valid.items().is_empty(), "{reason:?}");
        assert_eq!(reasons(&dropped), [(Some(EventKind::Versus), reason)]);
    }
    // Forty-one words: more than the row's forty.
    let long = long_transcript(60);
    let plan = look_plan(vec![versus(1, at(0, 41), sides, (None, None))]);
    let (_, dropped) = validate(admit(plan), &long, &BTreeMap::new(), &cfg).unwrap();
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Versus), DropReason::AnchorRule)]
    );
    // A rule never writes one.
    let mut plan = look_plan(vec![versus(1, at(0, 11), sides, both)]);
    plan.source = PlanSource::Rules;
    let (_, dropped) = validate(admit(plan), &t, &BTreeMap::new(), &cfg).unwrap();
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Versus), DropReason::WrongProducer)]
    );
}

/// D-666: at most two comparisons in a clip, at least 6 s apart.
#[test]
fn a_third_versus_is_over_the_limit_and_one_too_close_is_dropped() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let validated = |items: Vec<PlanItem>| {
        validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap()
    };
    let at_word = |id: u64, word: u32| {
        versus(
            id,
            at(word, word + 4),
            ("By hand", "In a batch"),
            (None, None),
        )
    };
    let (valid, dropped) = validated(vec![at_word(1, 0), at_word(2, 40), at_word(3, 80)]);
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1), EventId::new(2)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Versus), DropReason::OverLimit)]
    );
    // A second comparison 6 words (4.2 s) after the first ends: too close.
    let (valid, dropped) = validated(vec![at_word(1, 0), at_word(2, 10)]);
    assert_eq!(valid.items().len(), 1);
    assert_eq!(dropped.len(), 1);
    assert!(
        matches!(
            dropped[0].reason,
            DropReason::TooClose | DropReason::ZoneTaken
        ),
        "{:?}",
        dropped[0].reason
    );
}

// --- P310 (D-679, D-666): the big emoji.

/// An emoji at `word`, at `place`, as a model writes it.
fn emoji_at(id: u64, word: u32, place: EmojiPlace) -> PlanItem {
    let params = ItemParams::Emoji {
        word: WordIdx::new(word),
        emoji: EmojiId::Fire,
        place,
    };
    item(id, EventKind::Emoji, at(word, word + 1), params)
}

/// The quote "You batch every edit on Sunday.": 7,500 ms to 11,300 ms.
fn sunday_quote(id: u64) -> PlanItem {
    quote(id, 10, 16)
}

#[test]
fn a_big_emoji_is_kept_at_catalog_4_with_its_place() {
    let (valid, dropped) = at_4(vec![emoji_at(1, 7, EmojiPlace::Big)]);
    assert_eq!(dropped, []);
    let [only] = valid.items() else {
        panic!("one item, got {:?}", valid.items());
    };
    assert_eq!(
        only.params,
        EventParams::Emoji {
            word: WordIdx::new(7),
            emoji: EmojiId::Fire,
            place: EmojiPlace::Big,
        }
    );
    assert_eq!(
        (only.span.start, only.span.end),
        (TimeMs::new(5_400), TimeMs::new(5_700))
    );
}

/// TS §41.3 rule 7 for a place: a build without the look reads catalog 2,
/// whose `emoji` row has no `big`, so a stored big emoji is lost and the
/// emoji of the old places are kept.
#[test]
fn a_big_emoji_read_at_catalog_2_is_dropped_and_the_old_places_are_kept() {
    let items = vec![
        emoji_at(1, 2, EmojiPlace::Under),
        emoji_at(2, 7, EmojiPlace::Big),
        emoji_at(3, 13, EmojiPlace::Beside),
    ];
    let (valid, dropped) = run(
        admit(look_plan(items.clone())),
        &PlanConfig::for_catalog(CATALOG_VERSION),
    );
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1), EventId::new(3)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Emoji), DropReason::UnknownKind)]
    );
    // The same three at catalog 4: all kept.
    let (valid, dropped) = at_4(items);
    assert_eq!(valid.items().len(), 3);
    assert_eq!(dropped, []);
}

/// V-9: a big emoji is a visual, so a card that starts within 2.5 s of it is
/// one visual too many, the earlier anchor winning.
#[test]
fn a_card_within_2_5_s_of_a_big_emoji_is_dropped_for_density() {
    // The emoji at "hours" (5,400 ms); the quote starts 2,100 ms later.
    let (valid, dropped) = at_4(vec![sunday_quote(1), emoji_at(2, 7, EmojiPlace::Big)]);
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(2)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::QuoteCard), DropReason::Density)]
    );
    // The emoji at "saved" (4,000 ms), 3,500 ms before the quote: both kept.
    let (valid, dropped) = at_4(vec![sunday_quote(1), emoji_at(2, 5, EmojiPlace::Big)]);
    assert_eq!(valid.items().len(), 2);
    assert_eq!(dropped, []);
}

/// V-6 (D-666): a big emoji claims the event zone, so it is not started
/// while a card holds that zone; an emoji under its word shares nothing with
/// the card and is kept.
#[test]
fn a_big_emoji_while_a_card_holds_the_event_zone_is_dropped() {
    // The quote's zone is free again 1,500 ms after 11,300 ms; "you" starts at 12,400 ms.
    let (valid, dropped) = at_4(vec![sunday_quote(1), emoji_at(2, 17, EmojiPlace::Big)]);
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Emoji), DropReason::ZoneTaken)]
    );
    let (valid, dropped) = at_4(vec![sunday_quote(1), emoji_at(2, 17, EmojiPlace::Under)]);
    assert_eq!(valid.items().len(), 2);
    assert_eq!(dropped, []);
    // Once the zone is free ("rest", 13,100 ms), the big emoji is kept too.
    let (valid, dropped) = at_4(vec![sunday_quote(1), emoji_at(2, 18, EmojiPlace::Big)]);
    assert_eq!(valid.items().len(), 2);
    assert_eq!(dropped, []);
}

/// P316 (F-1, D-685): an end card, anchored to the whole clip (22 words).
fn end_card(id: u64, cta: &str) -> PlanItem {
    look_item(id, EventKind::EndCard, at(0, 22), json!({ "cta": cta }))
}

#[test]
fn an_end_card_is_kept_with_its_request_as_said() {
    let (valid, dropped) = at_4(vec![end_card(1, "  Batch every edit on Sunday ")]);
    assert_eq!(dropped, []);
    let [kept] = valid.items() else {
        panic!("one item kept: {:?}", valid.items());
    };
    assert_eq!(kept.kind, EventKind::EndCard);
    assert_eq!(
        kept.params,
        EventParams::EndCard {
            cta: "Batch every edit on Sunday".to_owned()
        }
    );
    // A number the speaker said may be in it.
    let (valid, dropped) = at_4(vec![end_card(1, "Save 10 hours a week")]);
    assert_eq!((valid.items().len(), dropped), (1, Vec::new()));
}

/// Entry 305 (known issue 10, the founder's Q8 "Shorten the call to action"):
/// a request over the row's 32 characters is kept, shortened at a word
/// boundary and without a closing small word, and checked as shortened.
#[test]
fn an_end_card_s_long_request_is_shortened_at_a_word() {
    for (said, shown) in [
        (
            "Subscribe and share it with a friend",
            "Subscribe and share it",
        ),
        (
            "Batch every single edit you make on Sunday",
            "Batch every single edit you make",
        ),
        (
            "Follow for more tips, every single week of the year",
            "Follow for more tips, every",
        ),
    ] {
        assert!(said.chars().count() > 32, "{said}");
        let (valid, dropped) = at_4(vec![end_card(1, said)]);
        assert_eq!(dropped, [], "{said}");
        let [kept] = valid.items() else {
            panic!("one item kept: {:?}", valid.items());
        };
        assert_eq!(
            kept.params,
            EventParams::EndCard {
                cta: shown.to_owned()
            },
            "{said}"
        );
        assert!(shown.chars().count() <= 32);
    }
    // A digit the transcript lacks is still refused in what is left.
    let (_, dropped) = at_4(vec![end_card(
        1,
        "Save 20 hours by batching every single edit",
    )]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::EndCard), DropReason::LabelDigits)]
    );
}

#[test]
fn a_request_is_fitted_word_by_word() {
    use offcut_plan::validate_look::cta_fitted;
    assert_eq!(
        cta_fitted("  Rest well  ", 32).as_deref(),
        Some("Rest well")
    );
    assert_eq!(
        cta_fitted("Share this with the team", 10).as_deref(),
        Some("Share")
    );
    assert_eq!(cta_fitted("Try it, and then", 9).as_deref(), Some("Try it"));
    assert_eq!(cta_fitted("Unbelievably", 5), None);
    assert_eq!(cta_fitted("a the and", 5), None);
}

#[test]
fn an_end_card_is_dropped_for_each_thing_its_row_refuses() {
    // A digit the transcript lacks (V-4).
    let (valid, dropped) = at_4(vec![end_card(1, "Save 20 hours")]);
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::EndCard), DropReason::LabelDigits)]
    );
    // Longer than 32 characters with no word boundary inside them (Entry 305:
    // a longer request is shortened, `an_end_card_s_long_request_is_shortened_at_a_word`).
    let long = "Supercalifragilisticexpialidocious-ish";
    assert!(long.chars().count() > 32);
    let (_, dropped) = at_4(vec![end_card(1, long)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::EndCard), DropReason::LabelTooLong)]
    );
    // Blank.
    let (_, dropped) = at_4(vec![end_card(1, "   ")]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::EndCard), DropReason::ParamsMismatch)]
    );
    // Not anchored to the whole clip.
    let part = look_item(2, EventKind::EndCard, at(10, 22), json!({ "cta": "Rest" }));
    let (_, dropped) = at_4(vec![part]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::EndCard), DropReason::AnchorRule)]
    );
    // Catalog 2 has no end card: unknown there.
    let (valid, dropped) = run(
        admit(look_plan(vec![end_card(1, "Rest for a day")])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::EndCard), DropReason::UnknownKind)]
    );
}

#[test]
fn a_second_end_card_is_over_the_limit_and_it_shares_no_zone() {
    // Two: the second is dropped. A card in the event zone over the same words is kept beside it.
    let quote = look_item(
        3,
        EventKind::QuoteCard,
        at(10, 16),
        json!({ "quote": { "start": 10, "end": 16 } }),
    );
    let (valid, dropped) = at_4(vec![
        end_card(1, "Batch every edit"),
        end_card(2, "Rest for a day"),
        quote,
    ]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::EndCard), DropReason::OverLimit)]
    );
    let ids: Vec<u64> = valid.items().iter().map(|item| item.id.get()).collect();
    assert_eq!(ids, [1, 3]);
}

/// P317 (D-666): a definition card over `anchors`, its term and gloss as a model writes them.
fn definition(id: u64, anchors: WordRange, term: &str, gloss: &str) -> PlanItem {
    look_item(
        id,
        EventKind::DefinitionCard,
        anchors,
        json!({ "term": term, "gloss": gloss }),
    )
}

#[test]
fn a_definition_card_is_kept_with_its_term_and_gloss() {
    let (valid, dropped) = at_4(vec![definition(
        1,
        at(10, 16),
        " Batching ",
        "  Every edit of one kind on one day ",
    )]);
    assert_eq!(dropped, []);
    let [kept] = valid.items() else {
        panic!("one item kept: {:?}", valid.items());
    };
    assert_eq!(
        kept.params,
        EventParams::DefinitionCard {
            term: "Batching".to_owned(),
            gloss: "Every edit of one kind on one day".to_owned(),
        }
    );
    assert_eq!(kept.marks, []);
    // A number the speaker said may be in the gloss.
    let (valid, dropped) = at_4(vec![definition(1, at(4, 10), "Saved", "10 hours a week")]);
    assert_eq!((valid.items().len(), dropped), (1, Vec::new()));
}

#[test]
fn a_definition_card_is_dropped_for_each_thing_its_row_refuses() {
    let one = |item: PlanItem| reasons(&at_4(vec![item]).1);
    let kind = Some(EventKind::DefinitionCard);
    // A term over 24 characters, a gloss over 72.
    let term = "Batching every single edit";
    assert!(term.chars().count() > 24);
    assert_eq!(
        one(definition(1, at(10, 16), term, "One kind at once")),
        [(kind, DropReason::LabelTooLong)]
    );
    let gloss = "Doing every edit of one kind together, on one day of the week, then resting";
    assert!(gloss.chars().count() > 72);
    assert_eq!(
        one(definition(1, at(10, 16), "Batching", gloss)),
        [(kind, DropReason::LabelTooLong)]
    );
    // A digit the transcript lacks (V-4), in either.
    assert_eq!(
        one(definition(1, at(10, 16), "Batching", "Saves 20 hours")),
        [(kind, DropReason::LabelDigits)]
    );
    // A blank term or gloss: no definition.
    assert_eq!(
        one(definition(1, at(10, 16), "  ", "One kind at once")),
        [(kind, DropReason::ParamsMismatch)]
    );
    assert_eq!(
        one(definition(1, at(10, 16), "Batching", " ")),
        [(kind, DropReason::ParamsMismatch)]
    );
    // One word is too few (2 to 30).
    assert_eq!(
        one(definition(1, at(11, 12), "Batching", "One kind at once")),
        [(kind, DropReason::AnchorRule)]
    );
    // Catalog 2 has no definition card: unknown there.
    let (valid, dropped) = run(
        admit(look_plan(vec![definition(
            1,
            at(10, 16),
            "Batching",
            "One kind",
        )])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(reasons(&dropped), [(kind, DropReason::UnknownKind)]);
}

/// D-666: at most two definitions in a clip, at least 6 s apart.
#[test]
fn a_third_definition_card_is_over_the_limit_and_one_too_close_is_dropped() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let validated = |items: Vec<PlanItem>| {
        validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap()
    };
    let three = (1..=3).map(|i: u32| {
        let start = (i - 1) * 40;
        definition(u64::from(i), at(start, start + 4), "Word", "The word")
    });
    let (valid, dropped) = validated(three.collect());
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1), EventId::new(2)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::DefinitionCard), DropReason::OverLimit)]
    );
    // A second one 6 words (4.2 s) after the first ends: too close.
    let (valid, dropped) = validated(vec![
        definition(1, at(0, 4), "Word", "The word"),
        definition(2, at(10, 14), "Word", "The word"),
    ]);
    assert_eq!(valid.items().len(), 1);
    assert_eq!(dropped.len(), 1);
    assert!(
        matches!(
            dropped[0].reason,
            DropReason::TooClose | DropReason::ZoneTaken
        ),
        "{:?}",
        dropped[0].reason
    );
}

/// P318 (D-666): the steps of "You batch every edit on Sunday. Then you rest
/// for a day.", words 10 to 22, as a model writes them.
fn steps(id: u64, steps: serde_json::Value) -> PlanItem {
    look_item(
        id,
        EventKind::StepTracker,
        at(10, 22),
        json!({ "steps": steps }),
    )
}

#[test]
fn a_step_tracker_is_kept_with_its_steps_at_their_words_starts() {
    let two = json!([
        { "at": 11, "label": " Batch " },
        { "at": 18, "label": "Rest" },
    ]);
    let (valid, dropped) = at_4(vec![steps(1, two.clone())]);
    assert_eq!(dropped, []);
    let [kept] = valid.items() else {
        panic!("one item kept: {:?}", valid.items());
    };
    // Word `i` starts at 500 + 700 i: "batch" (11) and "rest" (18).
    let (first, second) = (TimeMs::new(8_200), TimeMs::new(13_100));
    assert_eq!(kept.marks, [first, second]);
    assert_eq!(
        kept.params,
        EventParams::StepTracker {
            steps: vec![
                ListItem {
                    ordinal: 1,
                    text: "Batch".to_owned(),
                    at: first,
                },
                ListItem {
                    ordinal: 2,
                    text: "Rest".to_owned(),
                    at: second,
                },
            ],
        }
    );
    // Five steps, the row's most: kept.
    let five: Vec<serde_json::Value> = (11..16)
        .map(|at| json!({ "at": at, "label": "Step" }))
        .collect();
    let (valid, dropped) = at_4(vec![steps(1, json!(five))]);
    assert_eq!((valid.items().len(), dropped), (1, Vec::new()));
    // Catalog 2 has no step tracker: unknown there.
    let (valid, dropped) = run(
        admit(look_plan(vec![steps(1, two)])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::StepTracker), DropReason::UnknownKind)]
    );
}

#[test]
fn a_step_tracker_is_dropped_for_each_thing_its_row_refuses() {
    let step = |at: u32, label: &str| json!({ "at": at, "label": label });
    let six: Vec<serde_json::Value> = (11..17).map(|at| step(at, "Step")).collect();
    let cases = [
        // One step is not a tracker; six are over the row's five.
        (json!([step(11, "Batch")]), DropReason::ParamsMismatch),
        (json!(six), DropReason::ParamsMismatch),
        // A label over 32 characters.
        (
            json!([
                step(11, "Batch every single edit on a Sunday"),
                step(18, "Rest")
            ]),
            DropReason::LabelTooLong,
        ),
        // A digit the transcript does not say (V-4).
        (
            json!([step(11, "Batch"), step(18, "Rest for 2 days")]),
            DropReason::LabelDigits,
        ),
        // A step outside the item's anchors (word 4 is before them).
        (
            json!([step(4, "Save"), step(18, "Rest")]),
            DropReason::AnchorRule,
        ),
        // A step with nothing to read.
        (
            json!([step(11, " "), step(18, "Rest")]),
            DropReason::ParamsMismatch,
        ),
    ];
    for (params, reason) in cases {
        let (valid, dropped) = at_4(vec![steps(1, params.clone())]);
        assert!(valid.items().is_empty(), "{params}");
        assert_eq!(
            reasons(&dropped),
            [(Some(EventKind::StepTracker), reason)],
            "{params}"
        );
    }
}

/// D-666: one step tracker a clip.
#[test]
fn a_second_step_tracker_is_over_the_limit() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let tracker = |id: u64, start: u32| {
        let points = json!([
            { "at": start + 1, "label": "Batch" },
            { "at": start + 3, "label": "Rest" },
        ]);
        look_item(
            id,
            EventKind::StepTracker,
            at(start, start + 6),
            json!({ "steps": points }),
        )
    };
    let plan = admit(look_plan(vec![tracker(1, 0), tracker(2, 60)]));
    let (valid, dropped) = validate(plan, &t, &BTreeMap::new(), &cfg).unwrap();
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::StepTracker), DropReason::OverLimit)]
    );
}

/// P319 (D-666): the points of "You batch every edit on Sunday. Then you
/// rest for a day.", words 10 to 22, as a model writes them.
fn timeline(id: u64, points: serde_json::Value) -> PlanItem {
    look_item(
        id,
        EventKind::Timeline,
        at(10, 22),
        json!({ "points": points }),
    )
}

#[test]
fn a_timeline_is_kept_with_its_points_at_their_words_starts() {
    let two = json!([
        { "at": 11, "label": " Sunday " },
        { "at": 18, "label": "Monday" },
    ]);
    let (valid, dropped) = at_4(vec![timeline(1, two.clone())]);
    assert_eq!(dropped, []);
    let [kept] = valid.items() else {
        panic!("one item kept: {:?}", valid.items());
    };
    // Word `i` starts at 500 + 700 i: "batch" (11) and "rest" (18).
    let (first, second) = (TimeMs::new(8_200), TimeMs::new(13_100));
    assert_eq!(kept.marks, [first, second]);
    assert_eq!(
        kept.params,
        EventParams::Timeline {
            points: vec![
                ListItem {
                    ordinal: 1,
                    text: "Sunday".to_owned(),
                    at: first,
                },
                ListItem {
                    ordinal: 2,
                    text: "Monday".to_owned(),
                    at: second,
                },
            ],
        }
    );
    // Five points, the row's most: kept.
    let five: Vec<serde_json::Value> = (11..16)
        .map(|at| json!({ "at": at, "label": "Then" }))
        .collect();
    let (valid, dropped) = at_4(vec![timeline(1, json!(five))]);
    assert_eq!((valid.items().len(), dropped), (1, Vec::new()));
    // Catalog 2 has no timeline: unknown there.
    let (valid, dropped) = run(
        admit(look_plan(vec![timeline(1, two)])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Timeline), DropReason::UnknownKind)]
    );
}

#[test]
fn a_timeline_is_dropped_for_each_thing_its_row_refuses() {
    let point = |at: u32, label: &str| json!({ "at": at, "label": label });
    let six: Vec<serde_json::Value> = (11..17).map(|at| point(at, "Then")).collect();
    let cases = [
        // One point is not a timeline; six are over the row's five.
        (json!([point(11, "Sunday")]), DropReason::ParamsMismatch),
        (json!(six), DropReason::ParamsMismatch),
        // A label over 32 characters.
        (
            json!([
                point(11, "Every single Sunday of the whole year"),
                point(18, "Monday")
            ]),
            DropReason::LabelTooLong,
        ),
        // A year the transcript does not say (V-4).
        (
            json!([point(11, "Sunday"), point(18, "In 2019")]),
            DropReason::LabelDigits,
        ),
        // A point outside the item's anchors (word 4 is before them).
        (
            json!([point(4, "Before"), point(18, "Monday")]),
            DropReason::AnchorRule,
        ),
        // A point with nothing to read.
        (
            json!([point(11, " "), point(18, "Monday")]),
            DropReason::ParamsMismatch,
        ),
    ];
    for (params, reason) in cases {
        let (valid, dropped) = at_4(vec![timeline(1, params.clone())]);
        assert!(valid.items().is_empty(), "{params}");
        assert_eq!(
            reasons(&dropped),
            [(Some(EventKind::Timeline), reason)],
            "{params}"
        );
    }
}

/// D-666: one timeline a clip.
#[test]
fn a_second_timeline_is_over_the_limit() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let line = |id: u64, start: u32| {
        let points = json!([
            { "at": start + 1, "label": "Sunday" },
            { "at": start + 3, "label": "Monday" },
        ]);
        look_item(
            id,
            EventKind::Timeline,
            at(start, start + 6),
            json!({ "points": points }),
        )
    };
    let plan = admit(look_plan(vec![line(1, 0), line(2, 60)]));
    let (valid, dropped) = validate(plan, &t, &BTreeMap::new(), &cfg).unwrap();
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Timeline), DropReason::OverLimit)]
    );
}

/// P320 (D-666): the items of "You batch every edit on Sunday. Then you rest
/// for a day.", words 10 to 22, as a model writes them.
fn checklist(id: u64, items: serde_json::Value) -> PlanItem {
    look_item(
        id,
        EventKind::Checklist,
        at(10, 22),
        json!({ "items": items }),
    )
}

#[test]
fn a_checklist_is_kept_with_its_items_at_their_words_starts() {
    let two = json!([
        { "at": 11, "label": " Batch the edits " },
        { "at": 18, "label": "Rest" },
    ]);
    let (valid, dropped) = at_4(vec![checklist(1, two.clone())]);
    assert_eq!(dropped, []);
    let [kept] = valid.items() else {
        panic!("one item kept: {:?}", valid.items());
    };
    // Word `i` starts at 500 + 700 i: "batch" (11) and "rest" (18).
    let (first, second) = (TimeMs::new(8_200), TimeMs::new(13_100));
    assert_eq!(kept.marks, [first, second]);
    assert_eq!(
        kept.params,
        EventParams::Checklist {
            items: vec![
                ListItem {
                    ordinal: 1,
                    text: "Batch the edits".to_owned(),
                    at: first,
                },
                ListItem {
                    ordinal: 2,
                    text: "Rest".to_owned(),
                    at: second,
                },
            ],
        }
    );
    // Six items, the row's most: kept.
    let six: Vec<serde_json::Value> = (11..17)
        .map(|at| json!({ "at": at, "label": "Done" }))
        .collect();
    let (valid, dropped) = at_4(vec![checklist(1, json!(six))]);
    assert_eq!((valid.items().len(), dropped), (1, Vec::new()));
    // Catalog 2 has no checklist: unknown there.
    let (valid, dropped) = run(
        admit(look_plan(vec![checklist(1, two)])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Checklist), DropReason::UnknownKind)]
    );
}

#[test]
fn a_checklist_is_dropped_for_each_thing_its_row_refuses() {
    let entry = |at: u32, label: &str| json!({ "at": at, "label": label });
    let seven: Vec<serde_json::Value> = (11..18).map(|at| entry(at, "Done")).collect();
    let cases = [
        // One item is not a checklist; seven are over the row's six.
        (json!([entry(11, "Batch")]), DropReason::ParamsMismatch),
        (json!(seven), DropReason::ParamsMismatch),
        // A label over 32 characters.
        (
            json!([
                entry(11, "Batch every single edit on a Sunday"),
                entry(18, "Rest")
            ]),
            DropReason::LabelTooLong,
        ),
        // A digit the transcript does not say (V-4).
        (
            json!([entry(11, "Batch"), entry(18, "Rest 2 days")]),
            DropReason::LabelDigits,
        ),
        // An item outside the item's anchors (word 4 is before them).
        (
            json!([entry(4, "Save"), entry(18, "Rest")]),
            DropReason::AnchorRule,
        ),
        // An item with nothing to read.
        (
            json!([entry(11, " "), entry(18, "Rest")]),
            DropReason::ParamsMismatch,
        ),
    ];
    for (params, reason) in cases {
        let (valid, dropped) = at_4(vec![checklist(1, params.clone())]);
        assert!(valid.items().is_empty(), "{params}");
        assert_eq!(
            reasons(&dropped),
            [(Some(EventKind::Checklist), reason)],
            "{params}"
        );
    }
}

/// D-666: one checklist a clip.
#[test]
fn a_second_checklist_is_over_the_limit() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let list = |id: u64, start: u32| {
        let items = json!([
            { "at": start + 1, "label": "Batch" },
            { "at": start + 3, "label": "Rest" },
        ]);
        look_item(
            id,
            EventKind::Checklist,
            at(start, start + 6),
            json!({ "items": items }),
        )
    };
    let plan = admit(look_plan(vec![list(1, 0), list(2, 60)]));
    let (valid, dropped) = validate(plan, &t, &BTreeMap::new(), &cfg).unwrap();
    let kept: Vec<EventId> = valid.items().iter().map(|item| item.id).collect();
    assert_eq!(kept, [EventId::new(1)]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Checklist), DropReason::OverLimit)]
    );
}

// --- P321e (D-710, D-711): the text moment. `validate` reads its row (4 to 9 words
// in one sentence, its key and `also` inside them, one a clip); `moments_kept` then
// keeps it only in its room (3 s after the talk's first word, its frame done 2.5 s
// before the talk's last word ends) and clear of every visual it would cover,
// whichever came first. Here the talk runs from 500 to 15,500 ms.

/// A text moment over `anchors`, its key and `also` as a model writes them.
fn moment(id: u64, anchors: WordRange, key: u32, also: Option<u32>) -> PlanItem {
    look_item(
        id,
        EventKind::KineticMoment,
        anchors,
        json!({ "key": key, "also": also }),
    )
}

/// `at_4`, then the moment's rule, as the worker runs them (`look_api.rs`).
fn with_moments(items: Vec<PlanItem>) -> (ValidPlan, Vec<Dropped>) {
    let (valid, mut dropped) = at_4(items);
    let (kept, refused) = moments_kept(valid, &transcript());
    dropped.extend(refused);
    (kept, dropped)
}

#[test]
fn a_text_moment_of_one_sentence_is_kept_with_its_words_keys_and_marks() {
    // "You batch every edit on Sunday.": words 10 to 15; "edit" the key, "batch" too.
    let (valid, dropped) = with_moments(vec![moment(1, at(10, 16), 13, Some(11))]);
    assert_eq!(dropped, []);
    let [kept] = valid.items() else {
        panic!("one item kept: {:?}", valid.items());
    };
    assert_eq!(kept.kind, EventKind::KineticMoment);
    let words = ["you", "batch", "every", "edit", "on", "sunday"];
    assert_eq!(
        kept.params,
        EventParams::KineticMoment {
            words: words.map(str::to_owned).to_vec(),
            keys: vec![1, 3],
        }
    );
    // A mark at each word's start: word `i` starts at 500 + 700 i.
    let marks: Vec<TimeMs> = (10..16).map(|i| TimeMs::new(500 + 700 * i)).collect();
    assert_eq!(kept.marks, marks);
    // Without `also`, one key.
    let (valid, dropped) = with_moments(vec![moment(1, at(10, 16), 11, None)]);
    assert_eq!(dropped, []);
    let EventParams::KineticMoment { keys, .. } = &valid.items()[0].params else {
        panic!("a moment");
    };
    assert_eq!(keys, &[1]);
}

#[test]
fn a_text_moment_is_dropped_for_each_thing_its_row_refuses() {
    let one = |item: PlanItem| reasons(&with_moments(vec![item]).1);
    let kind = Some(EventKind::KineticMoment);
    // Three words; two sentences.
    assert_eq!(
        one(moment(1, at(4, 7), 5, None)),
        [(kind, DropReason::AnchorRule)]
    );
    assert_eq!(
        one(moment(1, at(8, 13), 11, None)),
        [(kind, DropReason::AnchorRule)]
    );
    // A key outside its words; `also` the key itself.
    assert_eq!(
        one(moment(1, at(4, 10), 3, None)),
        [(kind, DropReason::ParamsMismatch)]
    );
    assert_eq!(
        one(moment(1, at(4, 10), 7, Some(7))),
        [(kind, DropReason::ParamsMismatch)]
    );
    // Seven words of one sentence, and ten (P327d, the founder at CP 3: at most six;
    // nine until then). Six are kept.
    let t = long_transcript(40);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let read = |anchors: WordRange| {
        let plan = admit(look_plan(vec![moment(1, anchors, 12, None)]));
        let (valid, dropped) = validate(plan, &t, &BTreeMap::new(), &cfg).unwrap();
        (valid.items().len(), reasons(&dropped))
    };
    let refused = vec![(kind, DropReason::AnchorRule)];
    assert_eq!(read(at(10, 17)), (0, refused.clone()), "seven words");
    assert_eq!(read(at(10, 20)), (0, refused), "ten words");
    assert_eq!(read(at(10, 16)), (1, vec![]), "six words");
}

/// `with_moments` on the plan with its moments' anchors mended first, as the worker
/// runs the three at catalog 4 (`look_api.rs`).
fn mended(items: Vec<PlanItem>) -> (ValidPlan, Vec<Dropped>) {
    let plan = admit(anchors_mended(look_plan(items), &transcript()));
    let (valid, mut dropped) = run(plan, &PlanConfig::for_catalog(CATALOG_LOOK));
    let (kept, refused) = moments_kept(valid, &transcript());
    dropped.extend(refused);
    (kept, dropped)
}

/// P325 (the founder's B5-Q4; TE-49: 4 of 15 real plans): anchors that end one word
/// before the key (or `also`) are extended by that word, and the moment is kept.
#[test]
fn a_text_moment_whose_anchors_end_one_word_before_its_key_is_mended_and_kept() {
    let words = ["you", "batch", "every", "edit", "on", "sunday"];
    let shown = |keys: &[u8]| EventParams::KineticMoment {
        words: words.map(str::to_owned).to_vec(),
        keys: keys.to_vec(),
    };
    // "You batch every edit on" with the key "Sunday.", the word after the anchors.
    let early = moment(1, at(10, 15), 15, None);
    // As written, the key is outside its words: dropped.
    let (valid, dropped) = with_moments(vec![early.clone()]);
    assert!(valid.items().is_empty());
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::KineticMoment), DropReason::ParamsMismatch)]
    );
    // Mended, it is the whole sentence, and is kept as if the model had written it so.
    let (valid, dropped) = mended(vec![early]);
    assert_eq!(dropped, []);
    let whole = with_moments(vec![moment(1, at(10, 16), 15, None)]);
    assert_eq!((valid.clone(), dropped), whole);
    let [kept] = valid.items() else {
        panic!("one item kept: {:?}", valid.items());
    };
    assert_eq!(kept.params, shown(&[5]));
    assert_eq!(kept.marks.len(), 6);
    // The same when it is `also` that is the word after.
    let (valid, dropped) = mended(vec![moment(1, at(10, 15), 11, Some(15))]);
    assert_eq!(dropped, []);
    assert_eq!(valid.items()[0].params, shown(&[1, 5]));
}

/// P325 (the 12 real plans of TE-44's second reading: 6 of the 11 moments asked for end one
/// word before their sentence does): anchors that end one word before their sentence's end are
/// extended by that word, whatever the key.
#[test]
fn a_text_moment_whose_anchors_end_one_word_before_its_sentence_is_mended_and_kept() {
    // "You batch every edit on" of "You batch every edit on Sunday.", the key "batch".
    let (valid, dropped) = mended(vec![moment(1, at(10, 15), 11, None)]);
    assert_eq!(dropped, []);
    let whole = with_moments(vec![moment(1, at(10, 16), 11, None)]);
    assert_eq!((valid.clone(), dropped), whole);
    let [kept] = valid.items() else {
        panic!("one item kept: {:?}", valid.items());
    };
    assert_eq!(kept.anchors, at(10, 16));
    assert_eq!(kept.marks.len(), 6);
    // Two words before the sentence's end, and the whole sentence: as written.
    for item in [
        moment(1, at(10, 14), 11, None),
        moment(1, at(10, 16), 11, None),
        moment(1, at(11, 16), 12, None),
    ] {
        let plan = look_plan(vec![item]);
        assert_eq!(anchors_mended(plan.clone(), &transcript()), plan);
    }
    // A sentence that starts later than the anchors end is not theirs: nothing is added
    // for a moment that ends where a sentence does.
    let plan = look_plan(vec![moment(1, at(4, 10), 7, None)]);
    assert_eq!(anchors_mended(plan.clone(), &transcript()), plan);
}

/// QT1: an `also` that is not a word of the line, or is the key again, is left out
/// and the line is kept with its key alone; a key outside the line is not mended.
#[test]
fn a_text_moments_also_outside_its_line_is_left_out_and_the_line_kept() {
    let words = ["you", "batch", "every", "edit", "on", "sunday"];
    let alone = EventParams::KineticMoment {
        words: words.map(str::to_owned).to_vec(),
        keys: vec![3],
    };
    // Words 10 to 15, the key "edit" (13); `also` two words past the line, before it, and the key.
    for also in [17, 8, 13] {
        let (valid, dropped) = mended(vec![moment(1, at(10, 16), 13, Some(also))]);
        assert_eq!(dropped, [], "{also}");
        assert_eq!(valid.items()[0].params, alone, "{also}");
    }
    // An `also` inside the line stays.
    let plan = look_plan(vec![moment(1, at(10, 16), 13, Some(11))]);
    assert_eq!(anchors_mended(plan.clone(), &transcript()), plan);
    // The key is not mended.
    let (_, dropped) = mended(vec![moment(1, at(10, 16), 18, Some(11))]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::KineticMoment), DropReason::ParamsMismatch)]
    );
}

/// The mend is one word and nothing else: every rule is still asked of the mended item.
#[test]
fn a_mended_text_moment_is_dropped_where_any_other_rule_refuses_it() {
    let one = |item: PlanItem| reasons(&mended(vec![item]).1);
    let kind = Some(EventKind::KineticMoment);
    // A key two words after the anchors is not mended: outside its words, as before.
    assert_eq!(
        one(moment(1, at(10, 14), 15, None)),
        [(kind, DropReason::ParamsMismatch)]
    );
    // The word after is the next sentence's first: mended, it is two sentences.
    assert_eq!(
        one(moment(1, at(10, 16), 16, None)),
        [(kind, DropReason::AnchorRule)]
    );
    // `also` after the key's own extra word: one word is added, not two. QT1: that
    // `also`, now outside the line, is left out and the five words are kept (it was
    // `ParamsMismatch` until then).
    let (valid, dropped) = mended(vec![moment(1, at(10, 14), 14, Some(15))]);
    assert_eq!(dropped, []);
    assert_eq!(
        valid.items()[0].params,
        EventParams::KineticMoment {
            words: ["you", "batch", "every", "edit", "on"]
                .map(str::to_owned)
                .to_vec(),
            keys: vec![4],
        }
    );
    // Six words and the key the seventh: mended, it is seven words (P327d: at most six).
    let t = long_transcript(40);
    let plan = look_plan(vec![moment(1, at(10, 16), 16, None)]);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let read = validate(admit(anchors_mended(plan, &t)), &t, &BTreeMap::new(), &cfg).unwrap();
    assert!(read.0.items().is_empty());
    assert_eq!(reasons(&read.1), [(kind, DropReason::AnchorRule)]);
}

/// Any other plan comes back from the mend as it is.
#[test]
fn a_plan_with_nothing_to_mend_comes_back_as_it_is() {
    // A moment whose keys are inside its words; one whose key is before them.
    for item in [
        moment(1, at(10, 16), 13, Some(11)),
        moment(1, at(10, 16), 9, None),
        moment(1, at(12, 12), 12, None),
    ] {
        let plan = look_plan(vec![item]);
        assert_eq!(anchors_mended(plan.clone(), &transcript()), plan);
    }
    // Every other kind of catalog 4, and a plan of catalog 2.
    let plan = look_plan(items_of_catalog_4(1));
    assert_eq!(anchors_mended(plan.clone(), &transcript()), plan);
    let plan = plan_of_catalog_2();
    assert_eq!(anchors_mended(plan.clone(), &transcript()), plan);
    // A moment's params written under another kind are not a moment to mend.
    let mut other = moment(1, at(10, 15), 15, None);
    other.kind = EventKind::QuoteCard;
    let plan = look_plan(vec![other]);
    assert_eq!(anchors_mended(plan.clone(), &transcript()), plan);
}

/// QT1 (the row as tuned; one a clip until then): at most two text moments in a
/// clip, at least 8 s apart.
#[test]
fn a_third_text_moment_is_over_the_limit_and_one_too_close_is_dropped() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let read = |starts: &[u32]| {
        let items = (1u64..)
            .zip(starts)
            .map(|(id, word)| moment(id, at(*word, word + 6), word + 1, None))
            .collect();
        let (valid, mut dropped) =
            validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap();
        let (valid, refused) = moments_kept(valid, &t);
        dropped.extend(refused);
        let kept: Vec<u64> = valid.items().iter().map(|item| item.id.get()).collect();
        (kept, reasons(&dropped))
    };
    let kind = Some(EventKind::KineticMoment);
    // Words 700 ms apart, six to a moment: 30 words on is 17.2 s after the first one's end.
    assert_eq!(read(&[10, 40]), (vec![1, 2], vec![]));
    assert_eq!(
        read(&[10, 40, 70]),
        (vec![1, 2], vec![(kind, DropReason::OverLimit)])
    );
    // Ten words on: 3.2 s after the first one's end.
    assert_eq!(
        read(&[10, 20, 70]),
        (vec![1, 3], vec![(kind, DropReason::TooClose)])
    );
    // Twenty words on: 10.2 s.
    assert_eq!(read(&[10, 30]), (vec![1, 2], vec![]));
}

#[test]
fn a_text_moment_over_a_visual_is_dropped_and_the_visual_kept_whichever_comes_first() {
    let kind = Some(EventKind::KineticMoment);
    let quote_after = look_item(
        2,
        EventKind::QuoteCard,
        at(16, 22),
        json!({ "quote": { "start": 16, "end": 22 } }),
    );
    let card_before = definition(2, at(4, 10), "Saved", "10 hours a week");
    let sunday = || moment(1, at(10, 16), 11, None);
    let cases = [
        // A card that starts before the moment's frame ends.
        (sunday(), quote_after),
        // A card whose hold runs into the moment.
        (sunday(), card_before),
        // A big emoji on one of its words; an icon on another.
        (sunday(), emoji_at(2, 12, EmojiPlace::Big)),
        (sunday(), icon(2, 14)),
    ];
    for (moment, visual) in cases {
        let other = visual.kind;
        let (valid, dropped) = with_moments(vec![moment, visual]);
        assert_eq!(
            reasons(&dropped),
            [(kind, DropReason::ZoneTaken)],
            "{other:?}"
        );
        let kept: Vec<EventKind> = valid.items().iter().map(|item| item.kind).collect();
        assert_eq!(kept, [other]);
    }
    // A caption mark on its words covers nothing: both are kept.
    let (valid, dropped) = with_moments(vec![sunday(), emphasis(2, 13)]);
    assert_eq!((valid.items().len(), dropped), (2, Vec::new()));
}

#[test]
fn a_text_moment_in_the_first_3_s_or_the_last_2_5_s_is_dropped() {
    let kind = Some(EventKind::KineticMoment);
    // "Here is one trick." from 500 ms, and "I saved 10 hours a week." from 3,300: both
    // within 3 s of the talk's first word. "Then you rest for a day.": its frame ends
    // at 16,060 ms, after 15,500 - 2,500.
    for item in [
        moment(1, at(0, 4), 3, None),
        moment(1, at(4, 10), 7, None),
        moment(1, at(16, 22), 18, None),
    ] {
        let (valid, dropped) = with_moments(vec![item]);
        assert!(valid.items().is_empty());
        assert_eq!(reasons(&dropped), [(kind, DropReason::ZoneTaken)]);
    }
}

#[test]
fn a_text_moment_is_unknown_at_catalog_2_and_a_stored_plan_read_there_loses_it_alone() {
    let kind = Some(EventKind::KineticMoment);
    let (valid, dropped) = run(
        admit(look_plan(vec![moment(1, at(10, 16), 11, None)])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(reasons(&dropped), [(kind, DropReason::UnknownKind)]);
    // A stored plan of catalog 4 with a moment, read by a build without the look.
    let mut stored = plan_of_catalog_2();
    stored.catalog = CATALOG_LOOK;
    stored.items.push(moment(50, at(10, 16), 11, None));
    let (valid, dropped) = run(admit(stored), &PlanConfig::for_catalog(CATALOG_VERSION));
    let (was, was_dropped) = run(plan_of_catalog_2(), &PlanConfig::default());
    assert_eq!(valid, was);
    assert_eq!(dropped.len(), was_dropped.len() + 1);
    let lost: Vec<(Option<EventKind>, DropReason)> = reasons(&dropped)
        .into_iter()
        .filter(|(k, _)| *k == kind)
        .collect();
    assert_eq!(lost, [(kind, DropReason::UnknownKind)]);
}

// --- P323 (D-684, D-666): the shape frame. Its row: 3 to 60 words, one a clip, a
// shape of the closed set, in the video's zone (never while a punch-in holds the
// picture). That its span lies inside one shot is the scene's to know, not `validate`'s.

/// A shape frame over `anchors`, as a model writes it.
fn shape_frame(id: u64, anchors: WordRange, shape: &str) -> PlanItem {
    look_item(
        id,
        EventKind::ShapeFrame,
        anchors,
        json!({ "shape": shape }),
    )
}

#[test]
fn a_shape_frame_is_kept_with_its_shape_over_its_words() {
    for (name, shape) in [("circle", ShapeId::Circle), ("rounded", ShapeId::Rounded)] {
        let (valid, dropped) = at_4(vec![shape_frame(1, at(10, 16), name)]);
        assert_eq!(dropped, [], "{name}");
        let [kept] = valid.items() else {
            panic!("one item kept: {:?}", valid.items());
        };
        assert_eq!(kept.kind, EventKind::ShapeFrame);
        assert_eq!(kept.params, EventParams::ShapeFrame { shape });
        // Word `i` is said from 500 + 700 i for 300 ms: "You" (10) to "Sunday." (15).
        assert_eq!(
            (kept.span.start, kept.span.end),
            (TimeMs::new(7_500), TimeMs::new(11_300))
        );
        assert!(kept.marks.is_empty());
    }
}

#[test]
fn a_shape_frame_is_dropped_under_3_words_and_over_60() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let read = |anchors: WordRange| {
        let plan = admit(look_plan(vec![shape_frame(1, anchors, "circle")]));
        let (valid, dropped) = validate(plan, &t, &BTreeMap::new(), &cfg).unwrap();
        (valid.items().len(), reasons(&dropped))
    };
    let refused = vec![(Some(EventKind::ShapeFrame), DropReason::AnchorRule)];
    assert_eq!(read(at(20, 22)), (0, refused.clone()), "two words");
    assert_eq!(read(at(20, 23)), (1, vec![]), "three words");
    assert_eq!(read(at(20, 80)), (1, vec![]), "sixty words");
    assert_eq!(read(at(20, 81)), (0, refused), "sixty-one words");
}

/// P327c (the founder at CP 3): a shape frame is never on the screen for less than 2
/// seconds. The rule is `frames_kept`, after `validate` (which is as it was: it keeps
/// a frame of three words whatever their time); a shorter one is dropped, not stretched.
#[test]
fn a_shape_frame_under_2_seconds_is_dropped_after_validate() {
    // Word `i` is said from 500 + 700 i for 300 ms: three words from "You" (10) are
    // 7,500 to 9,200, 1.7 s; four are 7,500 to 9,900, 2.4 s.
    let (valid, dropped) = at_4(vec![shape_frame(1, at(10, 13), "circle")]);
    assert_eq!(
        (valid.items().len(), dropped),
        (1, vec![]),
        "validate keeps it"
    );
    let (kept, short) = frames_kept(valid);
    assert!(kept.items().is_empty());
    assert_eq!(
        reasons(&short),
        [(Some(EventKind::ShapeFrame), DropReason::AnchorRule)]
    );
    let (valid, _) = at_4(vec![shape_frame(1, at(10, 14), "rounded"), icon(2, 20)]);
    assert_eq!(frames_kept(valid.clone()), (valid, Vec::new()));
    // Only the frame goes: what stands beside it is kept, in its order.
    let (valid, _) = at_4(vec![
        icon(2, 4),
        shape_frame(1, at(10, 13), "circle"),
        icon(3, 20),
    ]);
    let (kept, short) = frames_kept(valid);
    assert_eq!(short.len(), 1);
    let kinds_kept: Vec<EventKind> = kept.items().iter().map(|item| item.kind).collect();
    assert_eq!(kinds_kept, [EventKind::IconPop, EventKind::IconPop]);
    // A plan without a shape frame comes back as it is: every plan of catalog 2.
    let (before, _) = run(plan_of_catalog_2(), &PlanConfig::default());
    assert_eq!(frames_kept(before.clone()), (before, Vec::new()));
}

#[test]
fn a_shape_that_is_not_of_the_closed_set_is_not_a_shape_frame() {
    let params = json!({ "kind": "shape_frame", "params": { "shape": "star" } });
    assert!(serde_json::from_value::<ItemParams>(params).is_err());
}

/// A shape frame's params under another kind are not that kind's: written as a model
/// writes them they do not match the kind, and the detector's arm is not a model's to
/// write. Either way the item is dropped, and nothing is held in a shape.
#[test]
fn a_shape_frame_s_params_under_another_kind_are_dropped() {
    let detected = ItemParams::Detected(EventParams::ShapeFrame {
        shape: ShapeId::Circle,
    });
    let written = serde_json::from_value::<ItemParams>(
        json!({ "kind": "shape_frame", "params": { "shape": "circle" } }),
    )
    .unwrap();
    for (params, reason) in [
        (detected, DropReason::WrongProducer),
        (written, DropReason::ParamsMismatch),
    ] {
        let (valid, dropped) = at_4(vec![item(1, EventKind::Emoji, at(10, 11), params)]);
        assert!(valid.items().is_empty());
        assert_eq!(reasons(&dropped), [(Some(EventKind::Emoji), reason)]);
    }
}

/// QT1 (D-666's row as tuned; one a clip until then): at most two shape frames in a
/// clip, at least 8 s apart.
#[test]
fn a_third_shape_frame_is_over_the_limit_and_one_too_close_is_dropped() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let read = |starts: &[u32]| {
        let items = (1u64..)
            .zip(starts)
            .map(|(id, word)| shape_frame(id, at(*word, word + 10), "circle"))
            .collect();
        let (valid, dropped) =
            validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap();
        let kept: Vec<u64> = valid.items().iter().map(|item| item.id.get()).collect();
        (kept, reasons(&dropped))
    };
    let kind = Some(EventKind::ShapeFrame);
    assert_eq!(read(&[10, 80]), (vec![1, 2], vec![]));
    assert_eq!(
        read(&[10, 80, 120]),
        (vec![1, 2], vec![(kind, DropReason::OverLimit)])
    );
    // Words 700 ms apart, ten to a frame: 20 words on starts 7.4 s after the first one's end.
    assert_eq!(
        read(&[10, 30, 80]),
        (vec![1, 3], vec![(kind, DropReason::TooClose)])
    );
    // Thirty words on: 14.4 s.
    assert_eq!(read(&[10, 40]), (vec![1, 2], vec![]));
}

/// D-684: the video's zone is one thing's at a time: a shape frame and a
/// punch-in never hold the picture together, whichever the plan names first.
#[test]
fn a_shape_frame_and_a_punch_in_never_overlap_and_the_first_named_is_kept() {
    let punch = |id: u64, anchors: WordRange| {
        let zoom = ItemParams::PunchIn {
            scale: ZoomScale::Mild,
            motion: ZoomMotion::Snap,
        };
        item(id, EventKind::PunchIn, anchors, zoom)
    };
    let kinds_kept = |valid: &ValidPlan| -> Vec<EventKind> {
        valid.items().iter().map(|item| item.kind).collect()
    };
    // The punch-in first: the shape frame that starts inside it is dropped.
    let (valid, dropped) = at_4(vec![
        punch(1, at(11, 13)),
        shape_frame(2, at(12, 18), "circle"),
    ]);
    assert_eq!(kinds_kept(&valid), [EventKind::PunchIn]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::ShapeFrame), DropReason::ZoneTaken)]
    );
    // The shape frame first: the punch-in inside it is the one dropped.
    let (valid, dropped) = at_4(vec![
        shape_frame(1, at(10, 18), "circle"),
        punch(2, at(12, 14)),
    ]);
    assert_eq!(kinds_kept(&valid), [EventKind::ShapeFrame]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::PunchIn), DropReason::ZoneTaken)]
    );
    // Apart in time, both are kept.
    let (valid, dropped) = at_4(vec![
        punch(1, at(4, 6)),
        shape_frame(2, at(12, 18), "circle"),
    ]);
    assert_eq!(dropped, []);
    assert_eq!(
        kinds_kept(&valid),
        [EventKind::PunchIn, EventKind::ShapeFrame]
    );
}

/// D-666: a shape frame is one of V-9's visuals: none starts within 2.5 s of
/// a card's start.
#[test]
fn a_shape_frame_within_2_5_s_of_a_card_s_start_is_dropped_for_density() {
    let (valid, dropped) = at_4(vec![
        list(1, two_rows()),
        shape_frame(2, at(11, 17), "circle"),
    ]);
    assert_eq!(kinds(&valid), BTreeSet::from([EventKind::ListBuilder]));
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::ShapeFrame), DropReason::Density)]
    );
}

#[test]
fn a_shape_frame_is_unknown_at_catalog_2_and_a_stored_plan_read_there_loses_it_alone() {
    let kind = Some(EventKind::ShapeFrame);
    let (valid, dropped) = run(
        admit(look_plan(vec![shape_frame(1, at(14, 20), "circle")])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(reasons(&dropped), [(kind, DropReason::UnknownKind)]);
    // A stored plan of catalog 4 with a shape frame, read by a build without the look.
    let mut stored = plan_of_catalog_2();
    stored.catalog = CATALOG_LOOK;
    stored.items.push(shape_frame(50, at(14, 20), "circle"));
    let (valid, dropped) = run(admit(stored), &PlanConfig::for_catalog(CATALOG_VERSION));
    let (was, was_dropped) = run(plan_of_catalog_2(), &PlanConfig::default());
    assert_eq!(valid, was);
    assert_eq!(dropped.len(), was_dropped.len() + 1);
    let lost: Vec<(Option<EventKind>, DropReason)> = reasons(&dropped)
        .into_iter()
        .filter(|(k, _)| *k == kind)
        .collect();
    assert_eq!(lost, [(kind, DropReason::UnknownKind)]);
}

// --- P324 (D-684, D-666): the transition. Its row: one word, the word it points at;
// a wipe of the closed set; three a clip, 8 s apart; a zone of its own, so it takes
// nothing from another item. It is not one of V-9's visuals, but none is kept within
// 2.5 s of a card's start (`wipes_kept`), whichever the plan names first.

/// A transition on the word `word`, as a model writes it.
fn transition(id: u64, word: u32, wipe: &str) -> PlanItem {
    look_item(
        id,
        EventKind::Transition,
        at(word, word + 1),
        json!({ "at": word, "kind": wipe }),
    )
}

#[test]
fn a_transition_is_kept_at_its_word_s_start_with_its_wipe() {
    for (name, wipe) in [
        ("circle_wipe", TransitionId::CircleWipe),
        ("diagonal_wipe", TransitionId::DiagonalWipe),
        ("slide_wipe", TransitionId::SlideWipe),
        ("blinds_wipe", TransitionId::BlindsWipe),
        ("shutter_wipe", TransitionId::ShutterWipe),
    ] {
        let (valid, dropped) = at_4(vec![transition(1, 10, name)]);
        assert_eq!(dropped, [], "{name}");
        let [kept] = valid.items() else {
            panic!("one item kept: {:?}", valid.items());
        };
        // Word `i` starts at 500 + 700 i: "You" (10).
        let start = TimeMs::new(7_500);
        assert_eq!(kept.kind, EventKind::Transition);
        assert_eq!(kept.params, EventParams::Transition { at: start, wipe });
        assert_eq!(kept.marks, [start]);
        assert_eq!(kept.span.start, start);
    }
}

#[test]
fn a_transition_is_dropped_for_each_thing_its_row_refuses() {
    let refused = |item: PlanItem| {
        let (valid, dropped) = at_4(vec![item]);
        assert!(valid.items().is_empty());
        reasons(&dropped)
    };
    let kind = Some(EventKind::Transition);
    // Anchored to two words: a transition is a point.
    let two = look_item(
        1,
        EventKind::Transition,
        at(10, 12),
        json!({ "at": 10, "kind": "circle_wipe" }),
    );
    assert_eq!(refused(two), [(kind, DropReason::AnchorRule)]);
    // Pointed at a word that is not its own.
    let other = look_item(
        1,
        EventKind::Transition,
        at(10, 11),
        json!({ "at": 12, "kind": "circle_wipe" }),
    );
    assert_eq!(refused(other), [(kind, DropReason::AnchorRule)]);
    // Outside the transcript.
    let beyond = transition(1, 40, "circle_wipe");
    assert_eq!(refused(beyond).len(), 1);
    // A wipe that is not of the closed set does not read.
    let params = json!({ "kind": "transition", "params": { "at": 10, "kind": "star_wipe" } });
    assert!(serde_json::from_value::<ItemParams>(params).is_err());
}

/// QT1 (D-666's row as tuned; three, 8 s apart until then): at most four transitions
/// in a clip, at least 6 s apart.
#[test]
fn a_fifth_transition_is_over_the_limit_and_one_too_close_is_dropped() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let read = |words: &[u32]| {
        let items = (1u64..)
            .zip(words)
            .map(|(id, word)| transition(id, *word, "circle_wipe"))
            .collect();
        let (valid, dropped) =
            validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap();
        let kept: Vec<u64> = valid.items().iter().map(|item| item.id.get()).collect();
        (kept, reasons(&dropped))
    };
    let kind = Some(EventKind::Transition);
    // Words 700 ms apart: 30 words are 21 s.
    assert_eq!(read(&[10, 40, 70, 100]), (vec![1, 2, 3, 4], vec![]));
    assert_eq!(
        read(&[10, 40, 70, 100, 130]),
        (vec![1, 2, 3, 4], vec![(kind, DropReason::OverLimit)])
    );
    // Five words on: 3.5 s after the one before.
    assert_eq!(
        read(&[10, 15, 40]),
        (vec![1, 3], vec![(kind, DropReason::TooClose)])
    );
    // Eight words on, 5.6 s, is too close still; twelve words on, 8.4 s, is not.
    assert_eq!(
        read(&[10, 18, 40]),
        (vec![1, 3], vec![(kind, DropReason::TooClose)])
    );
    assert_eq!(read(&[10, 22]), (vec![1, 2], vec![]));
}

/// QT1: a transition whose wipe would sweep a kept text moment's frame gives way
/// (`Density`) and the moment stays; one clear of the frame is kept.
#[test]
fn a_transition_in_a_kept_text_moments_frame_gives_way() {
    let t = long_transcript(150);
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    // The moment: words 10 to 15, on screen 7,500 to 11,860 ms. Word 12 starts at 8,900;
    // word 40 at 28,500.
    let items = vec![
        moment(1, at(10, 16), 11, None),
        transition(2, 12, "circle_wipe"),
        transition(3, 40, "diagonal_wipe"),
    ];
    let (valid, mut dropped) =
        validate(admit(look_plan(items)), &t, &BTreeMap::new(), &cfg).unwrap();
    let (valid, crowded) = wipes_kept(valid);
    dropped.extend(crowded);
    let (valid, refused) = moments_kept(valid, &t);
    dropped.extend(refused);
    let kept: Vec<u64> = valid.items().iter().map(|item| item.id.get()).collect();
    assert_eq!(kept, [1, 3]);
    assert_eq!(
        reasons(&dropped),
        [(Some(EventKind::Transition), DropReason::Density)]
    );
}

/// `at_4`, then the transition's own rule, as the worker runs the two (`look_api.rs`).
fn wiped(items: Vec<PlanItem>) -> (ValidPlan, Vec<Dropped>) {
    let (valid, mut dropped) = at_4(items);
    let (valid, crowded) = wipes_kept(valid);
    dropped.extend(crowded);
    (valid, dropped)
}

/// D-684: no transition within 2.5 s of a card's start, before it or after,
/// whichever the plan names first; the card is kept. The rule is `wipes_kept`,
/// after `validate` (which is as it was: it keeps both).
#[test]
fn a_transition_within_2_5_s_of_a_card_s_start_is_dropped_and_the_card_kept() {
    let kinds_kept = |valid: &ValidPlan| -> Vec<EventKind> {
        valid.items().iter().map(|item| item.kind).collect()
    };
    let crowded = vec![(Some(EventKind::Transition), DropReason::Density)];
    // The list starts at word 10 (7,500 ms). Word 12 starts 1.4 s after it, word 8 1.4 s
    // before it.
    for word in [12, 8] {
        for list_first in [true, false] {
            let (card, wipe) = (list(1, two_rows()), transition(2, word, "circle_wipe"));
            let items = if list_first {
                vec![card, wipe]
            } else {
                vec![wipe, card]
            };
            let (valid, dropped) = wiped(items);
            assert_eq!(kinds_kept(&valid), [EventKind::ListBuilder], "{word}");
            assert_eq!(reasons(&dropped), crowded, "{word} {list_first}");
        }
    }
    // Word 6 starts 2.8 s before the list: both are kept.
    let (valid, dropped) = wiped(vec![list(1, two_rows()), transition(2, 6, "circle_wipe")]);
    assert_eq!(dropped, []);
    assert_eq!(
        kinds_kept(&valid),
        [EventKind::Transition, EventKind::ListBuilder]
    );
    // A plan without a transition comes back as it is, with nothing dropped: every plan
    // of catalog 2, and the whole sample of catalog 4's other kinds.
    let (before, _) = at_4(vec![list(1, two_rows()), icon(2, 20)]);
    assert_eq!(wipes_kept(before.clone()), (before, Vec::new()));
    let (before, _) = run(plan_of_catalog_2(), &PlanConfig::default());
    assert_eq!(wipes_kept(before.clone()), (before, Vec::new()));
}

/// D-666: a transition is not one of V-9's visuals and takes no zone another
/// item is in: an icon on the same word is kept beside it.
#[test]
fn a_transition_takes_nothing_from_a_visual_on_the_same_word() {
    let (valid, dropped) = wiped(vec![icon(1, 13), transition(2, 13, "diagonal_wipe")]);
    assert_eq!(dropped, []);
    assert_eq!(
        kinds(&valid),
        BTreeSet::from([EventKind::IconPop, EventKind::Transition])
    );
    // Nor from a shape frame it lands in.
    let (valid, dropped) = wiped(vec![
        shape_frame(1, at(10, 18), "circle"),
        transition(2, 16, "circle_wipe"),
    ]);
    assert_eq!(dropped, []);
    assert_eq!(valid.items().len(), 2);
}

#[test]
fn a_transition_is_unknown_at_catalog_2_and_a_stored_plan_read_there_loses_it_alone() {
    let kind = Some(EventKind::Transition);
    let (valid, dropped) = run(
        admit(look_plan(vec![transition(1, 10, "circle_wipe")])),
        &PlanConfig::default(),
    );
    assert!(valid.items().is_empty());
    assert_eq!(reasons(&dropped), [(kind, DropReason::UnknownKind)]);
    // A stored plan of catalog 4 with a transition, read by a build without the look.
    let mut stored = plan_of_catalog_2();
    stored.catalog = CATALOG_LOOK;
    stored.items.push(transition(50, 16, "circle_wipe"));
    let (valid, dropped) = run(admit(stored), &PlanConfig::for_catalog(CATALOG_VERSION));
    let (was, was_dropped) = run(plan_of_catalog_2(), &PlanConfig::default());
    assert_eq!(valid, was);
    assert_eq!(dropped.len(), was_dropped.len() + 1);
    let lost: Vec<(Option<EventKind>, DropReason)> = reasons(&dropped)
        .into_iter()
        .filter(|(k, _)| *k == kind)
        .collect();
    assert_eq!(lost, [(kind, DropReason::UnknownKind)]);
}
