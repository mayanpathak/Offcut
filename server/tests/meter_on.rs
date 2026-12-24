#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! The server with `AI_METER_ENABLED` on (V6.9 D-911, DC-65). A binary of its
//! own: the setting is the process's, and every test's first line sets it.

mod common;

use common::TestApp;

async fn health(app: &TestApp) -> String {
    let response = app.client.get(format!("{}/healthz", app.base_url));
    response.send().await.unwrap().text().await.unwrap()
}

#[tokio::test]
async fn healthz_says_that_the_meter_is_on() {
    offcut_api::plan::meter::install(true);
    let app = TestApp::spawn().await;
    let body = health(&app).await;
    let value: serde_json::Value = serde_json::from_str(&body).unwrap();
    let version = value["version"].as_str().unwrap();
    assert_eq!(
        body,
        format!(r#"{{"ok":true,"version":"{version}","cloud_transcribe":true,"ai_meter":true}}"#)
    );
}
