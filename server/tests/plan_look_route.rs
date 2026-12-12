//! `POST /plan` by catalog (v6.6bimplementation D-690, D-692, §15.4, DC-28)
//! on a fake provider and a real Postgres. A request of catalog 2 is answered
//! as before V6.6b: the system text the provider is handed is the `@v2`
//! snapshot file byte for byte (`@v3` with cuts), the schema is those files',
//! and the plan holds only what catalog 2 holds. A request of catalog 4 gets
//! prompt 4 and a plan stamped 4. Any other number is refused as before.
//!
//! The shared fake provider records the system and user texts, not the
//! schema. The route chooses the pair in one place (`texts_by_catalog`), so
//! the schema is tested there, and the system text read at the provider says
//! which pair the request got.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

mod common;

use std::path::PathBuf;

use common::plan::{person, post, request};
use common::{FAKE_PLAN, TestApp};
use offcut_api::plan::parse::{parse_plan, parse_plan_at};
use offcut_api::plan::route::texts_by_catalog;
use offcut_api_types::{ApiError, ApiErrorCode, PlanResponse};
use offcut_plan::prompt::{
    output_schema, output_schema_v3, output_schema_v4, system_prompt, system_prompt_v3,
    system_prompt_v4,
};
use offcut_plan::{CATALOG_LOOK, CATALOG_VERSION};
use offcut_types::{Cut, EventKind, PlanSource};
use reqwest::StatusCode;
use serde_json::{Value, json};

/// The body of a snapshot file of `offcut-plan`: what follows insta's header
/// (`---`, `source:`, `expression:`, `---`), as the file holds it.
fn snapshot(file: &str) -> String {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../crates/offcut-plan/tests/snapshots")
        .join(file);
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{file}: {e}"));
    let after_first = text.strip_prefix("---\n").expect("insta's header");
    let (_, body) = after_first.split_once("\n---\n").expect("the header's end");
    body.to_owned()
}

/// A text as insta stores it: without the white space at its end, then one
/// line end. (The prompts end with exactly one line end; this says so.)
fn stored(text: &str) -> String {
    format!("{}\n", text.trim_end())
}

/// The system text of each call the fake provider received.
fn systems(app: &TestApp) -> Vec<String> {
    let received = app.plan.received.lock().unwrap();
    received.iter().map(|(system, _)| system.clone()).collect()
}

fn body_of(catalog: u32, cuts: bool) -> Value {
    let mut body = serde_json::to_value(request()).unwrap();
    body["catalog"] = json!(catalog);
    if cuts {
        body["cuts"] = json!(true);
    }
    body
}

fn source() -> PlanSource {
    PlanSource::Model {
        provider: "fake".to_owned(),
        model: "fake-model".to_owned(),
    }
}

/// §15.4: a request of catalog 2 gets the system text of before, byte for
/// byte with the snapshot files that pin it, and a plan stamped 2.
#[tokio::test]
async fn a_catalog_2_request_is_handed_the_v2_text_and_with_cuts_the_v3_text() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;

    let response = post(&app, Some(&token), &body_of(CATALOG_VERSION, false)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let plain: PlanResponse = response.json().await.unwrap();
    assert_eq!(plain.plan.catalog, CATALOG_VERSION);

    let response = post(&app, Some(&token), &body_of(CATALOG_VERSION, true)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let with_cuts: PlanResponse = response.json().await.unwrap();
    assert_eq!(with_cuts.plan.catalog, CATALOG_VERSION);

    let handed = systems(&app);
    assert_eq!(handed.len(), 2);
    // The bytes of the files, and the functions the files pin.
    assert_eq!(
        stored(&handed[0]),
        snapshot("catalog_snapshot__system_prompt@v2.snap")
    );
    assert_eq!(
        stored(&handed[1]),
        snapshot("catalog_snapshot__system_prompt@v3.snap")
    );
    assert_eq!(handed, [system_prompt(), system_prompt_v3()]);
    assert_eq!(handed[0], stored(&handed[0]), "one line end at the end");
    assert_eq!(handed[1], stored(&handed[1]), "one line end at the end");

    // As before V6.6b, a request that does not say `catalog: 4` is the same body
    // with the same answer: the fake's plan, one item.
    assert_eq!(plain.plan, parse_plan(FAKE_PLAN, source()).unwrap().plan);
}

/// §15.4, the schema: the pair a catalog-2 request keeps is the pair step 6
/// built, untouched, and those schemas are the `@v2` and `@v3` files'.
#[test]
fn the_schema_of_a_catalog_2_request_is_the_v2_file_s_and_with_cuts_the_v3_file_s() {
    for (cuts, system, schema, file) in [
        (
            false,
            system_prompt(),
            output_schema(),
            "catalog_snapshot__output_schema@v2.snap",
        ),
        (
            true,
            system_prompt_v3(),
            output_schema_v3(),
            "catalog_snapshot__output_schema@v3.snap",
        ),
    ] {
        let kept = texts_by_catalog(CATALOG_VERSION, cuts, (system.clone(), schema.clone()));
        assert_eq!(kept, (system, schema.clone()), "cuts: {cuts}");
        let pinned: Value = serde_json::from_str(&snapshot(file)).unwrap();
        assert_eq!(kept.1, pinned, "{file}");
        // The same bytes in the one form a schema is sent in, whatever the adapter.
        assert_eq!(kept.1.to_string(), pinned.to_string(), "{file}");
    }
    // Any number that is not 4 keeps the pair too (the route refuses those before step 6).
    for other in [0, 1, 3, 5] {
        let pair = ("as built".to_owned(), json!({ "as": "built" }));
        assert_eq!(texts_by_catalog(other, false, pair.clone()), pair);
    }
}

/// D-690: a request of catalog 4 gets prompt 4 and a plan stamped 4.
#[tokio::test]
async fn a_catalog_4_request_is_handed_prompt_4_and_answered_with_a_plan_stamped_4() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;

    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, false)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let plain: PlanResponse = response.json().await.unwrap();
    assert_eq!(plain.plan.catalog, CATALOG_LOOK);
    assert_eq!(plain.plan.source, source());
    assert_eq!(plain.plan.items.len(), 1);
    // The same plan as a catalog-2 request's, but for its stamp.
    let mut as_catalog_2 = plain.plan.clone();
    as_catalog_2.catalog = CATALOG_VERSION;
    assert_eq!(as_catalog_2, parse_plan(FAKE_PLAN, source()).unwrap().plan);

    // With cuts: prompt 4's cuts form, and the answer's cuts come back.
    let answer = json!({
        "format": 1, "catalog": 2,
        "cuts": [{ "kind": "gap", "after": 4, "keep": 300 }],
        "items": [], "chapters": [], "extras": {}, "music": null
    });
    app.plan
        .answers
        .lock()
        .unwrap()
        .push_back(Ok(answer.to_string()));
    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, true)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let with_cuts: PlanResponse = response.json().await.unwrap();
    assert_eq!(with_cuts.plan.catalog, CATALOG_LOOK);
    assert!(matches!(with_cuts.plan.cuts.as_slice(), [Cut::Gap { .. }]));

    let handed = systems(&app);
    assert_eq!(handed, [system_prompt_v4(false), system_prompt_v4(true)]);
    assert_eq!(
        stored(&handed[0]),
        snapshot("catalog_look_snapshot__system_prompt@v4.snap")
    );
    assert_eq!(
        stored(&handed[1]),
        snapshot("catalog_look_snapshot__system_prompt@v4-cuts.snap")
    );
    // The pair of a catalog-4 request is prompt 4's, whatever step 6 built.
    for cuts in [false, true] {
        let pair = texts_by_catalog(CATALOG_LOOK, cuts, (system_prompt(), output_schema()));
        assert_eq!(pair, (system_prompt_v4(cuts), output_schema_v4(cuts)));
        assert_eq!(
            pair.1["properties"]["catalog"],
            json!({ "const": CATALOG_LOOK })
        );
    }
}

/// D-690: any number but 2 and 4 is 409 as before, and nothing is sent.
#[tokio::test]
async fn any_other_catalog_is_refused_and_nothing_is_sent() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    for other in [0, 1, 3, 5, 40] {
        let response = post(&app, Some(&token), &body_of(other, false)).await;
        assert_eq!(response.status(), StatusCode::CONFLICT, "{other}");
        let error: ApiError = response.json().await.unwrap();
        assert_eq!(error.code, ApiErrorCode::PlanCatalog, "{other}");
    }
    assert_eq!(systems(&app).len(), 0);
}

/// An answer with one item catalog 2 holds and four it never held: a kind
/// of catalog 4, an old kind with a new kind's params, an emoji with the
/// place `big`, and the detector's arm with a new kind's resolved params.
fn answer_with_new_names() -> String {
    let words = json!({ "start": 0, "end": 2 });
    json!({
        "format": 1, "catalog": 2, "cuts": [], "chapters": [], "extras": {}, "music": null,
        "items": [
            { "id": "1", "kind": "keyword_pop", "anchors": words,
              "params": { "kind": "keyword_pop", "params": { "word": 0 } }, "confidence": null },
            { "id": "2", "kind": "quote_card", "anchors": { "start": 0, "end": 5 },
              "params": { "kind": "quote_card", "params": { "quote": { "start": 0, "end": 5 } } },
              "confidence": null },
            { "id": "3", "kind": "emoji", "anchors": words,
              "params": { "kind": "end_card", "params": { "cta": "I spent hours" } },
              "confidence": null },
            { "id": "4", "kind": "emoji", "anchors": { "start": 4, "end": 5 },
              "params": { "kind": "emoji", "params": { "word": 4, "emoji": "fire", "place": "big" } },
              "confidence": null },
            { "id": "5", "kind": "keyword_pop", "anchors": words,
              "params": { "kind": "detected", "params": { "kind": "shape_frame", "shape": "circle" } },
              "confidence": null },
            { "id": "6", "kind": "emoji", "anchors": { "start": 7, "end": 8 },
              "params": { "kind": "emoji", "params": { "word": 7, "emoji": "fire", "place": "under" } },
              "confidence": null }
        ]
    })
    .to_string()
}

/// P290's note on D-690: before V6.6b an item naming a kind the server did
/// not know did not read, and was left out. The types know the new names now,
/// so the parse leaves out what the request's catalog does not hold: a
/// catalog-2 request gets the plan it would have got before.
#[tokio::test]
async fn what_catalog_2_never_held_is_left_out_of_a_catalog_2_answer() {
    let text = answer_with_new_names();
    // The parse on its own: every item reads, and catalog 2 holds two of the six.
    let read = parse_plan(&text, source()).unwrap();
    assert_eq!((read.plan.items.len(), read.items_skipped), (6, 0));
    let at_2 = parse_plan_at(&text, source(), CATALOG_VERSION).unwrap();
    assert_eq!(at_2.items_skipped, 4);
    assert_eq!(at_2.plan.catalog, CATALOG_VERSION);
    let kept: Vec<(u64, EventKind)> = at_2
        .plan
        .items
        .iter()
        .map(|item| (item.id.get(), item.kind))
        .collect();
    assert_eq!(kept, [(1, EventKind::KeywordPop), (6, EventKind::Emoji)]);
    // Nothing but the items differs from the plain parse.
    let mut same = at_2.plan.clone();
    same.items = read.plan.items.clone();
    assert_eq!(same, read.plan);

    // Through the route.
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    app.plan.answers.lock().unwrap().push_back(Ok(text.clone()));
    let response = post(&app, Some(&token), &body_of(CATALOG_VERSION, false)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answered: PlanResponse = response.json().await.unwrap();
    assert_eq!(answered.plan, at_2.plan);
    // The answer holds none of the new names: a build of before V6.6b reads it.
    let sent_back = serde_json::to_string(&answered.plan).unwrap();
    for name in ["quote_card", "end_card", "shape_frame", "big"] {
        assert!(!sent_back.contains(name), "{name} in {sent_back}");
    }

    // P300 (replaces P293's "catalog 4 has no row of its own yet"): a catalog-4 answer keeps
    // what catalog 2 holds and the kind that has a row in catalog 4 (the quote); the rest is
    // still left out: params of a kind without a row, the detector's arm.
    // P310 (D-679): catalog 4's `emoji` row offers the place `big`, so the big emoji is kept
    // too (item 4). A catalog-2 answer still leaves it out (above).
    // P316 (D-685): catalog 4 has the `end_card` row, so its params read there too (item 3,
    // an emoji's kind with them): the parse reads names, and V-4 on the page drops the
    // mismatch (`validate_look.rs`'s ParamsMismatch), as for any kind with another's params.
    // P323 (D-684): catalog 4 has the `shape_frame` row, so the detector's arm naming it
    // reads there too (item 5, a keyword pop's kind with it); the page drops it: the
    // detector's arm is not a model's to write (`validate_look.rs`' test of a shape frame's
    // params under another kind: WrongProducer).
    app.plan.answers.lock().unwrap().push_back(Ok(text));
    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, false)).await;
    let look: PlanResponse = response.json().await.unwrap();
    assert_eq!(look.plan.catalog, CATALOG_LOOK);
    let kept: Vec<(u64, EventKind)> = look
        .plan
        .items
        .iter()
        .map(|item| (item.id.get(), item.kind))
        .collect();
    assert_eq!(
        kept,
        [
            (1, EventKind::KeywordPop),
            (2, EventKind::QuoteCard),
            (3, EventKind::Emoji),
            (4, EventKind::Emoji),
            (5, EventKind::KeywordPop),
            (6, EventKind::Emoji)
        ]
    );
    assert!(serde_json::to_string(&look.plan).unwrap().contains("big"));
    for item in &at_2.plan.items {
        assert!(look.plan.items.contains(item), "{:?}", item.id);
    }
}

/// With nothing new in the answer, the parse of a catalog-2 request is the
/// parse of before, field for field; catalog 4's differs in the stamp alone.
#[test]
fn an_answer_of_old_names_parses_as_before_at_catalog_2() {
    let before = parse_plan(FAKE_PLAN, source()).unwrap();
    assert_eq!(
        parse_plan_at(FAKE_PLAN, source(), CATALOG_VERSION).unwrap(),
        before
    );
    let look = parse_plan_at(FAKE_PLAN, source(), CATALOG_LOOK).unwrap();
    assert_eq!(look.items_skipped, before.items_skipped);
    assert_eq!(look.plan.catalog, CATALOG_LOOK);
    let mut restamped = look.plan;
    restamped.catalog = CATALOG_VERSION;
    assert_eq!(restamped, before.plan);
    // A failure is the same failure.
    let bad = parse_plan_at("not json", source(), CATALOG_LOOK).unwrap_err();
    assert_eq!(bad.kind, parse_plan("not json", source()).unwrap_err().kind);
}

/// P321e (D-710): a text moment in a model's answer. A catalog-2 request is
/// answered without it, as a build of before V6.6b reads the answer; a
/// catalog-4 request keeps it (the parse reads names; its words and keys are
/// the page's to validate, `validate_look` and `validate_moment`).
#[tokio::test]
async fn a_text_moment_is_left_out_of_a_catalog_2_answer_and_read_at_catalog_4() {
    let text = json!({
        "format": 1, "catalog": 2, "cuts": [], "chapters": [], "extras": {}, "music": null,
        "items": [
            { "id": "1", "kind": "keyword_pop", "anchors": { "start": 0, "end": 2 },
              "params": { "kind": "keyword_pop", "params": { "word": 0 } }, "confidence": null },
            { "id": "2", "kind": "kinetic_moment", "anchors": { "start": 0, "end": 5 },
              "params": { "kind": "kinetic_moment", "params": { "key": 1, "also": null } },
              "confidence": null }
        ]
    })
    .to_string();
    let kinds = |plan: &offcut_types::EditPlan| -> Vec<EventKind> {
        plan.items.iter().map(|item| item.kind).collect()
    };
    let at_2 = parse_plan_at(&text, source(), CATALOG_VERSION).unwrap();
    assert_eq!(at_2.items_skipped, 1);
    assert_eq!(kinds(&at_2.plan), [EventKind::KeywordPop]);

    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    app.plan.answers.lock().unwrap().push_back(Ok(text.clone()));
    let response = post(&app, Some(&token), &body_of(CATALOG_VERSION, false)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answered: PlanResponse = response.json().await.unwrap();
    assert_eq!(answered.plan, at_2.plan);
    let sent_back = serde_json::to_string(&answered.plan).unwrap();
    assert!(!sent_back.contains("kinetic_moment"), "{sent_back}");

    app.plan.answers.lock().unwrap().push_back(Ok(text));
    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, false)).await;
    let look: PlanResponse = response.json().await.unwrap();
    assert_eq!(look.plan.catalog, CATALOG_LOOK);
    assert_eq!(
        kinds(&look.plan),
        [EventKind::KeywordPop, EventKind::KineticMoment]
    );
}

/// P323 (D-684): a shape frame in a model's answer. A catalog-2 request is
/// answered without it, as a build of before V6.6b reads the answer; a
/// catalog-4 request keeps it (the parse reads names; its span and its
/// limit are the page's to validate, `validate_look`).
#[tokio::test]
async fn a_shape_frame_is_left_out_of_a_catalog_2_answer_and_read_at_catalog_4() {
    let text = json!({
        "format": 1, "catalog": 2, "cuts": [], "chapters": [], "extras": {}, "music": null,
        "items": [
            { "id": "1", "kind": "keyword_pop", "anchors": { "start": 0, "end": 2 },
              "params": { "kind": "keyword_pop", "params": { "word": 0 } }, "confidence": null },
            { "id": "2", "kind": "shape_frame", "anchors": { "start": 0, "end": 5 },
              "params": { "kind": "shape_frame", "params": { "shape": "rounded" } },
              "confidence": null }
        ]
    })
    .to_string();
    let kinds = |plan: &offcut_types::EditPlan| -> Vec<EventKind> {
        plan.items.iter().map(|item| item.kind).collect()
    };
    let at_2 = parse_plan_at(&text, source(), CATALOG_VERSION).unwrap();
    assert_eq!(at_2.items_skipped, 1);
    assert_eq!(kinds(&at_2.plan), [EventKind::KeywordPop]);

    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    app.plan.answers.lock().unwrap().push_back(Ok(text.clone()));
    let response = post(&app, Some(&token), &body_of(CATALOG_VERSION, false)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answered: PlanResponse = response.json().await.unwrap();
    assert_eq!(answered.plan, at_2.plan);
    let sent_back = serde_json::to_string(&answered.plan).unwrap();
    assert!(!sent_back.contains("shape_frame"), "{sent_back}");

    app.plan.answers.lock().unwrap().push_back(Ok(text));
    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, false)).await;
    let look: PlanResponse = response.json().await.unwrap();
    assert_eq!(look.plan.catalog, CATALOG_LOOK);
    assert_eq!(
        kinds(&look.plan),
        [EventKind::KeywordPop, EventKind::ShapeFrame]
    );
    assert!(
        serde_json::to_string(&look.plan)
            .unwrap()
            .contains("rounded")
    );
}

/// P324 (D-684): a transition in a model's answer. A catalog-2 request is
/// answered without it, as a build of before V6.6b reads the answer; a
/// catalog-4 request keeps it (the parse reads names; its word, its limit
/// and its distance from a card are the page's to validate).
#[tokio::test]
async fn a_transition_is_left_out_of_a_catalog_2_answer_and_read_at_catalog_4() {
    let text = json!({
        "format": 1, "catalog": 2, "cuts": [], "chapters": [], "extras": {}, "music": null,
        "items": [
            { "id": "1", "kind": "keyword_pop", "anchors": { "start": 0, "end": 2 },
              "params": { "kind": "keyword_pop", "params": { "word": 0 } }, "confidence": null },
            { "id": "2", "kind": "transition", "anchors": { "start": 4, "end": 5 },
              "params": { "kind": "transition", "params": { "at": 4, "kind": "diagonal_wipe" } },
              "confidence": null }
        ]
    })
    .to_string();
    let kinds = |plan: &offcut_types::EditPlan| -> Vec<EventKind> {
        plan.items.iter().map(|item| item.kind).collect()
    };
    let at_2 = parse_plan_at(&text, source(), CATALOG_VERSION).unwrap();
    assert_eq!(at_2.items_skipped, 1);
    assert_eq!(kinds(&at_2.plan), [EventKind::KeywordPop]);

    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    app.plan.answers.lock().unwrap().push_back(Ok(text.clone()));
    let response = post(&app, Some(&token), &body_of(CATALOG_VERSION, false)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answered: PlanResponse = response.json().await.unwrap();
    assert_eq!(answered.plan, at_2.plan);
    let sent_back = serde_json::to_string(&answered.plan).unwrap();
    for name in ["transition", "diagonal_wipe"] {
        assert!(!sent_back.contains(name), "{name} in {sent_back}");
    }

    app.plan.answers.lock().unwrap().push_back(Ok(text));
    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, false)).await;
    let look: PlanResponse = response.json().await.unwrap();
    assert_eq!(look.plan.catalog, CATALOG_LOOK);
    assert_eq!(
        kinds(&look.plan),
        [EventKind::KeywordPop, EventKind::Transition]
    );
    assert!(
        serde_json::to_string(&look.plan)
            .unwrap()
            .contains("diagonal_wipe")
    );
}

/// V6.6b (Entry 301): a request of catalog 4 has more time and makes a call
/// that timed out once more; catalog 2 is as before (one call, no retry for a
/// provider failure, `PLAN_DEADLINE`). A request has at most one retry of
/// either kind, so it costs at most two calls.
mod look_retry {
    use std::time::Duration;

    use offcut_api::plan::deepseek::PLAN_UPSTREAM_TIMEOUT;
    use offcut_api::plan::provider::{PlanProviderError, Usage};
    use offcut_api::plan::route::{
        LOOK_PLAN_DEADLINE, LOOK_TIMEOUT_RETRY_LEFT, PLAN_DEADLINE, deadline_of,
    };
    use offcut_api_types::{ApiError, ApiErrorCode, PlanResponse};
    use offcut_plan::{CATALOG_LOOK, CATALOG_VERSION};
    use reqwest::StatusCode;
    use serde_json::{Value, json};

    use crate::common::TestApp;
    use crate::common::plan::{person, plans_counted, post, request, this_month};

    fn body_of(catalog: u32) -> Value {
        let mut body = serde_json::to_value(request()).unwrap();
        body["catalog"] = json!(catalog);
        body
    }

    fn queue(app: &TestApp, answers: Vec<Result<String, PlanProviderError>>) {
        app.plan.answers.lock().unwrap().extend(answers);
    }

    fn sent(app: &TestApp) -> usize {
        app.plan.received.lock().unwrap().len()
    }

    async fn refused(response: reqwest::Response, status: StatusCode, code: ApiErrorCode) {
        assert_eq!(response.status(), status);
        let body: ApiError = response.json().await.unwrap();
        assert_eq!(body.code, code);
    }

    #[test]
    fn catalog_4_has_its_own_deadline_with_room_for_one_more_call() {
        assert_eq!(deadline_of(CATALOG_VERSION), PLAN_DEADLINE);
        assert_eq!(
            PLAN_DEADLINE,
            Duration::from_secs(18),
            "catalog 2's is D-498's"
        );
        assert_eq!(PLAN_UPSTREAM_TIMEOUT, Duration::from_secs(15));
        assert_eq!(deadline_of(CATALOG_LOOK), LOOK_PLAN_DEADLINE);
        // A first call cut at the adapter's limit leaves the retry its room, and
        // the retry a whole call of its own.
        assert!(PLAN_UPSTREAM_TIMEOUT + LOOK_TIMEOUT_RETRY_LEFT <= LOOK_PLAN_DEADLINE);
        assert!(LOOK_PLAN_DEADLINE - PLAN_UPSTREAM_TIMEOUT >= PLAN_UPSTREAM_TIMEOUT);
        // The page waits 45 s for the whole plan: the server answers inside it.
        assert!(LOOK_PLAN_DEADLINE + Duration::from_secs(4) <= Duration::from_secs(45));
    }

    #[tokio::test]
    async fn a_catalog_4_call_that_timed_out_is_made_once_more_and_its_plan_answered() {
        let app = TestApp::spawn().await;
        let (user, token) = person(&app).await;
        queue(&app, vec![Err(PlanProviderError::Timeout)]);

        let response = post(&app, Some(&token), &body_of(CATALOG_LOOK)).await;
        assert_eq!(response.status(), StatusCode::OK);
        let body: PlanResponse = response.json().await.unwrap();
        assert_eq!(body.plan.catalog, CATALOG_LOOK);
        assert_eq!(body.plan.items.len(), 1);
        assert_eq!(sent(&app), 2, "the timeout's one retry");
        // Both calls carried the same texts: the retry is the same question.
        let received = app.plan.received.lock().unwrap().clone();
        assert_eq!(received[0], received[1]);
        assert_eq!(plans_counted(&app, user, this_month()).await, 1);
    }

    #[tokio::test]
    async fn a_catalog_4_request_that_times_out_twice_is_504_and_not_counted() {
        let app = TestApp::spawn().await;
        let (user, token) = person(&app).await;
        queue(
            &app,
            vec![
                Err(PlanProviderError::Timeout),
                Err(PlanProviderError::Timeout),
            ],
        );

        refused(
            post(&app, Some(&token), &body_of(CATALOG_LOOK)).await,
            StatusCode::GATEWAY_TIMEOUT,
            ApiErrorCode::PlanUnavailable,
        )
        .await;
        assert_eq!(sent(&app), 2, "one retry, never a third call");
        assert_eq!(plans_counted(&app, user, this_month()).await, 0);
    }

    #[tokio::test]
    async fn a_catalog_4_provider_failure_other_than_a_timeout_is_not_retried() {
        let app = TestApp::spawn().await;
        let (_, token) = person(&app).await;
        let blocked = Usage {
            input_tokens: 10,
            cached_input_tokens: 0,
            output_tokens: 0,
        };
        queue(
            &app,
            vec![
                Err(PlanProviderError::Unavailable),
                Err(PlanProviderError::Blocked(blocked)),
            ],
        );
        for _ in 0..2 {
            refused(
                post(&app, Some(&token), &body_of(CATALOG_LOOK)).await,
                StatusCode::BAD_GATEWAY,
                ApiErrorCode::PlanUnavailable,
            )
            .await;
        }
        // D-459: a refusal (429 included) and a withheld answer are never asked again.
        assert_eq!(sent(&app), 2);
    }

    #[tokio::test]
    async fn after_a_timeout_s_retry_a_bad_answer_is_not_asked_again() {
        let app = TestApp::spawn().await;
        let (_, token) = person(&app).await;
        queue(
            &app,
            vec![Err(PlanProviderError::Timeout), Ok("not json".to_owned())],
        );

        refused(
            post(&app, Some(&token), &body_of(CATALOG_LOOK)).await,
            StatusCode::BAD_GATEWAY,
            ApiErrorCode::PlanInvalid,
        )
        .await;
        assert_eq!(sent(&app), 2, "at most one retry of either kind");
    }

    #[tokio::test]
    async fn a_catalog_4_bad_answer_keeps_its_one_retry() {
        let app = TestApp::spawn().await;
        let (_, token) = person(&app).await;
        queue(&app, vec![Ok("not json".to_owned())]);

        let response = post(&app, Some(&token), &body_of(CATALOG_LOOK)).await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(sent(&app), 2, "the parse failure's retry, as for catalog 2");
    }

    #[tokio::test]
    async fn a_catalog_2_timeout_is_still_answered_at_once_with_no_retry() {
        let app = TestApp::spawn().await;
        let (user, token) = person(&app).await;
        queue(&app, vec![Err(PlanProviderError::Timeout)]);

        refused(
            post(&app, Some(&token), &body_of(CATALOG_VERSION)).await,
            StatusCode::GATEWAY_TIMEOUT,
            ApiErrorCode::PlanUnavailable,
        )
        .await;
        assert_eq!(sent(&app), 1, "catalog 2: one call, as before");
        assert_eq!(plans_counted(&app, user, this_month()).await, 0);
    }
}
