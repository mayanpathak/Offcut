#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! The server with `AI_METER_ENABLED` on (V6.9 D-911 to D-915, DC-63, DC-65):
//! what is counted and what is refused. A binary of its own: the setting is the
//! process's, and every test's first line sets it.

mod common;
#[path = "common/shorts.rs"]
mod shorts_common;

use common::TestApp;
use common::plan::{make_creator, person};
use offcut_api::db::ai_usage::month_of;
use offcut_api::plan::meter;
use offcut_api_types::{ApiError, ApiErrorCode, ShortsRequest, ShortsResponse};
use offcut_types::UserId;
use reqwest::{Response, StatusCode};
use serde_json::{Value, json};
use shorts_common::{allowance, answer, grants, hash, request};
use time::{Date, OffsetDateTime};

async fn health(app: &TestApp) -> String {
    let response = app.client.get(format!("{}/healthz", app.base_url));
    response.send().await.unwrap().text().await.unwrap()
}

fn this_month() -> Date {
    month_of(OffsetDateTime::now_utc())
}

/// `POST /shorts` as the page sends it with the meter on.
async fn post(app: &TestApp, token: &str, ask: Option<&str>, body: &ShortsRequest) -> Response {
    let mut request = app
        .client
        .post(format!("{}/shorts", app.base_url))
        .header("x-offcut-source", hash(1))
        .bearer_auth(token)
        .json(body);
    if let Some(ask) = ask {
        request = request.header("x-offcut-ask", ask);
    }
    request.send().await.unwrap()
}

/// As `post`, with an answer of `count` shorts waiting; the answered list.
async fn answered(app: &TestApp, token: &str, ask: Option<&str>, count: usize) -> ShortsResponse {
    app.plan
        .answers
        .lock()
        .unwrap()
        .push_back(Ok(answer(count)));
    let response = post(app, token, ask, &request()).await;
    assert_eq!(response.status(), StatusCode::OK);
    response.json().await.unwrap()
}

async fn code(response: Response) -> (StatusCode, ApiErrorCode) {
    let status = response.status();
    (status, response.json::<ApiError>().await.unwrap().code)
}

/// The month's requests and included shorts, as the meter reads them.
async fn month(app: &TestApp, user: UserId) -> meter::Asks {
    meter::asks(&app.pool, user, this_month(), &[0; 32], &[0; 32])
        .await
        .unwrap()
}

fn calls_to_the_ai(app: &TestApp) -> usize {
    app.plan.received.lock().unwrap().len()
}

/// Gives the person `count` requests of other ids in this month.
async fn seed_asks(app: &TestApp, user: UserId, count: i32) {
    sqlx::query(
        "INSERT INTO ai_asks (user_id, month, ask, what)
         SELECT $1, $2, sha256(int4send(n)), '\\x00'::bytea FROM generate_series(1, $3) AS n",
    )
    .bind(user.get())
    .bind(this_month())
    .bind(count)
    .execute(&app.pool)
    .await
    .unwrap();
}

#[tokio::test]
async fn healthz_says_that_the_meter_is_on() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let body = health(&app).await;
    let value: Value = serde_json::from_str(&body).unwrap();
    let version = value["version"].as_str().unwrap();
    assert_eq!(
        body,
        format!(r#"{{"ok":true,"version":"{version}","cloud_transcribe":true,"ai_meter":true}}"#)
    );
}

#[tokio::test]
async fn an_id_counts_once_its_first_repeat_is_free_and_it_holds_one_request() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let ask = hash(7);

    let first = answered(&app, &token, Some(&ask), 2).await;
    assert_eq!(first.long_videos_remaining, None);
    assert_eq!(month(&app, user).await.used, 1, "a new id");
    answered(&app, &token, Some(&ask), 2).await;
    assert_eq!(month(&app, user).await.used, 1, "the same again is free");
    answered(&app, &token, Some(&ask), 2).await;
    assert_eq!(month(&app, user).await.used, 2, "a third answer counts");
    // The video's grant is not written with the meter on.
    assert_eq!(grants(&app, user, this_month()).await, 0);

    let asked = calls_to_the_ai(&app);
    let mut longer = request();
    longer.duration = offcut_types::DurMs::new(1_600_000);
    let mut one_sentence = request();
    one_sentence.sentences[2].text = "That is why it failed.".to_owned();
    for other in [longer, one_sentence] {
        let refused = post(&app, &token, Some(&ask), &other).await;
        assert_eq!(
            code(refused).await,
            (StatusCode::BAD_REQUEST, ApiErrorCode::BadRequest)
        );
    }
    assert_eq!(calls_to_the_ai(&app), asked, "refused before the AI");
    assert_eq!(month(&app, user).await.used, 2);
}

#[tokio::test]
async fn a_call_without_an_id_always_counts_and_a_malformed_id_is_400() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    for expected in [1, 2] {
        answered(&app, &token, None, 2).await;
        assert_eq!(month(&app, user).await.used, expected);
    }
    for bad in ["abc".to_owned(), "A".repeat(64), "a".repeat(63)] {
        let refused = post(&app, &token, Some(&bad), &request()).await;
        assert_eq!(refused.status(), StatusCode::BAD_REQUEST, "{bad}");
    }
    assert_eq!(calls_to_the_ai(&app), 2);
    assert_eq!(month(&app, user).await.used, 2);
}

#[tokio::test]
async fn the_fourth_request_of_a_free_month_is_refused_and_a_first_repeat_is_not() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    for n in 1..=3 {
        answered(&app, &token, Some(&hash(n)), 1).await;
    }
    let fourth = post(&app, &token, Some(&hash(4)), &request()).await;
    assert_eq!(
        code(fourth).await,
        (StatusCode::TOO_MANY_REQUESTS, ApiErrorCode::ShortsQuota)
    );
    assert_eq!(calls_to_the_ai(&app), 3);
    answered(&app, &token, Some(&hash(1)), 1).await;
    assert_eq!(month(&app, user).await.used, 3);
}

#[tokio::test]
async fn the_101st_request_of_a_paid_month_is_refused() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    make_creator(&app, user).await;
    seed_asks(&app, user, 99).await;
    answered(&app, &token, None, 1).await;
    assert_eq!(month(&app, user).await.used, 100, "the 100th");
    let refused = post(&app, &token, None, &request()).await;
    assert_eq!(
        code(refused).await,
        (StatusCode::TOO_MANY_REQUESTS, ApiErrorCode::ShortsQuota)
    );
}

#[tokio::test]
async fn an_answer_of_25_shorts_brings_10() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let list = answered(&app, &token, None, 25).await;
    assert_eq!(list.plan.shorts.len(), 10);
    assert_eq!(month(&app, user).await.included, 10);
}

#[tokio::test]
async fn the_allowance_says_nothing_about_videos() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let ask = json!({ "prefix_hash": hash(1), "duration": 1_500_000 });
    let response = allowance(&app, Some(&token), &ask).await;
    assert_eq!(response.status(), StatusCode::OK);
    let body: Value = response.json().await.unwrap();
    assert_eq!(
        body,
        json!({ "long_videos_remaining": null, "this_source_granted": false })
    );
}

#[tokio::test]
async fn a_count_that_cannot_be_written_or_read_still_answers() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    sqlx::query("ALTER TABLE ai_asks RENAME COLUMN calls TO gone")
        .execute(&app.pool)
        .await
        .unwrap();
    let list = answered(&app, &token, None, 2).await;
    assert_eq!(list.plan.shorts.len(), 2);
}
