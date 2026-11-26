//! (V6.4, P247) The Director's types (TS §45.1, v6.4implementation D-569,
//! D-570): the drafts and the plan round-trip through serde; a `ShortSpec`
//! serializes (Rust never reads one back); a sentence range refuses an empty
//! or reversed range on read; the V6.4 limits hold their relations to V6.3's;
//! and no product source but `offcut-plan/src/shorts.rs` builds a `ShortSpec`
//! (INV-25, with `offcut-plan`'s trybuild case on the struct literal).
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::path::{Path, PathBuf};

use offcut_types::{
    Assembly, DropShortReason, DroppedShort, DurMs, Label, MAX_CLIP_DURATION, MAX_DIRECTOR_PARTS,
    MAX_PARTS_PER_SHORT, MAX_SHORT_DURATION, MAX_SHORTS_PER_SOURCE, MIN_SHORT_DURATION,
    MIN_SHORTS_PER_SOURCE, PART_LEAD, PART_TAIL, Part, PartDraft, PartRole, PlanSource,
    SHORTS_FORMAT, SentenceIdx, SentenceRange, ShortDraft, ShortId, ShortSpec, ShortStyle,
    ShortsPlan, SourceMs, SourceSpan,
};
use serde_json::json;

fn range(start: u32, end: u32) -> SentenceRange {
    SentenceRange {
        start: SentenceIdx::new(start),
        end: SentenceIdx::new(end),
    }
}

fn plan() -> ShortsPlan {
    ShortsPlan {
        format: SHORTS_FORMAT,
        source: PlanSource::Model {
            provider: "deepseek".to_owned(),
            model: "deepseek-chat".to_owned(),
        },
        shorts: vec![
            ShortDraft {
                title: Label::new("Why the data matters".to_owned()),
                style: ShortStyle::Explainer,
                parts: vec![
                    PartDraft {
                        sentences: range(3, 5),
                        role: PartRole::Hook,
                    },
                    PartDraft {
                        sentences: range(9, 12),
                        role: PartRole::Payoff,
                    },
                ],
                why: Label::new("A question, then its answer".to_owned()),
            },
            ShortDraft {
                title: Label::new("Three reasons".to_owned()),
                style: ShortStyle::Listicle,
                parts: vec![PartDraft {
                    sentences: range(20, 26),
                    role: PartRole::Body,
                }],
                why: Label::new("A list said in one breath".to_owned()),
            },
        ],
    }
}

#[test]
fn the_plan_and_its_drafts_round_trip() {
    let plan = plan();
    let text = serde_json::to_string(&plan).unwrap();
    assert_eq!(serde_json::from_str::<ShortsPlan>(&text).unwrap(), plan);
    // The wire form: snake_case styles and roles, the source as V6.2's tagged object.
    let value: serde_json::Value = serde_json::from_str(&text).unwrap();
    assert_eq!(value["format"], json!(1));
    assert_eq!(
        value["source"],
        json!({ "kind": "model", "provider": "deepseek", "model": "deepseek-chat" })
    );
    assert_eq!(value["shorts"][1]["style"], json!("listicle"));
    assert_eq!(
        value["shorts"][0]["parts"][0],
        json!({ "sentences": { "start": 3, "end": 5 }, "role": "hook" })
    );
    for style in [
        ShortStyle::Hook,
        ShortStyle::Story,
        ShortStyle::Listicle,
        ShortStyle::Explainer,
        ShortStyle::Quote,
        ShortStyle::Reaction,
        ShortStyle::Trivia,
    ] {
        let text = serde_json::to_string(&style).unwrap();
        assert_eq!(serde_json::from_str::<ShortStyle>(&text).unwrap(), style);
    }
    let rules = ShortsPlan {
        source: PlanSource::Rules,
        ..plan
    };
    let text = serde_json::to_string(&rules).unwrap();
    assert_eq!(serde_json::from_str::<ShortsPlan>(&text).unwrap(), rules);
}

#[test]
fn a_draft_with_an_unknown_field_is_refused() {
    let mut value = serde_json::to_value(plan()).unwrap();
    value["shorts"][0]["score"] = json!(9);
    assert!(serde_json::from_value::<ShortsPlan>(value).is_err());
    let mut value = serde_json::to_value(plan()).unwrap();
    value["shorts"][0]["parts"][0]["sentences"]["length"] = json!(2);
    assert!(serde_json::from_value::<ShortsPlan>(value).is_err());
}

#[test]
fn a_sentence_range_refuses_empty_and_reversed_on_read() {
    assert_eq!(
        serde_json::from_value::<SentenceRange>(json!({ "start": 4, "end": 5 })).unwrap(),
        range(4, 5)
    );
    for (start, end) in [(4, 4), (5, 4), (0, 0)] {
        let read = serde_json::from_value::<SentenceRange>(json!({ "start": start, "end": end }));
        assert!(read.is_err(), "{start}..{end} was read");
    }
    // Inside a plan too: one bad range refuses the plan as read.
    let mut value = serde_json::to_value(plan()).unwrap();
    value["shorts"][1]["parts"][0]["sentences"] = json!({ "start": 26, "end": 20 });
    assert!(serde_json::from_value::<ShortsPlan>(value).is_err());
}

#[test]
fn a_short_spec_serializes_with_its_assembly_and_ranges() {
    let span = |start: u32, end: u32| SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end),
    };
    let assembly = Assembly::from_parts(
        vec![
            Part {
                src: span(12_000, 18_500),
                role: PartRole::Hook,
            },
            Part {
                src: span(40_100, 61_000),
                role: PartRole::Payoff,
            },
        ],
        DurMs::new(1_200_000),
    )
    .unwrap();
    let spec = ShortSpec::from_validated(
        ShortId::new(2),
        Label::new("Why the data matters".to_owned()),
        ShortStyle::Explainer,
        Label::new("A question, then its answer".to_owned()),
        assembly.clone(),
        vec![range(3, 5), range(9, 12)],
        PlanSource::Rules,
    );
    assert_eq!(spec.id(), ShortId::new(2));
    assert_eq!(spec.assembly(), &assembly);
    assert_eq!(spec.ranges(), &[range(3, 5), range(9, 12)]);
    let value = serde_json::to_value(&spec).unwrap();
    assert_eq!(value["id"], json!(2));
    assert_eq!(value["title"], json!("Why the data matters"));
    assert_eq!(value["style"], json!("explainer"));
    assert_eq!(
        value["ranges"],
        json!([{ "start": 3, "end": 5 }, { "start": 9, "end": 12 }])
    );
    assert_eq!(value["source"], json!({ "kind": "rules" }));
    assert_eq!(value["assembly"], serde_json::to_value(&assembly).unwrap());
}

#[test]
fn a_dropped_short_round_trips_with_every_reason() {
    for reason in [
        DropShortReason::OutsideTranscript,
        DropShortReason::Empty,
        DropShortReason::TooShort,
        DropShortReason::TooLong,
        DropShortReason::TooManyParts,
        DropShortReason::Overlap,
        DropShortReason::SharedTooMuch,
        DropShortReason::Duplicate,
        DropShortReason::TooFewWords,
        DropShortReason::OverLimit,
        DropShortReason::Assembly,
    ] {
        let dropped = DroppedShort { index: 3, reason };
        let text = serde_json::to_string(&dropped).unwrap();
        assert_eq!(
            serde_json::from_str::<DroppedShort>(&text).unwrap(),
            dropped
        );
    }
    assert_eq!(
        serde_json::to_value(DroppedShort {
            index: 0,
            reason: DropShortReason::Duplicate
        })
        .unwrap(),
        json!({ "index": 0, "reason": "duplicate" })
    );
}

// D-570: the Director's part limit never exceeds the Assembly's. Checked when
// this test file compiles (the limits are constants).
const _: () = assert!(MAX_DIRECTOR_PARTS <= MAX_PARTS_PER_SHORT);
const _: () = assert!(MIN_SHORTS_PER_SOURCE <= MAX_SHORTS_PER_SOURCE);
const _: () = assert!(MIN_SHORT_DURATION.get() < MAX_SHORT_DURATION.get());
const _: () = assert!(PART_LEAD.get() < PART_TAIL.get());

#[test]
fn the_v6_4_limits_hold_against_v6_3s() {
    // A short is at most a clip's length (TS §44.2).
    assert_eq!(MAX_SHORT_DURATION, MAX_CLIP_DURATION);
    assert_eq!(ShortId::new(7).get(), 7);
}

/// Every `.rs` file under `dir`, recursively.
fn rust_files(dir: &Path, into: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            rust_files(&path, into);
        } else if path.extension().is_some_and(|e| e == "rs") {
            into.push(path);
        }
    }
}

#[test]
fn only_offcut_plans_shorts_rs_builds_a_short_spec() {
    // INV-25 (the founder's B3 answer): `from_validated` is public only
    // because `offcut-plan` is another crate. Every product source of the
    // workspace (each crate's `src/`, and the server's) is read; tests may
    // build one to prove its form.
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let mut sources = Vec::new();
    for entry in std::fs::read_dir(root.join("crates")).unwrap().flatten() {
        rust_files(&entry.path().join("src"), &mut sources);
    }
    rust_files(&root.join("server/src"), &mut sources);
    assert!(
        sources.len() > 100,
        "the workspace's sources were found ({})",
        sources.len()
    );
    let allowed = [
        "crates/offcut-types/src/shorts.rs",
        "crates/offcut-plan/src/shorts.rs",
    ];
    let callers: Vec<String> = sources
        .iter()
        .filter(|path| {
            std::fs::read_to_string(path)
                .unwrap()
                .contains("from_validated")
        })
        .map(|path| {
            let relative = path.strip_prefix(&root).unwrap();
            relative.to_string_lossy().replace('\\', "/")
        })
        .filter(|path| !allowed.contains(&path.as_str()))
        .collect();
    assert_eq!(
        callers,
        Vec::<String>::new(),
        "ShortSpec::from_validated is called outside offcut-plan/src/shorts.rs"
    );
}
