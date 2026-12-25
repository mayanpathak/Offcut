#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! The server with `AI_METER_ENABLED` on (V6.9 D-911 to D-918, DC-63, DC-65):
//! what is counted, refused and written down. A binary of its own: the setting
//! is the process's, and every test's first line sets it.

mod common;
#[path = "common/shorts.rs"]
mod shorts_common;

use common::plan::{self, make_creator, person, seed_plans, spent};
use common::{FAKE_USAGE, TestApp, plan_settings};
use offcut_api::db::ai_asks;
use offcut_api::db::ai_usage::month_of;
use offcut_api::db::ai_user_spend::{self, SpendRow};
use offcut_api::plan::meter;
use offcut_api::plan::provider::PlanProviderError;
use offcut_api::plan::spend::SpendCap;
use offcut_api::rate_limit::RouteGroup;
use offcut_api_types::{ApiError, ApiErrorCode, ShortsRequest, ShortsResponse};
use offcut_plan::shorts_prompt::shorts_output_schema;
use offcut_types::{Plan, UserId};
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

/// The shared request with a wish for `want` shorts (P431, D-920).
fn wishing(want: u8) -> ShortsRequest {
    let mut body = request();
    body.want = want;
    body.wish = Some(offcut_types::ShortsWish {
        kind: offcut_types::WishKind::Moments,
        topic: Some("the proof".to_owned()),
        text: None,
        length: None,
        have: Vec::new(),
    });
    body
}

#[tokio::test]
async fn an_answer_of_25_shorts_with_a_wish_for_3_brings_3() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    app.plan.answers.lock().unwrap().push_back(Ok(answer(25)));
    let response = post(&app, &token, Some(&hash(3)), &wishing(3)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let list: ShortsResponse = response.json().await.unwrap();
    assert_eq!(list.plan.shorts.len(), 3);
    let asks = month(&app, user).await;
    assert_eq!((asks.used, asks.included), (1, 3));
    // The wish is part of what was asked: the same id with another wish is refused.
    let other = post(&app, &token, Some(&hash(3)), &wishing(4)).await;
    assert_eq!(
        code(other).await,
        (StatusCode::BAD_REQUEST, ApiErrorCode::BadRequest)
    );
}

#[tokio::test]
async fn an_empty_list_with_a_wish_is_an_answer_and_uses_a_request() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let empty = || Ok("{\"shorts\": []}".to_owned());
    app.plan.answers.lock().unwrap().push_back(empty());
    let response = post(&app, &token, Some(&hash(4)), &wishing(5)).await;
    assert_eq!(response.status(), StatusCode::OK);
    let list: ShortsResponse = response.json().await.unwrap();
    assert!(list.plan.shorts.is_empty());
    assert_eq!(calls_to_the_ai(&app), 1, "no retry");
    let asks = month(&app, user).await;
    assert_eq!((asks.used, asks.included), (1, 0), "counted (AB-9)");
    // Without a wish it stays a failure, and a failure uses no request.
    app.plan.answers.lock().unwrap().extend([empty(), empty()]);
    let failed = post(&app, &token, Some(&hash(5)), &request()).await;
    assert_eq!(
        code(failed).await,
        (StatusCode::BAD_GATEWAY, ApiErrorCode::PlanInvalid)
    );
    assert_eq!(month(&app, user).await.used, 1);
}

/// The count after an answer, as the route asks for it: ids and requests are
/// one byte repeated.
async fn count_now(app: &TestApp, user: UserId, ask: u8, what: u8) -> meter::Counted {
    let month = this_month();
    meter::count_ask(
        &app.pool,
        user,
        month,
        &[ask; 32],
        &[what; 32],
        2,
        Plan::Free,
    )
    .await
    .unwrap()
}

#[tokio::test]
async fn the_count_is_checked_again_under_the_lock() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, _) = person(&app).await;
    seed_asks(&app, user, 2).await;
    assert_eq!(count_now(&app, user, 7, 1).await, meter::Counted::New);
    // None is left: a call that passed the check before the AI is refused here,
    // and leaves no row.
    assert_eq!(count_now(&app, user, 8, 1).await, meter::Counted::Refused);
    // The id's row holds another request.
    assert_eq!(count_now(&app, user, 7, 9).await, meter::Counted::Refused);
    // Its first repeat is free at the limit too; the answer after that is not.
    assert_eq!(count_now(&app, user, 7, 1).await, meter::Counted::Repeat);
    assert_eq!(count_now(&app, user, 7, 1).await, meter::Counted::Refused);
    let rows = ai_asks::month(&app.pool, user, this_month()).await.unwrap();
    assert_eq!(rows.len(), 3, "the refused id has no row");
    assert_eq!(month(&app, user).await.used, 3);

    let nobody = UserId::new(uuid::Uuid::nil());
    assert_eq!(count_now(&app, nobody, 7, 1).await, meter::Counted::Gone);
}

#[tokio::test]
async fn two_answers_at_once_cannot_both_take_the_last_request() {
    meter::install(true);
    let app = TestApp::spawn().await;
    for _ in 0..5 {
        let (user, _) = person(&app).await;
        seed_asks(&app, user, 2).await;
        let (one, other) = tokio::join!(count_now(&app, user, 7, 1), count_now(&app, user, 8, 1));
        let mut both = [one, other];
        both.sort_by_key(|counted| *counted == meter::Counted::Refused);
        assert_eq!(both, [meter::Counted::New, meter::Counted::Refused]);
        assert_eq!(month(&app, user).await.used, 3);
    }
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

/// The person's month as the ledger per person holds it.
async fn spend(app: &TestApp, user: UserId) -> SpendRow {
    ai_user_spend::month(&app.pool, user, this_month())
        .await
        .unwrap()
}

/// Both routes' answers to a provider that fails in `error`'s way once each.
async fn failing(app: &TestApp, token: &str, error: fn() -> PlanProviderError) -> [StatusCode; 2] {
    app.plan.answers.lock().unwrap().push_back(Err(error()));
    let shorts = post(app, token, None, &request()).await.status();
    app.plan.answers.lock().unwrap().push_back(Err(error()));
    let styling = plan::post(app, Some(token), &plan::request())
        .await
        .status();
    [shorts, styling]
}

/// Makes writes to `ai_user_spend` fail where `when` holds of the new row.
async fn break_writes(app: &TestApp, when: &str) {
    for statement in [
        "CREATE FUNCTION no_write() RETURNS trigger LANGUAGE plpgsql
         AS $$ BEGIN RAISE EXCEPTION 'no write'; END $$"
            .to_owned(),
        format!(
            "CREATE TRIGGER no_write BEFORE INSERT ON ai_user_spend
             FOR EACH ROW WHEN ({when}) EXECUTE FUNCTION no_write()"
        ),
    ] {
        sqlx::query(sqlx::AssertSqlSafe(statement))
            .execute(&app.pool)
            .await
            .unwrap();
    }
}

#[tokio::test]
async fn an_answered_call_leaves_its_tokens_and_its_cost_in_the_persons_month() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let (input, output) = (
        i64::from(FAKE_USAGE.input_tokens),
        i64::from(FAKE_USAGE.output_tokens),
    );
    answered(&app, &token, None, 1).await;
    let row = spend(&app, user).await;
    assert_eq!(
        (row.calls, row.input_tokens, row.output_tokens),
        (1, input, output)
    );
    assert_eq!(row.cached_tokens, i64::from(FAKE_USAGE.cached_input_tokens));
    // Its deposit taken back out: what the global ledger holds.
    assert_eq!(row.micro_usd, spent(&app, this_month()).await);

    let styled = plan::post(&app, Some(&token), &plan::request()).await;
    assert_eq!(styled.status(), StatusCode::OK);
    let row = spend(&app, user).await;
    assert_eq!(
        (row.calls, row.input_tokens, row.output_tokens),
        (2, 2 * input, 2 * output)
    );
    assert_eq!(row.micro_usd, spent(&app, this_month()).await);
}

#[tokio::test]
async fn a_call_that_timed_out_keeps_its_deposit() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    app.plan
        .answers
        .lock()
        .unwrap()
        .push_back(Err(PlanProviderError::Timeout));
    let response = post(&app, &token, None, &request()).await;
    assert_eq!(response.status(), StatusCode::GATEWAY_TIMEOUT);
    let (system, text) = app.plan.received.lock().unwrap()[0].clone();
    let worst = meter::deposit_usage(&system, &shorts_output_schema(), &text, 32_000);
    let cost = SpendCap::new(&plan_settings(5_000_000)).cost(worst);
    let row = spend(&app, user).await;
    assert_eq!((row.micro_usd, row.calls, row.input_tokens), (cost, 1, 0));
    assert!(cost > 32_000, "the output cap is in it: {cost}");
    assert_eq!(spent(&app, this_month()).await, 0);
}

#[tokio::test]
async fn a_refused_call_leaves_no_deposit() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let statuses = failing(&app, &token, || PlanProviderError::Unavailable).await;
    assert_eq!(statuses, [StatusCode::BAD_GATEWAY; 2]);
    let row = spend(&app, user).await;
    assert_eq!((row.micro_usd, row.calls), (0, 2));
}

#[tokio::test]
async fn a_withheld_answer_is_charged_and_its_deposit_taken_back_out() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let statuses = failing(&app, &token, || PlanProviderError::Blocked(FAKE_USAGE)).await;
    assert_eq!(statuses, [StatusCode::BAD_GATEWAY; 2]);
    let row = spend(&app, user).await;
    let input = i64::from(FAKE_USAGE.input_tokens);
    assert_eq!((row.calls, row.input_tokens), (2, 2 * input));
    // The provider billed both: the person's month holds what the global one does.
    assert_eq!(row.micro_usd, spent(&app, this_month()).await);
    assert!(row.micro_usd > 0);
}

#[tokio::test]
async fn a_deposit_that_could_not_be_written_takes_nothing_away_later() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    // The deposit's row carries a call; the charge's does not.
    break_writes(&app, "NEW.calls > 0").await;
    answered(&app, &token, None, 1).await;
    let row = spend(&app, user).await;
    assert_eq!(row.calls, 0);
    assert_eq!(row.micro_usd, spent(&app, this_month()).await);
}

#[tokio::test]
async fn a_ledger_that_cannot_be_written_fails_no_request() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    break_writes(&app, "TRUE").await;
    answered(&app, &token, None, 1).await;
    let styled = plan::post(&app, Some(&token), &plan::request()).await;
    assert_eq!(styled.status(), StatusCode::OK);
    let statuses = failing(&app, &token, || PlanProviderError::Unavailable).await;
    assert_eq!(statuses, [StatusCode::BAD_GATEWAY; 2]);
    assert_eq!(spend(&app, user).await, SpendRow::default());
}

/// `POST /plan`'s status and, when answered, its `plans_remaining`.
async fn style(app: &TestApp, token: &str) -> (StatusCode, Value) {
    let response = plan::post(app, Some(token), &plan::request()).await;
    let status = response.status();
    let body: Value = response.json().await.unwrap();
    (status, body)
}

/// A request of this month that brought `shorts` shorts.
async fn seed_included(app: &TestApp, user: UserId, shorts: i32) {
    sqlx::query(
        "INSERT INTO ai_asks (user_id, month, ask, what, shorts)
         VALUES ($1, $2, '\\x01'::bytea, '\\x02'::bytea, $3)",
    )
    .bind(user.get())
    .bind(this_month())
    .bind(shorts)
    .execute(&app.pool)
    .await
    .unwrap();
}

async fn seed_cost(app: &TestApp, user: UserId, micro_usd: i64) {
    sqlx::query(
        "INSERT INTO ai_user_spend (user_id, month, micro_usd) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, month) DO UPDATE SET micro_usd = EXCLUDED.micro_usd",
    )
    .bind(user.get())
    .bind(this_month())
    .bind(micro_usd)
    .execute(&app.pool)
    .await
    .unwrap();
}

#[tokio::test]
async fn the_styling_line_is_40_and_300_beyond_the_shorts_the_requests_brought() {
    meter::install(true);
    let app = TestApp::spawn().await;
    for (paid, base) in [(false, 40), (true, 300)] {
        for included in [0, 10] {
            let (user, token) = person(&app).await;
            if paid {
                make_creator(&app, user).await;
            }
            if included > 0 {
                seed_included(&app, user, included).await;
            }
            let last = base + included - 1;
            seed_plans(&app, user, this_month(), last).await;
            let (status, body) = style(&app, &token).await;
            assert_eq!(status, StatusCode::OK, "{paid} {included}");
            assert_eq!(body["plans_remaining"], Value::Null);
            let (status, body) = style(&app, &token).await;
            assert_eq!(status, StatusCode::TOO_MANY_REQUESTS, "{paid} {included}");
            assert_eq!(body["code"], "plan_quota");
        }
    }
}

#[tokio::test]
async fn the_money_stop_answers_each_route_with_its_own_quota_code() {
    meter::install(true);
    let app = TestApp::spawn().await;
    for (paid, stop) in [(false, 1_500_000), (true, 10_000_000)] {
        let (user, token) = person(&app).await;
        if paid {
            make_creator(&app, user).await;
        }
        seed_cost(&app, user, stop).await;
        let asked = calls_to_the_ai(&app);
        let shorts = post(&app, &token, None, &request()).await;
        assert_eq!(
            code(shorts).await,
            (StatusCode::TOO_MANY_REQUESTS, ApiErrorCode::ShortsQuota)
        );
        let styled = plan::post(&app, Some(&token), &plan::request()).await;
        assert_eq!(
            code(styled).await,
            (StatusCode::TOO_MANY_REQUESTS, ApiErrorCode::PlanQuota)
        );
        assert_eq!(calls_to_the_ai(&app), asked, "nothing asked past the stop");

        seed_cost(&app, user, stop - 1).await;
        assert_eq!(style(&app, &token).await.0, StatusCode::OK);
    }
}

#[tokio::test]
async fn a_read_that_fails_allows_the_call() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    seed_plans(&app, user, this_month(), 40).await;
    for statement in [
        "ALTER TABLE ai_asks RENAME COLUMN shorts TO gone",
        "ALTER TABLE ai_user_spend RENAME COLUMN micro_usd TO gone",
    ] {
        sqlx::query(statement).execute(&app.pool).await.unwrap();
    }
    assert_eq!(style(&app, &token).await.0, StatusCode::OK);
    answered(&app, &token, None, 1).await;
}

/// `GET /ai/usage` with a bearer (when given).
async fn usage(app: &TestApp, token: Option<&str>) -> Response {
    let mut request = app.client.get(format!("{}/ai/usage", app.base_url));
    if let Some(token) = token {
        request = request.bearer_auth(token);
    }
    request.send().await.unwrap()
}

async fn counters(app: &TestApp, token: &str) -> Value {
    let response = usage(app, Some(token)).await;
    assert_eq!(response.status(), StatusCode::OK);
    response.json().await.unwrap()
}

#[tokio::test]
async fn the_counters_need_a_sign_in_and_give_the_two_lines() {
    meter::install(true);
    let app = TestApp::spawn().await;
    assert_eq!(usage(&app, None).await.status(), StatusCode::UNAUTHORIZED);
    let (user, token) = person(&app).await;
    let line = |used: u32, limit: u32| json!({ "used": used, "limit": limit });
    assert_eq!(
        counters(&app, &token).await,
        json!({ "requests": line(0, 3), "styling": line(0, 40), "stopped": false })
    );
    // A request that brought 10 shorts, and 12 stylings: 2 are beyond them.
    seed_included(&app, user, 10).await;
    seed_plans(&app, user, this_month(), 12).await;
    assert_eq!(
        counters(&app, &token).await,
        json!({ "requests": line(1, 3), "styling": line(2, 40), "stopped": false })
    );
    seed_cost(&app, user, 1_500_000).await;
    assert_eq!(counters(&app, &token).await["stopped"], json!(true));

    make_creator(&app, user).await;
    assert_eq!(
        counters(&app, &token).await,
        json!({ "requests": line(1, 100), "styling": line(2, 300), "stopped": false })
    );
}

#[tokio::test]
async fn the_counters_route_holds_one_person_to_60_a_minute() {
    meter::install(true);
    assert_eq!(RouteGroup::AiUsage.limit().capacity, 60);
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let mut refused = 0;
    for _ in 0..66 {
        if usage(&app, Some(&token)).await.status() == StatusCode::TOO_MANY_REQUESTS {
            refused += 1;
        }
    }
    assert!(refused > 0, "no 429 in 66 requests");
}

/// 3 s of a 440 Hz tone, as `transcribe_route.rs` sends it.
const TONE: &[u8] = include_bytes!("fixtures/ogg/ffmpeg_tone_3s.ogg");
const HOUR_MS: i64 = 3_600_000;

/// `POST /transcribe` with the tone: a window of a long source, or a clip.
async fn hear(app: &TestApp, token: &str, window: Option<&str>) -> Response {
    let mut request = app
        .client
        .post(format!("{}/transcribe", app.base_url))
        .header("content-type", "audio/ogg")
        .bearer_auth(token)
        .body(TONE.to_vec());
    if let Some(window) = window {
        request = request.header("x-offcut-window", window);
    }
    request.send().await.unwrap()
}

async fn seed_audio(app: &TestApp, user: UserId, audio_ms: i64) {
    sqlx::query(
        "INSERT INTO ai_user_spend (user_id, month, audio_ms) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, month) DO UPDATE SET audio_ms = EXCLUDED.audio_ms",
    )
    .bind(user.get())
    .bind(this_month())
    .bind(audio_ms)
    .execute(&app.pool)
    .await
    .unwrap();
}

#[tokio::test]
async fn a_video_that_does_not_fit_in_the_hours_is_refused_at_its_first_window() {
    meter::install(true);
    let app = TestApp::spawn().await;
    for (paid, hours) in [(false, 5), (true, 50)] {
        let (user, token) = person(&app).await;
        if paid {
            make_creator(&app, user).await;
        }
        // Room for exactly 22 windows' steps of 80 s.
        let used = hours * HOUR_MS - 22 * 80_000;
        seed_audio(&app, user, used).await;
        let longer = hear(&app, &token, Some("0/23")).await;
        assert_eq!(
            code(longer).await,
            (StatusCode::TOO_MANY_REQUESTS, ApiErrorCode::AudioQuota),
            "{paid}"
        );
        assert_eq!(spend(&app, user).await.audio_ms, used, "nothing added");
        let fits = hear(&app, &token, Some("0/22")).await;
        assert_eq!(fits.status(), StatusCode::OK, "{paid}");
        // A later window of a video that passed is taken, over the line too.
        seed_audio(&app, user, hours * HOUR_MS + 1).await;
        let later = hear(&app, &token, Some("1/23")).await;
        assert_eq!(later.status(), StatusCode::OK, "{paid}");
    }
}

#[tokio::test]
async fn a_window_past_the_backstop_is_refused_and_a_clip_never_is() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    seed_audio(&app, user, 7 * HOUR_MS + 1).await;
    let window = hear(&app, &token, Some("1/34")).await;
    assert_eq!(
        code(window).await,
        (StatusCode::TOO_MANY_REQUESTS, ApiErrorCode::AudioQuota)
    );
    let clip = hear(&app, &token, None).await;
    assert_eq!(clip.status(), StatusCode::OK);
    // Counted by its own length.
    let added = spend(&app, user).await.audio_ms - (7 * HOUR_MS + 1);
    assert!((2_900..=3_100).contains(&added), "{added}");
}

#[tokio::test]
async fn a_window_counts_its_step_and_the_last_its_own_length() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    assert_eq!(
        hear(&app, &token, Some("0/2")).await.status(),
        StatusCode::OK
    );
    assert_eq!(spend(&app, user).await.audio_ms, 80_000);
    assert_eq!(
        hear(&app, &token, Some("1/2")).await.status(),
        StatusCode::OK
    );
    let last = spend(&app, user).await.audio_ms - 80_000;
    assert!((2_900..=3_100).contains(&last), "{last}");
}

#[tokio::test]
async fn a_database_error_transcribes_the_window() {
    meter::install(true);
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    sqlx::query("ALTER TABLE ai_user_spend RENAME COLUMN audio_ms TO gone")
        .execute(&app.pool)
        .await
        .unwrap();
    assert_eq!(
        hear(&app, &token, Some("0/34")).await.status(),
        StatusCode::OK
    );
}
