#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! The server with `AI_METER_ENABLED` unset (V6.9 D-911): the ask header is not
//! read and nothing is written to the meter's two tables, by `/shorts`, `/plan`
//! or `/transcribe`. Nothing in this binary installs the setting.

mod common;
#[path = "common/shorts.rs"]
mod shorts_common;

use common::TestApp;
use common::plan::{self, person};
use reqwest::StatusCode;
use shorts_common::{answer, hash, request};

/// 3 s of a 440 Hz tone, as `transcribe_route.rs` sends it.
const TONE: &[u8] = include_bytes!("fixtures/ogg/ffmpeg_tone_3s.ogg");

async fn rows(app: &TestApp, table: &str) -> i64 {
    let sql = format!("SELECT count(*) FROM {table}");
    sqlx::query_scalar(sqlx::AssertSqlSafe(sql))
        .fetch_one(&app.pool)
        .await
        .unwrap()
}

#[tokio::test]
async fn a_list_a_styling_and_a_transcription_write_nothing_in_the_meters_tables() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    app.plan.answers.lock().unwrap().push_back(Ok(answer(2)));
    // A malformed id: with the meter off it is not even read.
    let shorts = app
        .client
        .post(format!("{}/shorts", app.base_url))
        .header("x-offcut-source", hash(1))
        .header("x-offcut-ask", "not an id")
        .bearer_auth(&token)
        .json(&request())
        .send()
        .await
        .unwrap();
    assert_eq!(shorts.status(), StatusCode::OK);
    let styled = plan::post(&app, Some(&token), &plan::request()).await;
    assert_eq!(styled.status(), StatusCode::OK);
    // A clip and a window of a long video: their time is not counted either.
    for window in [None, Some("0/2")] {
        let mut heard = app
            .client
            .post(format!("{}/transcribe", app.base_url))
            .header("content-type", "audio/ogg")
            .bearer_auth(&token)
            .body(TONE.to_vec());
        if let Some(window) = window {
            heard = heard.header("x-offcut-window", window);
        }
        assert_eq!(heard.send().await.unwrap().status(), StatusCode::OK);
    }
    for table in ["ai_asks", "ai_user_spend"] {
        assert_eq!(rows(&app, table).await, 0, "{table}");
    }
}

#[tokio::test]
async fn the_counters_route_is_not_there_with_the_meter_off() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let url = format!("{}/ai/usage", app.base_url);
    let anonymous = app.client.get(&url).send().await.unwrap();
    assert_eq!(anonymous.status(), StatusCode::NOT_FOUND);
    let signed_in = app
        .client
        .get(&url)
        .bearer_auth(&token)
        .send()
        .await
        .unwrap();
    assert_eq!(signed_in.status(), StatusCode::NOT_FOUND);
}
