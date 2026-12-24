//! V6.4: what the Director's tests share (`shorts_route.rs`, `ai_quota.rs`,
//! `log_redaction.rs`, by `#[path]`): a request, a model answer, the two
//! calls, and the month's grants.

// Each test binary uses a part of this.
#![allow(dead_code)]

use offcut_api_types::{ShortsRequest, ShortsSentence};
use offcut_types::{DurMs, SourceMs, UserId};
use time::Date;
use uuid::Uuid;

use crate::common::TestApp;

/// A source's client hash: 64 hex characters, `n` repeated.
pub fn hash(n: u8) -> String {
    format!("{n:02x}").repeat(32)
}

/// A 25-minute source's three sentences.
pub fn request() -> ShortsRequest {
    let sentence = |text: &str, start: u32, end: u32, pause: u32| ShortsSentence {
        text: text.to_owned(),
        start: SourceMs::new(start),
        end: SourceMs::new(end),
        energy_z: 0.4,
        pause_before: DurMs::new(pause),
    };
    ShortsRequest {
        duration: DurMs::new(1_500_000),
        sentences: vec![
            sentence("Here is the claim I make.", 1_000, 3_000, 0),
            sentence("And here is the proof of it.", 3_400, 6_000, 400),
            sentence("That is why it worked.", 6_500, 8_000, 500),
        ],
        want: 8,
        wish: None,
    }
}

/// A model answer of `count` shorts over the request's sentences.
pub fn answer(count: usize) -> String {
    let short = r#"{"title": "The claim and its proof", "style": "story", "why": "One point, made and proved.", "parts": [{"start": 0, "end": 2, "role": "hook"}, {"start": 2, "end": 3, "role": "payoff"}]}"#;
    format!("{{\"shorts\": [{}]}}", vec![short; count].join(", "))
}

/// `POST /shorts` with a bearer and a source header (when given).
pub async fn post_shorts(
    app: &TestApp,
    token: Option<&str>,
    source: Option<&str>,
    body: &impl serde::Serialize,
) -> reqwest::Response {
    let mut request = app
        .client
        .post(format!("{}/shorts", app.base_url))
        .json(body);
    if let Some(token) = token {
        request = request.bearer_auth(token);
    }
    if let Some(source) = source {
        request = request.header("x-offcut-source", source);
    }
    request.send().await.unwrap()
}

/// `POST /shorts/allowance` with a bearer (when given).
pub async fn allowance(
    app: &TestApp,
    token: Option<&str>,
    body: &serde_json::Value,
) -> reqwest::Response {
    let mut request = app
        .client
        .post(format!("{}/shorts/allowance", app.base_url))
        .json(body);
    if let Some(token) = token {
        request = request.bearer_auth(token);
    }
    request.send().await.unwrap()
}

/// The person's grants in `month`.
pub async fn grants(app: &TestApp, user: UserId, month: Date) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM ai_shorts_grants WHERE user_id = $1 AND month = $2")
        .bind(user.get())
        .bind(month)
        .fetch_one(&app.pool)
        .await
        .unwrap()
}

/// Gives the person `count` grants of other sources in `month`.
pub async fn seed_grants(app: &TestApp, user: UserId, month: Date, count: i64) {
    for _ in 0..count {
        sqlx::query(
            "INSERT INTO ai_shorts_grants (user_id, month, prefix_hash) VALUES ($1, $2, $3)",
        )
        .bind(user.get())
        .bind(month)
        .bind(Uuid::new_v4().as_bytes().to_vec())
        .execute(&app.pool)
        .await
        .unwrap();
    }
}
