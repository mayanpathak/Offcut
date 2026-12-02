#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! The AI plan's quota (TS §52, v6.2implementation D-461): counted in
//! `ai_usage` per UTC month, on success only.

mod common;

use common::TestApp;
use common::plan::{last_month, person, plans_counted, post, request, seed_plans, this_month};
use offcut_api::plan::provider::PlanProviderError;
use offcut_api_types::PlanResponse;
use reqwest::StatusCode;

#[tokio::test]
async fn only_a_plan_that_came_back_is_counted() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    app.plan.answers.lock().unwrap().extend([
        Err(PlanProviderError::Unavailable),
        Err(PlanProviderError::Timeout),
        Ok("not a plan".to_owned()),
        Ok("still not a plan".to_owned()),
    ]);
    for _ in 0..3 {
        assert_ne!(
            post(&app, Some(&token), &request()).await.status(),
            StatusCode::OK
        );
    }
    assert_eq!(plans_counted(&app, user, this_month()).await, 0);
    let body: PlanResponse = post(&app, Some(&token), &request())
        .await
        .json()
        .await
        .unwrap();
    assert_eq!(body.plans_remaining, Some(39));
    assert_eq!(plans_counted(&app, user, this_month()).await, 1);
}

#[tokio::test]
async fn each_month_counts_on_its_own() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    seed_plans(&app, user, last_month(), 25).await;
    let body: PlanResponse = post(&app, Some(&token), &request())
        .await
        .json()
        .await
        .unwrap();
    assert_eq!(
        body.plans_remaining,
        Some(39),
        "last month's 25 do not count"
    );
    assert_eq!(plans_counted(&app, user, last_month()).await, 25);
    assert_eq!(plans_counted(&app, user, this_month()).await, 1);
    // Another person's count is their own.
    let (other, other_token) = person(&app).await;
    assert_eq!(
        post(&app, Some(&other_token), &request()).await.status(),
        StatusCode::OK
    );
    assert_eq!(plans_counted(&app, other, this_month()).await, 1);
    assert_eq!(plans_counted(&app, user, this_month()).await, 1);
}

// ── V6.4 (D-580, D-599): the Director's long videos, counted as grants ─────

#[path = "common/shorts.rs"]
mod shorts_common;

#[tokio::test]
async fn free_has_one_long_video_a_month_and_the_same_source_is_free() {
    use offcut_api_types::{ApiError, ApiErrorCode, ShortsResponse};
    use shorts_common::{answer, grants, hash, post_shorts, seed_grants};

    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    // Last month's grants do not count.
    seed_grants(&app, user, last_month(), 3).await;
    for _ in 0..2 {
        app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
        let response = post_shorts(
            &app,
            Some(&token),
            Some(&hash(1)),
            &shorts_common::request(),
        )
        .await;
        let body: ShortsResponse = response.json().await.unwrap();
        assert_eq!(body.long_videos_remaining, Some(0));
    }
    let response = post_shorts(
        &app,
        Some(&token),
        Some(&hash(2)),
        &shorts_common::request(),
    )
    .await;
    assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);
    let body: ApiError = response.json().await.unwrap();
    assert_eq!(body.code, ApiErrorCode::ShortsQuota);
    assert_eq!(grants(&app, user, this_month()).await, 1);
    assert_eq!(grants(&app, user, last_month()).await, 3);
    // The plan's own quota is apart: the long video counted no plan.
    assert_eq!(plans_counted(&app, user, this_month()).await, 0);
}

#[tokio::test]
async fn a_creator_is_refused_at_600_long_videos_and_the_same_source_stays_free() {
    use offcut_api_types::ShortsResponse;
    use shorts_common::{answer, grants, hash, post_shorts, seed_grants};

    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    common::plan::make_creator(&app, user).await;
    seed_grants(&app, user, this_month(), 599).await;
    app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
    let response = post_shorts(
        &app,
        Some(&token),
        Some(&hash(1)),
        &shorts_common::request(),
    )
    .await;
    assert_eq!(response.status(), StatusCode::OK, "the 600th");
    let body: ShortsResponse = response.json().await.unwrap();
    assert_eq!(body.long_videos_remaining, None);
    let response = post_shorts(
        &app,
        Some(&token),
        Some(&hash(2)),
        &shorts_common::request(),
    )
    .await;
    assert_eq!(
        response.status(),
        StatusCode::TOO_MANY_REQUESTS,
        "the 601st"
    );
    app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
    let response = post_shorts(
        &app,
        Some(&token),
        Some(&hash(1)),
        &shorts_common::request(),
    )
    .await;
    assert_eq!(response.status(), StatusCode::OK, "the 600th again");
    assert_eq!(grants(&app, user, this_month()).await, 600);
}
