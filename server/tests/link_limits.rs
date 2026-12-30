#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! With `LINK_SOURCE_ENABLED` unset the server is as it was before the Link
//! release (docs/link D-812): the old limits, the old refusals, the old
//! `/healthz` body. Nothing in this binary installs the setting;
//! `link_limits_on.rs` does.

mod common;
#[path = "common/shorts.rs"]
mod shorts_common;

use common::TestApp;
use common::plan::{make_creator, person};
use offcut_types::{DurMs, MAX_SOURCE_DURATION, MAX_SOURCE_WINDOWS};
use reqwest::StatusCode;
use serde_json::json;
use shorts_common::{allowance, answer, hash, post_shorts, request};

/// 3 s of a 440 Hz tone, as `transcribe_route.rs` sends it.
const TONE: &[u8] = include_bytes!("fixtures/ogg/ffmpeg_tone_3s.ogg");

/// One window's status: 400 for a header beyond the limit.
async fn window(app: &TestApp, token: &str, window: &str) -> StatusCode {
    let request = app
        .client
        .post(format!("{}/transcribe", app.base_url))
        .header("content-type", "audio/ogg")
        .header("x-forwarded-for", "192.0.2.50")
        .header("x-offcut-window", window)
        .body(TONE.to_vec())
        .bearer_auth(token);
    request.send().await.unwrap().status()
}

/// `POST /shorts` and its allowance for a source of `duration`.
async fn shorts(app: &TestApp, token: &str, duration: u32) -> [StatusCode; 2] {
    let mut body = request();
    body.duration = DurMs::new(duration);
    app.plan.answers.lock().unwrap().push_back(Ok(answer(2)));
    let list = post_shorts(app, Some(token), Some(&hash(1)), &body).await;
    let ask = json!({ "prefix_hash": hash(1), "duration": duration });
    let line = allowance(app, Some(token), &ask).await;
    [list.status(), line.status()]
}

async fn health(app: &TestApp) -> String {
    let response = app.client.get(format!("{}/healthz", app.base_url));
    response.send().await.unwrap().text().await.unwrap()
}

#[tokio::test]
async fn the_limits_are_a_dropped_files() {
    let limits = offcut_api::link_limits::current();
    assert_eq!(limits.max_duration, MAX_SOURCE_DURATION);
    assert_eq!(limits.max_windows, MAX_SOURCE_WINDOWS);

    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    // Another length is another long video, and a free plan has one a month.
    make_creator(&app, user).await;
    assert_eq!(shorts(&app, &token, 5_400_000).await, [StatusCode::OK; 2]);
    for over in [5_400_001, 91 * 60_000, 10_800_000] {
        assert_eq!(
            shorts(&app, &token, over).await,
            [StatusCode::BAD_REQUEST; 2],
            "{over}"
        );
    }
    assert_eq!(window(&app, &token, "68/69").await, StatusCode::OK);
    for over in ["0/70", "0/71", "0/136"] {
        assert_eq!(
            window(&app, &token, over).await,
            StatusCode::BAD_REQUEST,
            "{over}"
        );
    }
}

#[tokio::test]
async fn the_health_body_is_the_one_of_before_byte_for_byte() {
    let app = TestApp::spawn().await;
    let body = health(&app).await;
    let value: serde_json::Value = serde_json::from_str(&body).unwrap();
    let version = value["version"].as_str().unwrap();
    // As `HealthResponse` was written before it had the field.
    assert_eq!(
        body,
        format!(r#"{{"ok":true,"version":"{version}","cloud_transcribe":true}}"#)
    );
}
