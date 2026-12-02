#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! (V6.4) `POST /shorts` and `POST /shorts/allowance` (v6.4implementation
//! §10, D-579, D-580, D-599) on a fake provider: each refusal before the
//! provider costs nothing; the body limit both sides of 256 kB; the grant
//! once per source and month under D-599's key, a replayed hash with another
//! duration counted; two concurrent last requests, one passes; a bad answer
//! retried once; the allowance.

mod common;
#[path = "common/shorts.rs"]
mod shorts_common;

use std::time::Duration;

use common::plan::{make_creator, person, spent, this_month};
use common::{TestApp, TestOptions};
use offcut_api::plan::provider::PlanProviderError;
use offcut_api_types::{
    ApiError, ApiErrorCode, ShortsAllowanceResponse, ShortsResponse, ShortsSentence,
};
use offcut_plan::shorts_prompt::{shorts_system_prompt, shorts_user_message};
use offcut_types::{DurMs, PlanSource, SHORTS_BODY_LIMIT, SHORTS_FORMAT, SourceMs};
use reqwest::StatusCode;
use serde_json::json;
use shorts_common::{allowance, answer, grants, hash, post_shorts, request, seed_grants};

async fn code_of(response: reqwest::Response) -> ApiErrorCode {
    response.json::<ApiError>().await.unwrap().code
}

#[tokio::test]
async fn each_refusal_before_the_provider_costs_nothing() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let source = hash(1);
    let ok = |s: &str| Some(s.to_owned());

    let unsigned = post_shorts(&app, None, ok(&source).as_deref(), &request()).await;
    assert_eq!(unsigned.status(), StatusCode::UNAUTHORIZED);
    let no_header = post_shorts(&app, Some(&token), None, &request()).await;
    assert_eq!(no_header.status(), StatusCode::BAD_REQUEST);
    let upper = hash(0xab).to_uppercase();
    let bad_header = post_shorts(&app, Some(&token), Some(&upper), &request()).await;
    assert_eq!(bad_header.status(), StatusCode::BAD_REQUEST);
    let mut unknown = serde_json::to_value(request()).unwrap();
    unknown["shots"] = json!([]);
    let response = post_shorts(&app, Some(&token), Some(&source), &unknown).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let mut long = request();
    long.duration = DurMs::new(2_700_001);
    let response = post_shorts(&app, Some(&token), Some(&source), &long).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let mut empty = request();
    empty.sentences.clear();
    let response = post_shorts(&app, Some(&token), Some(&source), &empty).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);

    // Free with this month's one long video spent on another source.
    seed_grants(&app, user, this_month(), 1).await;
    let response = post_shorts(&app, Some(&token), Some(&source), &request()).await;
    assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(code_of(response).await, ApiErrorCode::ShortsQuota);

    assert!(app.plan.received.lock().unwrap().is_empty());
    assert_eq!(spent(&app, this_month()).await, 0);
}

#[tokio::test]
async fn the_switch_and_the_cap_refuse_before_the_provider() {
    let off = TestApp::spawn_with(TestOptions {
        plan_enabled: false,
        ..TestOptions::default()
    })
    .await;
    let (_, token) = person(&off).await;
    let response = post_shorts(&off, Some(&token), Some(&hash(1)), &request()).await;
    assert_eq!(response.status(), StatusCode::BAD_GATEWAY);
    assert_eq!(code_of(response).await, ApiErrorCode::PlanUnavailable);
    assert!(off.plan.received.lock().unwrap().is_empty());

    let capped = TestApp::spawn_with(TestOptions {
        plan_cap_micro_usd: 1,
        ..TestOptions::default()
    })
    .await;
    offcut_api::db::ai_spend::add(&capped.pool, this_month(), 1)
        .await
        .unwrap();
    let (_, token) = person(&capped).await;
    let response = post_shorts(&capped, Some(&token), Some(&hash(1)), &request()).await;
    assert_eq!(response.status(), StatusCode::BAD_GATEWAY);
    assert_eq!(code_of(response).await, ApiErrorCode::PlanUnavailable);
    assert!(capped.plan.received.lock().unwrap().is_empty());
}

#[tokio::test]
async fn the_model_gets_the_shorts_prompt_and_the_answer_is_the_parsed_plan() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    app.plan.answers.lock().unwrap().push_back(Ok(answer(2)));
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &request()).await;
    assert_eq!(response.status(), StatusCode::OK);
    let body: ShortsResponse = response.json().await.unwrap();
    assert_eq!(body.plan.format, SHORTS_FORMAT);
    assert_eq!(
        body.plan.source,
        PlanSource::Model {
            provider: "fake".to_owned(),
            model: "fake-model".to_owned()
        }
    );
    assert_eq!(body.plan.shorts.len(), 2);
    assert_eq!(body.long_videos_remaining, Some(0));
    let received = app.plan.received.lock().unwrap().clone();
    assert_eq!(received.len(), 1);
    assert_eq!(received[0].0, shorts_system_prompt());
    assert_eq!(received[0].1, shorts_user_message(&request()));
    assert_eq!(grants(&app, user, this_month()).await, 1);
    assert!(spent(&app, this_month()).await > 0);
}

#[tokio::test]
async fn a_bad_answer_is_retried_once_then_refused_without_a_grant() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    app.plan
        .answers
        .lock()
        .unwrap()
        .extend([Ok("not json".to_owned()), Ok(answer(1))]);
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &request()).await;
    assert_eq!(response.status(), StatusCode::OK);
    let received = app.plan.received.lock().unwrap().clone();
    assert_eq!(received.len(), 2);
    assert!(
        received[1]
            .1
            .contains("could not be read as the list of shorts")
    );

    let (other, other_token) = person(&app).await;
    app.plan.answers.lock().unwrap().extend([
        Ok("{\"shorts\": []}".to_owned()),
        Ok("{\"items\": []}".to_owned()),
    ]);
    let response = post_shorts(&app, Some(&other_token), Some(&hash(2)), &request()).await;
    assert_eq!(response.status(), StatusCode::BAD_GATEWAY);
    assert_eq!(code_of(response).await, ApiErrorCode::PlanInvalid);
    assert_eq!(grants(&app, other, this_month()).await, 0);
    assert_eq!(grants(&app, user, this_month()).await, 1);

    app.plan
        .answers
        .lock()
        .unwrap()
        .push_back(Err(PlanProviderError::Unavailable));
    let response = post_shorts(&app, Some(&other_token), Some(&hash(2)), &request()).await;
    assert_eq!(code_of(response).await, ApiErrorCode::PlanUnavailable);
    assert_eq!(grants(&app, other, this_month()).await, 0, "success only");
}

#[tokio::test]
async fn an_answer_over_32_kb_is_refused_without_a_grant() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    app.plan.answers.lock().unwrap().push_back(Ok(answer(200)));
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &request()).await;
    assert_eq!(code_of(response).await, ApiErrorCode::PlanInvalid);
    assert_eq!(grants(&app, user, this_month()).await, 0);
}

/// A request of `bytes` bytes as JSON, padded in its last sentence's text.
fn sized(bytes: usize) -> String {
    let mut body = request();
    body.sentences.push(ShortsSentence {
        text: String::new(),
        start: SourceMs::new(9_000),
        end: SourceMs::new(10_000),
        energy_z: 0.0,
        pause_before: DurMs::new(1_000),
    });
    let bare = serde_json::to_string(&body).unwrap().len();
    body.sentences.last_mut().unwrap().text = "a".repeat(bytes - bare);
    let json = serde_json::to_string(&body).unwrap();
    assert_eq!(json.len(), bytes);
    json
}

#[tokio::test]
async fn the_body_limit_is_256_kb_both_sides() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let limit = SHORTS_BODY_LIMIT.get() as usize;
    let send = |body: String| {
        app.client
            .post(format!("{}/shorts", app.base_url))
            .bearer_auth(&token)
            .header("x-offcut-source", hash(1))
            .header("content-type", "application/json")
            .body(body)
            .send()
    };
    app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
    assert_eq!(send(sized(limit)).await.unwrap().status(), StatusCode::OK);
    let over = send(sized(limit + 1)).await.unwrap();
    assert_eq!(over.status(), StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(code_of(over).await, ApiErrorCode::PayloadTooLarge);
}

#[tokio::test]
async fn the_grant_is_once_per_source_and_month_keyed_by_duration_too() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let source = hash(1);
    // The same source again: free, nothing more written.
    for _ in 0..2 {
        app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
        let response = post_shorts(&app, Some(&token), Some(&source), &request()).await;
        assert_eq!(response.status(), StatusCode::OK);
        let body: ShortsResponse = response.json().await.unwrap();
        assert_eq!(body.long_videos_remaining, Some(0));
    }
    assert_eq!(grants(&app, user, this_month()).await, 1);
    // The same hash with another duration is another video: refused on Free.
    let mut other = request();
    other.duration = DurMs::new(1_500_001);
    let response = post_shorts(&app, Some(&token), Some(&source), &other).await;
    assert_eq!(code_of(response).await, ApiErrorCode::ShortsQuota);
    // On Creator it is counted as a new grant.
    let (creator, creator_token) = person(&app).await;
    make_creator(&app, creator).await;
    for body in [request(), other] {
        app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
        let response = post_shorts(&app, Some(&creator_token), Some(&source), &body).await;
        let body: ShortsResponse = response.json().await.unwrap();
        assert_eq!(body.long_videos_remaining, None);
    }
    assert_eq!(grants(&app, creator, this_month()).await, 2);
    // The stored key is neither the client's hash nor shared across people.
    let stored: Vec<Vec<u8>> = sqlx::query_scalar("SELECT prefix_hash FROM ai_shorts_grants")
        .fetch_all(&app.pool)
        .await
        .unwrap();
    assert_eq!(stored.len(), 3);
    let raw = vec![1u8; 32];
    assert!(stored.iter().all(|key| *key != raw));
    let mut distinct = stored.clone();
    distinct.sort();
    distinct.dedup();
    assert_eq!(distinct.len(), 3);
}

#[tokio::test]
async fn two_concurrent_last_requests_one_passes() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    *app.plan.delay.lock().unwrap() = Duration::from_millis(400);
    app.plan
        .answers
        .lock()
        .unwrap()
        .extend([Ok(answer(1)), Ok(answer(1))]);
    let (a, b) = (hash(1), hash(2));
    let body = request();
    let (first, second) = tokio::join!(
        post_shorts(&app, Some(&token), Some(&a), &body),
        post_shorts(&app, Some(&token), Some(&b), &body),
    );
    let mut statuses = [first.status(), second.status()];
    statuses.sort();
    assert_eq!(statuses, [StatusCode::OK, StatusCode::TOO_MANY_REQUESTS]);
    assert_eq!(
        app.plan.received.lock().unwrap().len(),
        2,
        "both passed the check"
    );
    assert_eq!(grants(&app, user, this_month()).await, 1);
}

#[tokio::test]
async fn the_allowance_says_what_is_left_and_whether_this_source_is_counted() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let ask = |n: u8| json!({ "prefix_hash": hash(n), "duration": 1_500_000 });
    let read = |response: reqwest::Response| async move {
        assert_eq!(response.status(), StatusCode::OK);
        response.json::<ShortsAllowanceResponse>().await.unwrap()
    };
    let fresh = read(allowance(&app, Some(&token), &ask(1)).await).await;
    assert_eq!(
        fresh,
        ShortsAllowanceResponse {
            long_videos_remaining: Some(1),
            this_source_granted: false
        }
    );
    app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &request()).await;
    assert_eq!(response.status(), StatusCode::OK);
    let same = read(allowance(&app, Some(&token), &ask(1)).await).await;
    assert_eq!(same.long_videos_remaining, Some(0));
    assert!(same.this_source_granted);
    let other = read(allowance(&app, Some(&token), &ask(2)).await).await;
    assert_eq!(other.long_videos_remaining, Some(0));
    assert!(!other.this_source_granted);
    let other_length = json!({ "prefix_hash": hash(1), "duration": 1_500_001 });
    let replay = read(allowance(&app, Some(&token), &other_length).await).await;
    assert!(!replay.this_source_granted);

    let (creator, creator_token) = person(&app).await;
    make_creator(&app, creator).await;
    let paid = read(allowance(&app, Some(&creator_token), &ask(1)).await).await;
    assert_eq!(paid.long_videos_remaining, None);

    let unsigned = allowance(&app, None, &ask(1)).await;
    assert_eq!(unsigned.status(), StatusCode::UNAUTHORIZED);
    let bad = json!({ "prefix_hash": "zz", "duration": 1_500_000 });
    assert_eq!(
        allowance(&app, Some(&token), &bad).await.status(),
        StatusCode::BAD_REQUEST
    );
    let no_duration = json!({ "prefix_hash": hash(1) });
    assert_eq!(
        allowance(&app, Some(&token), &no_duration).await.status(),
        StatusCode::BAD_REQUEST
    );
    assert_eq!(app.plan.received.lock().unwrap().len(), 1, "no AI");
}
