#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! With `LINK_SOURCE_ENABLED=true` (docs/link D-812, DC-44) the server takes 90
//! minutes and 69 windows, not one more, and says so. A binary of its own: the
//! setting is the process's.

mod common;
#[path = "common/shorts.rs"]
mod shorts_common;

use common::TestApp;
use common::plan::{make_creator, person};
use offcut_types::{DurMs, MAX_LINK_SOURCE_DURATION, MAX_LINK_SOURCE_WINDOWS};
use reqwest::StatusCode;
use serde_json::json;
use shorts_common::{allowance, answer, hash, post_shorts, request};

/// 3 s of a 440 Hz tone, as `transcribe_route.rs` sends it.
const TONE: &[u8] = include_bytes!("fixtures/ogg/ffmpeg_tone_3s.ogg");

/// One window's status: 400 for a header beyond the limit.
async fn window(app: &TestApp, token: &str, window: &str) -> StatusCode {
    window_from(app, token, window, "192.0.2.50").await
}

async fn window_from(app: &TestApp, token: &str, window: &str, address: &str) -> StatusCode {
    let request = app
        .client
        .post(format!("{}/transcribe", app.base_url))
        .header("content-type", "audio/ogg")
        .header("x-forwarded-for", address)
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
async fn ninety_minutes_are_taken_and_not_a_millisecond_more() {
    offcut_api::link_limits::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    // Another length is another long video, and a free plan has one a month.
    make_creator(&app, user).await;
    let (longest, most) = (MAX_LINK_SOURCE_DURATION.get(), MAX_LINK_SOURCE_WINDOWS);
    for duration in [1_500_000, 2_700_001, longest] {
        assert_eq!(
            shorts(&app, &token, duration).await,
            [StatusCode::OK; 2],
            "{duration}"
        );
    }
    assert_eq!(
        shorts(&app, &token, longest + 1).await,
        [StatusCode::BAD_REQUEST; 2]
    );
    for (index, total) in [(0, 35), (0, most), (most - 1, most)] {
        assert_eq!(
            window(&app, &token, &format!("{index}/{total}")).await,
            StatusCode::OK,
            "{index}/{total}"
        );
    }
    for bad in [format!("0/{}", most + 1), format!("{most}/{most}")] {
        assert_eq!(
            window(&app, &token, &bad).await,
            StatusCode::BAD_REQUEST,
            "{bad}"
        );
    }

    let body = health(&app).await;
    assert!(body.ends_with(r#","link_source":true}"#), "{body}");
    // A second call changes nothing: the setting is read once, at boot.
    offcut_api::link_limits::install(false);
    assert_eq!(health(&app).await, body);
}

/// D-828: one person's day holds 210 windows here, where `transcribe_route.rs` has
/// 120 without the setting.
#[tokio::test]
async fn the_211th_window_of_a_person_in_a_day_is_refused() {
    offcut_api::link_limits::install(true);
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    for n in 0..210_u32 {
        // An address has 200 an hour, so the person moves once.
        let address = if n < 150 { "192.0.2.51" } else { "192.0.2.52" };
        let status = window_from(&app, &token, &format!("{}/69", n % 69), address).await;
        assert_eq!(status, StatusCode::OK, "{n}");
    }
    assert_eq!(
        window_from(&app, &token, "0/69", "192.0.2.52").await,
        StatusCode::TOO_MANY_REQUESTS
    );
}
