//! V6.6b (v6.6bimplementation D-693): `fixtures/plans/look-a01.json`, the
//! plan the e2e fake answers a catalog-4 request with. It is derived, never
//! recorded: the hand-made plan of `web/tests-e2e/fixtures/plan/` for the
//! reference clip (script `a01`), stamped 4, and from the first card on, with
//! one item of each kind that is drawable. This test holds it to that: every
//! item of the older fixture is in it unchanged, every item is written in
//! catalog 4, and on the clip's transcript (the committed cloud answer) the
//! older items validate as they do in the older fixture.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::collections::BTreeMap;
use std::path::PathBuf;

use offcut_plan::validate_look::{admit, wipes_kept, written_in};
// P321e (D-711): the text moment's own rule, after `validate`.
use offcut_plan::validate_moment::moments_kept;
use offcut_plan::validate_shape::frames_kept;
use offcut_plan::{CATALOG_LOOK, CATALOG_VERSION, PlanConfig, catalog, catalog_look, validate};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{EditPlan, EmojiPlace, EventKind, EventParams, Transcript};
use serde_json::Value;

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn read(file: &str) -> Value {
    let path = root().join(file);
    serde_json::from_slice(&std::fs::read(&path).unwrap_or_else(|e| panic!("{file}: {e}"))).unwrap()
}

/// A `PlanResponse` file's plan, and the rest of the answer.
fn answer(file: &str) -> (EditPlan, Value) {
    let mut value = read(file);
    let plan = serde_json::from_value(value["plan"].take()).unwrap();
    (plan, value)
}

fn look() -> (EditPlan, Value) {
    answer("fixtures/plans/look-a01.json")
}

fn older() -> (EditPlan, Value) {
    answer("web/tests-e2e/fixtures/plan/speech_60s_portrait.json")
}

/// The clip's transcript as the page hears it: the committed Groq answer
/// without the two words it invents in the silent end, which the silence
/// guard drops (`plan-fixtures.ts`' `INVENTED`).
fn transcript() -> Transcript {
    let cloud = read("web/tests-e2e/fixtures/cloud/speech_60s_portrait.json");
    let words = cloud["words"].as_array().unwrap();
    let heard = &words[..words.len() - 2];
    let raw = heard
        .iter()
        .map(|w| RawWord {
            text: w["text"].as_str().unwrap().to_owned(),
            start_ms: w["start_ms"].as_u64().unwrap() as u32,
            end_ms: w["end_ms"].as_u64().unwrap() as u32,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(raw, "cloud")
}

#[test]
fn it_is_an_answer_of_catalog_4_from_a_model() {
    let (plan, rest) = look();
    assert_eq!(plan.catalog, CATALOG_LOOK);
    assert!(matches!(
        plan.source,
        offcut_types::PlanSource::Model { .. }
    ));
    assert!(rest["plans_remaining"].is_u64(), "{rest}");
    assert!(!plan.items.is_empty());
}

#[test]
fn every_item_of_the_older_fixture_is_in_it_unchanged_and_in_order() {
    let (look, look_rest) = look();
    let (older, older_rest) = older();
    assert_eq!(older.catalog, CATALOG_VERSION);
    let mut at = 0;
    for item in &older.items {
        let found = look.items[at..]
            .iter()
            .position(|other| other == item)
            .unwrap_or_else(|| panic!("item {:?} of the older fixture", item.id));
        at += found + 1;
    }
    // Everything outside the items and the stamp is the older fixture's.
    assert_eq!(
        EditPlan {
            catalog: older.catalog,
            items: older.items.clone(),
            ..look
        },
        older
    );
    assert_eq!(look_rest, older_rest);
}

#[test]
fn every_item_is_written_in_catalog_4_and_has_its_own_id() {
    let (plan, _) = look();
    let mut ids: Vec<u64> = plan.items.iter().map(|item| item.id.get()).collect();
    ids.sort_unstable();
    ids.dedup();
    assert_eq!(ids.len(), plan.items.len());
    for item in &plan.items {
        assert!(written_in(CATALOG_LOOK, item), "{:?}", item.id);
    }
}

#[test]
fn on_the_clip_s_transcript_it_validates_at_catalog_4() {
    let t = transcript();
    let (look, _) = look();
    let items = look.items.len();
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let (valid, dropped) = validate(admit(look), &t, &BTreeMap::new(), &cfg).unwrap();
    assert_eq!(valid.items().len() + dropped.len(), items);
    // The older fixture's items are kept or dropped here exactly as in the older fixture.
    let (older, _) = older();
    let (was, was_dropped) = validate(older, &t, &BTreeMap::new(), &PlanConfig::default()).unwrap();
    for item in was.items() {
        assert!(valid.items().contains(item), "{:?}", item.id);
    }
    for drop in &was_dropped {
        assert!(dropped.contains(drop), "{drop:?}");
    }
    // The fixture is one a spec can read its expectations from: its items are kept.
    assert!(valid.items().len() >= was.items().len());
    assert!(!was.items().is_empty());
}

/// P298 (replaces P293's "before catalog 4's first row it is the older
/// fixture stamped 4"): beside the older fixture's items it holds one item
/// of each kind of catalog 4 that has a row, each kept on the clip's
/// transcript under catalog 4's config, so a spec can look for its card; and
/// read under catalog 2's config it is the older fixture's valid plan. A
/// kind's prompt adds its item to the fixture with its row.
///
/// P310 (D-679): after those it holds one emoji at the place `big`, kept
/// under catalog 4's config. Read under catalog 2's it is dropped (the
/// place is not catalog 2's), so the last lines below still hold.
#[test]
fn it_holds_one_kept_item_of_each_kind_catalog_4_adds() {
    let own: Vec<EventKind> = catalog_look()[catalog().len()..]
        .iter()
        .map(|row| row.kind)
        .collect();
    assert!(!own.is_empty(), "catalog 4 has rows of its own");
    let (look, _) = look();
    let (older, _) = older();
    let added: Vec<EventKind> = look
        .items
        .iter()
        .filter(|item| !older.items.contains(item))
        .map(|item| item.kind)
        .collect();
    let with_big: Vec<EventKind> = own.iter().copied().chain([EventKind::Emoji]).collect();
    assert_eq!(
        added, with_big,
        "one item a kind, in the catalog's order, then the big emoji"
    );
    let is_big = |params: &EventParams| {
        matches!(
            params,
            EventParams::Emoji {
                place: EmojiPlace::Big,
                ..
            }
        )
    };
    let t = transcript();
    let cfg = PlanConfig::for_catalog(CATALOG_LOOK);
    let (valid, dropped) = validate(admit(look.clone()), &t, &BTreeMap::new(), &cfg).unwrap();
    for kind in &own {
        let kept = valid.items().iter().filter(|item| item.kind == *kind);
        assert_eq!(kept.count(), 1, "{kind:?} is kept: {dropped:?}");
    }
    // P321e (D-711): the text moment passes its own rule too, and nothing else changes.
    let (moments, refused) = moments_kept(valid.clone(), &t);
    assert_eq!(refused, [], "the moment holds where it is");
    assert_eq!(moments, valid);
    // P324 (D-684): and the transition its own: no card starts within 2.5 s of it.
    assert_eq!(wipes_kept(valid.clone()), (valid.clone(), Vec::new()));
    // P327c (CP 3): and the shape frame its own: it is on its words for 2 s or more.
    assert_eq!(frames_kept(valid.clone()), (valid.clone(), Vec::new()));
    let big = valid.items().iter().filter(|item| is_big(&item.params));
    assert_eq!(big.count(), 1, "the big emoji is kept");
    // A build without the look reads the same file as the older plan.
    let at_2 = validate(admit(look), &t, &BTreeMap::new(), &PlanConfig::default()).unwrap();
    assert!(!at_2.0.items().iter().any(|item| is_big(&item.params)));
    let was = validate(older, &t, &BTreeMap::new(), &PlanConfig::default()).unwrap();
    assert_eq!(at_2.0, was.0);
}
