//! `POST /plan` with `music` (v6.7implementation D-750, §15.4, P348) on a fake
//! provider and a real Postgres.
//!
//! - A request without `music` is answered byte for byte as before P348: the
//!   bodies below were captured from this route at d18d28f (the commit before
//!   P348), for catalogs 2 and 4, with and without cuts; the provider is
//!   handed the same user text, and the system texts of prompts 2, 3 and 4
//!   are their snapshot files' bytes.
//! - A music request gets prompt 4m and the signals block; the answer's
//!   `music` is read leniently and comes back in `PlanResponse.music`.
//! - `music` at another catalog, or with another library, is the 409.
//! - A good plan with a garbage `music` is 200, the same plan, no music and
//!   exactly one provider call.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

mod common;

use std::path::PathBuf;

use common::TestApp;
use common::plan::{person, post, request};
use offcut_api_types::{ApiError, ApiErrorCode, PlanResponse};
use offcut_plan::prompt_music::system_prompt_v4m;
use offcut_plan::{CATALOG_LOOK, MUSIC_LIBRARY};
use offcut_types::{MusicEnergy, MusicTrackId};
use reqwest::StatusCode;
use serde_json::{Value, json};

/// The user message of `request()`, as the provider was handed it before P348.
const USER_BEFORE: &str = "DURATION 4000\n0\tI\t100\t200\t0.5\t-0.5\n1\tspent\t250\t600\t0.5\t-0.5\n2\t3000\t650\t1100\t0.5\t-0.5\n3\thours\t1150\t1500\t0.5\t-0.5\n4\tediting.\t1550\t2100\t0.5\t-0.5\n\nPAUSE 500\n5\tIt\t2600\t2700\t0.5\t-0.5\n6\twas\t2750\t2900\t0.5\t-0.5\n7\tbrutal.\t2950\t3500\t0.5\t-0.5\n\n";

/// The answer to `request()` at `catalog`, captured before P348; `remaining`
/// is the person's plans left after it.
fn body_before(catalog: u32, remaining: u32) -> String {
    format!(
        r#"{{"plan":{{"format":1,"catalog":{catalog},"source":{{"kind":"model","provider":"fake","model":"fake-model"}},"cuts":[],"items":[{{"id":"1","kind":"keyword_pop","anchors":{{"start":0,"end":1}},"params":{{"kind":"keyword_pop","params":{{"word":0}}}},"confidence":null}}],"chapters":[],"extras":{{"hook":"A short hook","post_caption":null,"hashtags":[]}},"music":null}},"plans_remaining":{remaining}}}"#
    )
}

/// The body of a snapshot file of `offcut-plan`, as `plan_look_route.rs` reads one.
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

fn body_of(catalog: u32, cuts: bool, music: Option<Value>) -> Value {
    let mut body = serde_json::to_value(request()).unwrap();
    body["catalog"] = json!(catalog);
    body["cuts"] = json!(cuts);
    if let Some(music) = music {
        body["music"] = music;
    }
    body
}

fn received(app: &TestApp) -> Vec<(String, String)> {
    app.plan.received.lock().unwrap().clone()
}

fn answer_with(music: Value) -> String {
    json!({
        "format": 1, "catalog": 4, "cuts": [],
        "items": [{ "id": "1", "kind": "keyword_pop", "anchors": { "start": 0, "end": 1 },
                    "params": { "kind": "keyword_pop", "params": { "word": 0 } }, "confidence": null }],
        "chapters": [], "extras": { "hook": "A short hook" }, "music": music
    })
    .to_string()
}

/// §15.4, D-750: without `music`, the bytes of before, at catalogs 2 and 4, with and without cuts.
#[tokio::test]
async fn a_request_without_music_is_answered_byte_for_byte_as_before() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let cases = [(2, false, 39), (2, true, 38), (4, false, 37), (4, true, 36)];
    for (catalog, cuts, remaining) in cases {
        let response = post(&app, Some(&token), &body_of(catalog, cuts, None)).await;
        assert_eq!(response.status(), StatusCode::OK);
        let text = response.text().await.unwrap();
        assert_eq!(
            text,
            body_before(catalog, remaining),
            "catalog {catalog}, cuts {cuts}"
        );
        assert!(!text.contains("\"music\":{"), "no music answer: {text}");
    }
    let handed = received(&app);
    assert_eq!(handed.len(), 4, "one call each");
    for (_, user) in &handed {
        assert_eq!(user, USER_BEFORE);
    }
    // The system texts are the snapshot files' bytes: prompts 2, 3, 4 and 4 with cuts.
    let files = [
        "catalog_snapshot__system_prompt@v2.snap",
        "catalog_snapshot__system_prompt@v3.snap",
        "catalog_look_snapshot__system_prompt@v4.snap",
        "catalog_look_snapshot__system_prompt@v4-cuts.snap",
    ];
    for ((system, _), file) in handed.iter().zip(files) {
        assert_eq!(&stored(system), &snapshot(file), "{file}");
        assert_eq!(system, &stored(system));
    }
}

/// D-749, D-750: a music request is handed prompt 4m and the signals block, and its answer comes back.
#[tokio::test]
async fn a_music_request_gets_prompt_4m_and_its_answer() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let music = json!({ "energy": "steady", "tracks": ["steady-podcast", "not-a-track", "steady-podcast", "calm-lofi"] });
    app.plan
        .answers
        .lock()
        .unwrap()
        .push_back(Ok(answer_with(music)));
    let ask = json!({ "library": MUSIC_LIBRARY, "loudness_range_lu": 6.5 });
    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, true, Some(ask))).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answer: PlanResponse = response.json().await.unwrap();
    let music = answer.music.expect("a music answer");
    assert_eq!(music.energy, MusicEnergy::Steady);
    let ids: Vec<&str> = music.tracks.iter().map(MusicTrackId::as_str).collect();
    assert_eq!(ids, ["steady-podcast", "calm-lofi"]);
    assert_eq!(answer.plan.items.len(), 1);
    assert_eq!(answer.plan.music, None);
    assert_eq!(answer.plan.catalog, CATALOG_LOOK);

    let handed = received(&app);
    assert_eq!(handed.len(), 1);
    let (system, user) = &handed[0];
    assert_eq!(system, &system_prompt_v4m(true));
    assert_eq!(
        &stored(system),
        &snapshot("catalog_music_snapshot__system_prompt@v4m-cuts.snap")
    );
    let block = user
        .strip_prefix(USER_BEFORE)
        .expect("the user message of before, then the block");
    assert!(block.starts_with("Speech signals: "), "{block}");
    assert!(
        block.contains("; loudness range 6.5 LU (steady); "),
        "{block}"
    );
    assert!(block.ends_with(".\n"), "{block}");

    // Without a loudness range: "not measured", and no cuts: prompt 4m's plain form.
    let ask = json!({ "library": MUSIC_LIBRARY });
    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, false, Some(ask))).await;
    assert_eq!(response.status(), StatusCode::OK);
    let handed = received(&app);
    assert_eq!(handed[1].0, system_prompt_v4m(false));
    assert!(handed[1].1.contains("; loudness range: not measured; "));
}

/// D-750: `music` at catalog 2, or with another library, is the 409 of an unknown catalog, before any call.
#[tokio::test]
async fn music_at_another_catalog_or_library_is_refused() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    for (catalog, library) in [
        (2, MUSIC_LIBRARY),
        (CATALOG_LOOK, MUSIC_LIBRARY + 1),
        (CATALOG_LOOK, 0),
    ] {
        let body = body_of(catalog, false, Some(json!({ "library": library })));
        let response = post(&app, Some(&token), &body).await;
        assert_eq!(
            response.status(),
            StatusCode::CONFLICT,
            "catalog {catalog}, library {library}"
        );
        let error: ApiError = response.json().await.unwrap();
        assert_eq!(error.code, ApiErrorCode::PlanCatalog);
    }
    assert!(received(&app).is_empty(), "a refused request costs nothing");
}

/// D-750: a garbage `music` costs nothing: 200, the same plan, no music, one call.
#[tokio::test]
async fn a_good_plan_with_a_garbage_music_is_kept_with_one_call() {
    let ask = json!({ "library": MUSIC_LIBRARY, "loudness_range_lu": 4.0 });
    for garbage in [
        json!("upbeat please"),
        json!({ "energy": "loud", "tracks": ["calm-lofi"] }),
        json!({ "energy": "calm", "tracks": ["gone", 7] }),
        json!([1, 2, 3]),
        Value::Null,
    ] {
        let app = TestApp::spawn().await;
        let (_, token) = person(&app).await;
        app.plan
            .answers
            .lock()
            .unwrap()
            .push_back(Ok(answer_with(garbage.clone())));
        let response = post(
            &app,
            Some(&token),
            &body_of(CATALOG_LOOK, false, Some(ask.clone())),
        )
        .await;
        assert_eq!(response.status(), StatusCode::OK, "{garbage}");
        let text = response.text().await.unwrap();
        let answer: PlanResponse = serde_json::from_str(&text).unwrap();
        assert_eq!(answer.music, None, "{garbage}");
        assert!(!text.contains("\"music\":{"), "{text}");
        assert_eq!(answer.plan.items.len(), 1);
        // The same plan as the plain request's, the bytes of before.
        let plan_before: Value = serde_json::from_str(&body_before(CATALOG_LOOK, 39)).unwrap();
        assert_eq!(
            serde_json::to_value(&answer.plan).unwrap(),
            plan_before["plan"]
        );
        assert_eq!(
            received(&app).len(),
            1,
            "exactly one provider call: {garbage}"
        );
    }
}

/// D-750: an answer with no `music` at all is read as `null`: the plan kept, no music, one call.
#[tokio::test]
async fn an_answer_without_music_is_kept_with_one_call() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let mut plan: Value = serde_json::from_str(&answer_with(Value::Null)).unwrap();
    plan.as_object_mut().unwrap().remove("music");
    app.plan
        .answers
        .lock()
        .unwrap()
        .push_back(Ok(plan.to_string()));
    let ask = json!({ "library": MUSIC_LIBRARY });
    let response = post(&app, Some(&token), &body_of(CATALOG_LOOK, false, Some(ask))).await;
    assert_eq!(response.status(), StatusCode::OK);
    let answer: PlanResponse = response.json().await.unwrap();
    assert_eq!(answer.music, None);
    assert_eq!(answer.plan.items.len(), 1);
    assert_eq!(received(&app).len(), 1);
}
