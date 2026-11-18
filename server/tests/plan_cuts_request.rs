//! `POST /plan` and F-8 (v6.3 plan §7.5, D-530, DC-20) on a fake provider
//! and a real Postgres: a request without `cuts`, or with `false`, gets prompt
//! v2 as before; with `true`, prompt v3; an unknown field is still 400. A v3
//! answer's cuts come back in the plan.

// The shared harness, written for files that allow these lints crate-wide
// (every other includer does); this file's own code keeps them.
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
mod common;

use common::TestApp;
use common::plan::{person, post, request};
use offcut_api_types::{ApiError, ApiErrorCode, PlanResponse};
use offcut_plan::prompt::{system_prompt, system_prompt_v3};
use offcut_types::Cut;
use reqwest::StatusCode;
use serde_json::{Value, json};

/// The system prompt of each call the fake provider received.
fn systems(app: &TestApp) -> Option<Vec<String>> {
    let received = app.plan.received.lock().ok()?;
    Some(received.iter().map(|(system, _)| system.clone()).collect())
}

fn with_cuts(cuts: Value) -> Option<Value> {
    let mut body = serde_json::to_value(request()).ok()?;
    body.as_object_mut()?.insert("cuts".to_owned(), cuts);
    Some(body)
}

#[tokio::test]
async fn without_the_field_the_request_is_v62s_and_gets_prompt_v2() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let body = serde_json::to_value(request()).unwrap();
    assert!(body.get("cuts").is_none(), "no cuts key: {body}");
    let response = post(&app, Some(&token), &body).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(systems(&app).unwrap(), [system_prompt()]);
}

#[tokio::test]
async fn cuts_false_gets_prompt_v2() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let response = post(&app, Some(&token), &with_cuts(json!(false)).unwrap()).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(systems(&app).unwrap(), [system_prompt()]);
}

#[tokio::test]
async fn cuts_true_gets_prompt_v3_and_the_answers_cuts_come_back() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let answer = json!({
        "format": 1, "catalog": 2,
        "cuts": [
            { "kind": "gap", "after": 4, "keep": 300 },
            { "kind": "keep_gap", "after": 2 }
        ],
        "items": [], "chapters": [], "extras": {}, "music": null
    });
    app.plan
        .answers
        .lock()
        .unwrap()
        .push_back(Ok(answer.to_string()));
    let response = post(&app, Some(&token), &with_cuts(json!(true)).unwrap()).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(systems(&app).unwrap(), [system_prompt_v3()]);
    assert_ne!(system_prompt_v3(), system_prompt());
    let body: PlanResponse = response.json().await.unwrap();
    assert_eq!(body.plan.cuts.len(), 2);
    assert!(matches!(body.plan.cuts.first(), Some(Cut::Gap { .. })));
}

#[tokio::test]
async fn an_unknown_field_is_still_400_and_nothing_is_sent() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let mut body = with_cuts(json!(true)).unwrap();
    body["cutz"] = json!(true);
    let response = post(&app, Some(&token), &body).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let error: ApiError = response.json().await.unwrap();
    assert_eq!(error.code, ApiErrorCode::BadRequest);
    // A `cuts` that is not a boolean is refused the same way.
    let response = post(&app, Some(&token), &with_cuts(json!("yes")).unwrap()).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    assert_eq!(systems(&app).unwrap().len(), 0);
}
