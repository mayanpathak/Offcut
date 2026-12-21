//! `POST /plan` with `broll` (v6.8implementation §6.6, D-868 to D-871, P404)
//! on a fake provider and a real Postgres.
//!
//! - A request without `broll` hands the provider today's bytes and is
//!   answered with today's bytes: the user text and the answers are those
//!   `plan_music_route.rs` captured before V6.7's music, and the system texts
//!   are the snapshot files of prompts 2, 4, 4 with cuts and 4m.
//! - A `broll` request gets prompt 4b at the very end of its prompt; the
//!   answer's right rows come back in `PlanResponse.broll`.
//! - Every kind of bad row is dropped; a `broll` that is nonsense never costs
//!   the plan and never a second call.
//! - 51 clips, a label of 41 characters or a bad alias is 400, before any call.
//! - A marker word in a label is in no line of the log.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

mod common;

use std::io::Write;
use std::path::PathBuf;
use std::sync::{Arc, LazyLock, Mutex};

use common::TestApp;
use common::plan::{person, post, request};
use offcut_api_types::{ApiError, ApiErrorCode, BrollPick, PlanResponse};
use offcut_plan::prompt_broll::{ClipLine, system_prompt_v4b};
use offcut_plan::prompt_music::system_prompt_v4m;
use offcut_plan::{CATALOG_LOOK, MUSIC_LIBRARY};
use offcut_types::WordIdx;
use reqwest::StatusCode;
use serde_json::{Value, json};
use tracing_subscriber::fmt::MakeWriter;

/// The user message of `request()`, as the provider was handed it before V6.7.
const USER_BEFORE: &str = "DURATION 4000\n0\tI\t100\t200\t0.5\t-0.5\n1\tspent\t250\t600\t0.5\t-0.5\n2\t3000\t650\t1100\t0.5\t-0.5\n3\thours\t1150\t1500\t0.5\t-0.5\n4\tediting.\t1550\t2100\t0.5\t-0.5\n\nPAUSE 500\n5\tIt\t2600\t2700\t0.5\t-0.5\n6\twas\t2750\t2900\t0.5\t-0.5\n7\tbrutal.\t2950\t3500\t0.5\t-0.5\n\n";

/// A word of no language, put in a label to look for it in the log.
const MARKER: &str = "brollmarkerlabel";

/// The answer to `request()` at `catalog`, captured before V6.7.
fn body_before(catalog: u32, remaining: u32) -> String {
    format!(
        r#"{{"plan":{{"format":1,"catalog":{catalog},"source":{{"kind":"model","provider":"fake","model":"fake-model"}},"cuts":[],"items":[{{"id":"1","kind":"keyword_pop","anchors":{{"start":0,"end":1}},"params":{{"kind":"keyword_pop","params":{{"word":0}}}},"confidence":null}}],"chapters":[],"extras":{{"hook":"A short hook","post_caption":null,"hashtags":[]}},"music":null}},"plans_remaining":{remaining}}}"#
    )
}

/// The body of a snapshot file of `offcut-plan`, as `plan_music_route.rs` reads one.
fn snapshot(file: &str) -> String {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../crates/offcut-plan/tests/snapshots")
        .join(file);
    let text = std::fs::read_to_string(&path).unwrap_or_else(|e| panic!("{file}: {e}"));
    let after_first = text.strip_prefix("---\n").expect("insta's header");
    let (_, body) = after_first.split_once("\n---\n").expect("the header's end");
    body.to_owned()
}

fn stored(text: &str) -> String {
    format!("{}\n", text.trim_end())
}

/// `request()` at catalog 4, 30 s long (room for two moments), with `broll`.
fn body_with(broll: Value) -> Value {
    let mut body = serde_json::to_value(request()).unwrap();
    body["catalog"] = json!(CATALOG_LOOK);
    body["duration"] = json!(30_000);
    body["broll"] = broll;
    body
}

fn ask(stock: bool) -> Value {
    json!({
        "clips": [
            { "alias": "a1", "kind": "video", "label": "my office" },
            { "alias": "a2", "kind": "picture", "label": "कॉफ़ी" }
        ],
        "stock": stock
    })
}

fn received(app: &TestApp) -> Vec<(String, String)> {
    app.plan.received.lock().unwrap().clone()
}

/// The fake's plan, with `broll` as given (left out when `None`).
fn answer_with(broll: Option<Value>) -> String {
    let mut plan = json!({
        "format": 1, "catalog": 4, "cuts": [],
        "items": [{ "id": "1", "kind": "keyword_pop", "anchors": { "start": 0, "end": 1 },
                    "params": { "kind": "keyword_pop", "params": { "word": 0 } }, "confidence": null }],
        "chapters": [], "extras": { "hook": "A short hook" }, "music": null
    });
    if let Some(broll) = broll {
        plan["broll"] = broll;
    }
    plan.to_string()
}

fn answers(app: &TestApp, text: String) {
    app.plan.answers.lock().unwrap().push_back(Ok(text));
}

/// The plan of `body_before` at catalog 4, as a value.
fn plan_before() -> Value {
    let before: Value = serde_json::from_str(&body_before(CATALOG_LOOK, 39)).unwrap();
    before["plan"].clone()
}

/// D-868: without `broll`, the provider is handed today's bytes and the answer is today's.
#[tokio::test]
async fn a_request_without_broll_is_handed_and_answered_byte_for_byte_as_today() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let mut bodies = Vec::new();
    for (catalog, cuts) in [(2, false), (CATALOG_LOOK, false), (CATALOG_LOOK, true)] {
        let mut body = serde_json::to_value(request()).unwrap();
        body["catalog"] = json!(catalog);
        body["cuts"] = json!(cuts);
        bodies.push(body);
    }
    let mut music = bodies[2].clone();
    music["music"] = json!({ "library": MUSIC_LIBRARY, "loudness_range_lu": 6.5 });
    for (i, body) in bodies.iter().enumerate() {
        let response = post(&app, Some(&token), body).await;
        assert_eq!(response.status(), StatusCode::OK);
        let text = response.text().await.unwrap();
        let remaining = 39 - u32::try_from(i).unwrap();
        let catalog = u32::try_from(body["catalog"].as_u64().unwrap()).unwrap();
        assert_eq!(text, body_before(catalog, remaining));
        assert!(!text.contains("broll"), "{text}");
    }
    let response = post(&app, Some(&token), &music).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert!(!response.text().await.unwrap().contains("broll"));

    let handed = received(&app);
    assert_eq!(handed.len(), 4, "one call each");
    let files = [
        "catalog_snapshot__system_prompt@v2.snap",
        "catalog_look_snapshot__system_prompt@v4.snap",
        "catalog_look_snapshot__system_prompt@v4-cuts.snap",
        "catalog_music_snapshot__system_prompt@v4m-cuts.snap",
    ];
    for ((system, _), file) in handed.iter().zip(files) {
        assert_eq!(&stored(system), &snapshot(file), "{file}");
        assert_eq!(system, &stored(system));
        assert!(!system.contains("B-ROLL"));
    }
    for (_, user) in &handed[..3] {
        assert_eq!(user, USER_BEFORE);
    }
    assert!(handed[3].1.starts_with(USER_BEFORE));
}

/// D-869, D-870: a `broll` request is handed prompt 4b at the very end; its right rows come back.
#[tokio::test]
async fn a_broll_request_gets_prompt_4b_and_its_rows() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let rows = json!([
        { "words": [1, 5], "clip": "a1" },
        { "words": [5, 8], "search": "night city" }
    ]);
    answers(&app, answer_with(Some(rows)));
    let mut body = body_with(ask(true));
    body["cuts"] = json!(true);
    body["music"] = json!({ "library": MUSIC_LIBRARY });
    let response = post(&app, Some(&token), &body).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answer: PlanResponse = response.json().await.unwrap();
    assert_eq!(
        answer.broll.unwrap(),
        vec![
            BrollPick {
                words: [WordIdx::new(1), WordIdx::new(5)],
                clip: Some("a1".to_owned()),
                search: None
            },
            BrollPick {
                words: [WordIdx::new(5), WordIdx::new(8)],
                clip: None,
                search: Some("night city".to_owned())
            },
        ]
    );
    assert_eq!(serde_json::to_value(&answer.plan).unwrap(), plan_before());

    let handed = received(&app);
    assert_eq!(handed.len(), 1);
    let clips = [
        ClipLine {
            alias: "a1",
            picture: false,
            label: "my office",
        },
        ClipLine {
            alias: "a2",
            picture: true,
            label: "कॉफ़ी",
        },
    ];
    assert_eq!(
        handed[0].0,
        system_prompt_v4b(system_prompt_v4m(true), &clips, true, 2)
    );
    assert!(handed[0].0.starts_with(&system_prompt_v4m(true)));
    assert!(handed[0].1.starts_with("DURATION 30000\n"));
    assert!(
        !handed[0].1.contains("my office"),
        "a label only in the system text"
    );

    // Without stock and without clips' list, the same way: only the parts asked for.
    answers(&app, answer_with(Some(json!([]))));
    let only_stock = json!({ "clips": [], "stock": true });
    let response = post(&app, Some(&token), &body_with(only_stock)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answer: PlanResponse = response.json().await.unwrap();
    assert_eq!(answer.broll, Some(Vec::new()));
    let system = &received(&app)[1].0;
    assert!(system.contains("give a search of 1 to 4 plain English words"));
    assert!(!system.contains("The person's clips"));
}

/// D-870, D-871: every kind of bad row is dropped, the right ones kept, the plan whole, one call.
#[tokio::test]
async fn every_kind_of_bad_row_is_dropped_with_one_call() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let rows = json!([
        { "words": [1, 4], "clip": "a9" },
        { "words": [4, 1], "clip": "a1" },
        { "words": [2, 9], "clip": "a1" },
        { "words": [2], "clip": "a1" },
        { "words": [2, 4], "clip": "a1", "search": "office" },
        { "words": [2, 4] },
        { "words": [2, 4], "search": "one two three four five" },
        { "words": [2, 4], "search": "<script>" },
        { "words": [2, 4], "search": "x".repeat(41) },
        "a1",
        { "words": [0, 3], "clip": "a2" },
        { "words": [3, 7], "search": "coffee cup" }
    ]);
    answers(&app, answer_with(Some(rows.clone())));
    let response = post(&app, Some(&token), &body_with(ask(true))).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answer: PlanResponse = response.json().await.unwrap();
    assert_eq!(
        answer.broll.unwrap(),
        vec![
            BrollPick {
                words: [WordIdx::new(0), WordIdx::new(3)],
                clip: Some("a2".to_owned()),
                search: None
            },
            BrollPick {
                words: [WordIdx::new(3), WordIdx::new(7)],
                clip: None,
                search: Some("coffee cup".to_owned())
            },
        ]
    );
    assert_eq!(serde_json::to_value(&answer.plan).unwrap(), plan_before());
    // A search when stock was not offered is wrong too.
    answers(&app, answer_with(Some(rows)));
    let response = post(&app, Some(&token), &body_with(ask(false))).await;
    let answer: PlanResponse = response.json().await.unwrap();
    assert_eq!(answer.broll.unwrap().len(), 1);
    assert_eq!(received(&app).len(), 2, "one call each");
}

/// D-870: a `broll` that is nonsense, or none, never costs the plan and never a second call.
#[tokio::test]
async fn a_broll_that_is_nonsense_never_costs_the_plan() {
    let answers_given = [
        Some(json!("a city at night")),
        Some(json!({ "words": [1, 4], "clip": "a1" })),
        Some(json!(42)),
        Some(Value::Null),
        Some(json!([null, [], {}])),
        None,
    ];
    for given in answers_given {
        let app = TestApp::spawn().await;
        let (_, token) = person(&app).await;
        answers(&app, answer_with(given.clone()));
        let response = post(&app, Some(&token), &body_with(ask(true))).await;
        assert_eq!(response.status(), StatusCode::OK, "{given:?}");
        let answer: PlanResponse = response.json().await.unwrap();
        assert_eq!(answer.broll, Some(Vec::new()), "{given:?}");
        assert_eq!(serde_json::to_value(&answer.plan).unwrap(), plan_before());
        assert_eq!(received(&app).len(), 1, "exactly one call: {given:?}");
    }
}

/// D-868: 51 clips, a label of 41 characters, a bad or doubled alias: 400 before any call.
#[tokio::test]
async fn the_ask_s_limits_are_400_before_any_call() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let clip =
        |alias: String, label: String| json!({ "alias": alias, "kind": "video", "label": label });
    let fifty_one: Vec<Value> = (1..=51)
        .map(|i| clip(format!("a{i}"), "x".to_owned()))
        .collect();
    let bad = [
        json!({ "clips": fifty_one, "stock": false }),
        json!({ "clips": [clip("a1".to_owned(), "न".repeat(41))], "stock": false }),
        json!({ "clips": [clip("clip-1".to_owned(), "office".to_owned())], "stock": false }),
        json!({ "clips": [clip("a1".to_owned(), "x".to_owned()), clip("a1".to_owned(), "y".to_owned())], "stock": false }),
        json!({ "clips": [clip("a1".to_owned(), "two\nlines".to_owned())], "stock": false }),
        json!({ "clips": [{ "alias": "a1", "kind": "video", "label": "x", "id": "0123456789abcdef" }], "stock": false }),
    ];
    for broll in bad {
        let response = post(&app, Some(&token), &body_with(broll.clone())).await;
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{broll}");
        let error: ApiError = response.json().await.unwrap();
        assert_eq!(error.code, ApiErrorCode::BadRequest);
    }
    assert!(received(&app).is_empty(), "a refused request costs nothing");
    // Fifty clips and labels of 40 characters are allowed.
    let fifty: Vec<Value> = (1..=50)
        .map(|i| clip(format!("a{i}"), "न".repeat(40)))
        .collect();
    let response = post(
        &app,
        Some(&token),
        &body_with(json!({ "clips": fifty, "stock": true })),
    )
    .await;
    assert_eq!(response.status(), StatusCode::OK);
}

#[derive(Clone, Default)]
struct Captured(Arc<Mutex<Vec<u8>>>);

impl Write for Captured {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> MakeWriter<'a> for Captured {
    type Writer = Captured;

    fn make_writer(&'a self) -> Captured {
        self.clone()
    }
}

static LOG: LazyLock<Captured> = LazyLock::new(|| {
    let log = Captured::default();
    tracing_subscriber::fmt()
        .json()
        .with_max_level(tracing::Level::TRACE)
        .with_writer(log.clone())
        .init();
    log
});

/// Plan §15.4: a label is in no line of the log, on an answer, a refusal or a bad answer.
#[tokio::test]
async fn a_label_is_in_no_line_of_the_log() {
    let log = LazyLock::force(&LOG).clone();
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let marked =
        json!({ "clips": [{ "alias": "a1", "kind": "video", "label": MARKER }], "stock": true });
    answers(
        &app,
        answer_with(Some(
            json!([{ "words": [1, 4], "clip": "a1" }, { "words": [4, 7], "search": MARKER }]),
        )),
    );
    assert_eq!(
        post(&app, Some(&token), &body_with(marked.clone()))
            .await
            .status(),
        StatusCode::OK
    );
    answers(&app, "not json".to_owned());
    answers(&app, "still not json".to_owned());
    assert_eq!(
        post(&app, Some(&token), &body_with(marked)).await.status(),
        StatusCode::BAD_GATEWAY
    );
    let long = json!({ "clips": [{ "alias": "a1", "kind": "video", "label": format!("{MARKER}{}", "x".repeat(40)) }], "stock": false });
    assert_eq!(
        post(&app, Some(&token), &body_with(long)).await.status(),
        StatusCode::BAD_REQUEST
    );
    let text = String::from_utf8(log.0.lock().unwrap().clone()).unwrap();
    assert!(text.contains("plan"), "the route's lines are captured");
    assert!(
        !text.to_lowercase().contains(MARKER),
        "a label is in the log"
    );
}
