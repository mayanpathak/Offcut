#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! (V6.8) `POST /broll/search` (v6.8implementation §6.5, D-843, D-863, D-866,
//! D-881) with a stand-in for Pixabay on a local port: who may ask and how
//! often; what is asked, and that it is asked once a day; which addresses are
//! passed on; what Pixabay's own limit, its failures and a missing key answer;
//! and that neither the words nor the key are in any line of the log, at a
//! level louder than production's. No test asks Pixabay.
//!
//! The log's reader and the process's `Stock` are one for the whole binary, so
//! the cases take turns.

mod common;

use std::collections::{HashMap, VecDeque};
use std::io::Write;
use std::sync::{Arc, LazyLock, Mutex};

use axum::extract::{Query, State};
use axum::http::StatusCode as Status;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use common::TestApp;
use common::plan::person;
use offcut_api::broll::{Stock, install};
use offcut_api_types::{ApiError, ApiErrorCode, BrollSearchResponse};
use reqwest::StatusCode;
use serde_json::{Value, json};
use tokio::sync::{Mutex as Turn, MutexGuard};
use tracing_subscriber::fmt::MakeWriter;

const KEY: &str = "markerkeyvalue0123456789";
const WORD: &str = "markerwordvalue";
const CDN: &str = "https://cdn.pixabay.com/video";

#[derive(Clone, Default)]
struct Captured(Arc<Mutex<Vec<u8>>>);

impl Write for Captured {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> MakeWriter<'a> for Captured {
    type Writer = Captured;

    fn make_writer(&'a self) -> Captured {
        self.clone()
    }
}

static LOG: LazyLock<Captured> = LazyLock::new(|| {
    let log = Captured::default();
    tracing_subscriber::fmt()
        .json()
        .with_max_level(tracing::Level::TRACE)
        .with_writer(log.clone())
        .init();
    log
});
static TURN: Turn<()> = Turn::const_new(());

/// A status, and its `Retry-After`.
type Failure = (u16, Option<u32>);

/// What the stand-in was asked, and what it answers.
#[derive(Default)]
struct Pixabay {
    asked: Mutex<Vec<HashMap<String, String>>>,
    answer: Mutex<(u16, String)>,
    /// Answers that come before `answer`, each once.
    first: Mutex<VecDeque<Failure>>,
}

impl Pixabay {
    fn answers(&self, status: u16, body: impl Into<String>) {
        *self.answer.lock().unwrap() = (status, body.into());
    }

    /// Each of `failures` once, then a clip.
    fn fails_first(&self, failures: &[Failure]) {
        self.asked.lock().unwrap().clear();
        *self.first.lock().unwrap() = failures.iter().copied().collect();
        self.answers(200, hits(&[CDN]));
    }

    fn asked(&self) -> usize {
        self.asked.lock().unwrap().len()
    }
}

async fn searched(
    State(pixabay): State<Arc<Pixabay>>,
    Query(asked): Query<HashMap<String, String>>,
) -> Response {
    pixabay.asked.lock().unwrap().push(asked);
    let first = pixabay.first.lock().unwrap().pop_front();
    if let Some((status, retry_after)) = first {
        let status = Status::from_u16(status).unwrap();
        let after = retry_after.map(|seconds| [("retry-after", seconds.to_string())]);
        return match after {
            Some(after) => (status, after, "no").into_response(),
            None => (status, "no").into_response(),
        };
    }
    let (status, body) = pixabay.answer.lock().unwrap().clone();
    let status = Status::from_u16(status).unwrap();
    let elsewhere = [("location", "/elsewhere")];
    (status, elsewhere, body).into_response()
}

struct Case {
    app: TestApp,
    pixabay: Arc<Pixabay>,
    _turn: MutexGuard<'static, ()>,
}

/// The product's server over a stand-in that knows one clip.
async fn case() -> Case {
    let turn = TURN.lock().await;
    LazyLock::force(&LOG);
    let app = TestApp::spawn().await;
    let pixabay = Arc::new(Pixabay::default());
    pixabay.answers(200, hits(&[CDN]));
    let router = axum::Router::new()
        .route("/api/videos/", get(searched))
        .with_state(pixabay.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}/api/videos/", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, router).await.unwrap() });
    install(Some(Stock::new(KEY.to_owned(), url).ok().unwrap()));
    Case {
        app,
        pixabay,
        _turn: turn,
    }
}

/// An answer of Pixabay's with one clip at each of `hosts`.
fn hits(hosts: &[&str]) -> String {
    let file = |host: &str, side: u32| json!({ "url": format!("{host}/{side}.mp4"), "width": side * 16 / 9, "height": side, "size": side * 10_000, "thumbnail": format!("{CDN}/{side}.jpg") });
    let none = json!({ "url": "", "width": 0, "height": 0, "size": 0, "thumbnail": "" });
    let clips: Vec<Value> = hosts
        .iter()
        .zip(1..)
        .map(|(host, id)| json!({ "id": id, "type": "film", "duration": 9, "user": "x", "videos": { "large": none, "medium": file(host, 1080), "small": file(host, 720), "tiny": file(host, 360) } }))
        .collect();
    json!({ "total": 5, "totalHits": 5, "hits": clips }).to_string()
}

impl Case {
    async fn post(&self, token: Option<&str>, body: &Value) -> reqwest::Response {
        let url = format!("{}/broll/search", self.app.base_url);
        let mut request = self.app.client.post(url).json(body);
        if let Some(token) = token {
            request = request.bearer_auth(token);
        }
        request.send().await.unwrap()
    }

    async fn search(&self, token: &str, query: &str) -> reqwest::Response {
        self.post(Some(token), &json!({ "query": query })).await
    }
}

async fn code_of(response: reqwest::Response) -> ApiErrorCode {
    response.json::<ApiError>().await.unwrap().code
}

#[tokio::test]
async fn a_search_is_asked_as_agreed_once_a_day_and_for_everyone() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    let response = case.search(&token, "City  at Night").await;
    assert_eq!(response.status(), StatusCode::OK);
    let answer: BrollSearchResponse = response.json().await.unwrap();
    assert_eq!(answer.results.len(), 1);
    let clip = &answer.results[0];
    assert_eq!(
        (clip.width, clip.height, clip.duration_ms),
        (1920, 1080, 9_000)
    );
    assert_eq!(clip.video_url, format!("{CDN}/1080.mp4"));
    assert_eq!(clip.thumb_url, format!("{CDN}/360.jpg"));
    let asked = case.pixabay.asked.lock().unwrap()[0].clone();
    let wanted = [
        ("key", KEY),
        ("q", "city at night"),
        ("per_page", "30"),
        ("safesearch", "true"),
        ("video_type", "film"),
    ];
    assert_eq!(
        asked,
        wanted.map(|(k, v)| (k.to_owned(), v.to_owned())).into()
    );

    // The same words again, by anyone, are answered from what is kept; other words are not.
    let (_, other) = person(&case.app).await;
    let again = case.search(&other, "city at night").await;
    assert_eq!(again.json::<BrollSearchResponse>().await.unwrap(), answer);
    assert_eq!(case.pixabay.asked(), 1);
    assert_eq!(case.search(&other, "coffee").await.status(), StatusCode::OK);
    assert_eq!(case.pixabay.asked(), 2);
}

#[tokio::test]
async fn who_may_not_ask_and_what_may_not_be_asked() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    let unsigned = case.post(None, &json!({ "query": "city" })).await;
    assert_eq!(unsigned.status(), StatusCode::UNAUTHORIZED);
    for bad in [
        json!({ "query": "a".repeat(41) }),
        json!({ "query": "" }),
        json!({ "query": "city&per_page=200" }),
        json!({ "query": "city", "page": 2 }),
        json!({}),
    ] {
        let response = case.post(Some(&token), &bad).await;
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{bad}");
    }
    assert_eq!(case.pixabay.asked(), 0);
}

/// What `no_media_routes.rs` asks of the routes in `router.rs`' table (INV-4).
#[tokio::test]
async fn it_takes_no_media_and_no_large_body() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    let url = format!("{}/broll/search", case.app.base_url);
    for media in [
        "multipart/form-data; boundary=x",
        "application/octet-stream",
        "video/mp4",
        "audio/wav",
        "AUDIO/OGG; codecs=opus",
    ] {
        let request = case.app.client.post(&url).bearer_auth(&token);
        let response = request
            .header("content-type", media)
            .body("x")
            .send()
            .await
            .unwrap();
        assert_eq!(
            response.status(),
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "{media}"
        );
        assert_eq!(code_of(response).await, ApiErrorCode::UnsupportedMediaType);
    }
    for size in [1_024, 64 * 1_024] {
        let response = case.search(&token, &"a".repeat(size)).await;
        assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE, "{size}");
        assert_eq!(code_of(response).await, ApiErrorCode::PayloadTooLarge);
    }
    assert_eq!(case.pixabay.asked(), 0);
}

#[tokio::test]
async fn twenty_a_minute_for_each_person() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    for _ in 0..20 {
        assert_eq!(case.search(&token, "city").await.status(), StatusCode::OK);
    }
    let response = case.search(&token, "city").await;
    assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);
    assert!(response.headers().contains_key("retry-after"));
    assert_eq!(code_of(response).await, ApiErrorCode::RateLimited);
    let (_, other) = person(&case.app).await;
    assert_eq!(case.search(&other, "city").await.status(), StatusCode::OK);
    assert_eq!(case.pixabay.asked(), 1);
}

/// The day's 200 over the minute's 20 cannot be reached here in real time: the group's own numbers.
#[test]
fn two_hundred_a_day_for_each_person() {
    use offcut_api::rate_limit::{RateKey, RateLimiter, RouteGroup};
    use offcut_types::UserId;
    let group = RouteGroup::BrollSearchDay;
    let limiter = RateLimiter::new(10);
    let now = tokio::time::Instant::now();
    let key = RateKey::User(UserId::new(uuid::Uuid::nil()));
    for _ in 0..200 {
        assert!(limiter.check(group, key, now).is_ok());
    }
    assert!(limiter.check(group, key, now).is_err());
    assert_eq!(group.limit().window.as_secs(), 24 * 60 * 60);
}

#[tokio::test]
async fn an_address_of_another_host_is_never_passed_on() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    let hosts = [
        "https://evil.example",
        CDN,
        "https://cdn.pixabay.com.evil.example",
        "http://cdn.pixabay.com",
    ];
    case.pixabay.answers(200, hits(&hosts));
    let response = case.search(&token, "city").await;
    let body = response.text().await.unwrap();
    assert!(!body.contains("evil") && !body.contains("http:"), "{body}");
    let answer: BrollSearchResponse = serde_json::from_str(&body).unwrap();
    assert_eq!(answer.results.len(), 1);
}

#[tokio::test]
async fn after_too_many_nothing_is_asked_and_what_is_kept_still_answers() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    assert_eq!(case.search(&token, "city").await.status(), StatusCode::OK);
    case.pixabay
        .answers(429, "[ERROR 429] API rate limit exceeded");
    for _ in 0..2 {
        let response = case.search(&token, "coffee").await;
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    }
    case.pixabay.answers(200, hits(&[CDN]));
    let response = case.search(&token, "gym").await;
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(case.pixabay.asked(), 2, "asked no more after it said so");
    assert_eq!(case.search(&token, "city").await.status(), StatusCode::OK);
}

#[tokio::test]
async fn a_failure_of_pixabays_is_503_is_not_kept_and_is_followed_nowhere() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    for (status, body) in [
        (500, "down"),
        (400, "[ERROR 400] Invalid key"),
        (200, "<html>"),
        (302, ""),
    ] {
        case.pixabay.answers(status, body);
        let response = case.search(&token, "city").await;
        assert_eq!(
            response.status(),
            StatusCode::SERVICE_UNAVAILABLE,
            "{status}"
        );
        let text = response.text().await.unwrap();
        assert!(!text.contains("ERROR") && !text.contains(KEY), "{text}");
    }
    case.pixabay.answers(200, r#"{"hits":[]}"#);
    let response = case.search(&token, "city").await;
    assert_eq!(
        response
            .json::<BrollSearchResponse>()
            .await
            .unwrap()
            .results,
        vec![]
    );
}

/// D-888: what the person is told after Pixabay failed so, how often it was asked, and how
/// many seconds it took: a pause of 1 s and the 2 s more.
#[tokio::test]
async fn what_was_lost_is_asked_for_once_more_and_a_short_pause_is_waited_out() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    let found = StatusCode::OK;
    let nothing = StatusCode::SERVICE_UNAVAILABLE;
    let rows: [(&[Failure], _, _, _); 7] = [
        (&[(500, None)], found, 2, 0),
        (&[(503, None), (500, None)], nothing, 2, 0),
        (&[(400, None)], nothing, 1, 0),
        (&[(429, Some(1))], found, 2, 3),
        (&[(500, None), (429, Some(1))], found, 3, 3),
        (&[(429, Some(1)), (429, Some(1))], nothing, 2, 3),
        // Longer than a person is kept waiting: the last row, as the pause goes on.
        (&[(429, Some(11))], nothing, 1, 0),
    ];
    for (n, (failures, told, asked, waited)) in rows.into_iter().enumerate() {
        // The pause that the row before ended with.
        tokio::time::sleep(std::time::Duration::from_millis(1_050)).await;
        case.pixabay.fails_first(failures);
        let began = tokio::time::Instant::now();
        let response = case.search(&token, &format!("city {n}")).await;
        assert_eq!(response.status(), told, "{failures:?}");
        assert_eq!(case.pixabay.asked(), asked, "{failures:?}");
        assert!(began.elapsed().as_secs() >= waited, "{failures:?}");
        assert!(began.elapsed().as_secs() <= waited + 1, "{failures:?}");
    }
}

#[tokio::test]
async fn without_a_key_it_is_unavailable_to_the_signed_in_only() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    install(None);
    let response = case.search(&token, "city").await;
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    let unsigned = case.post(None, &json!({ "query": "city" })).await;
    assert_eq!(unsigned.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(case.pixabay.asked(), 0);
}

#[tokio::test]
async fn neither_the_words_nor_the_key_are_in_any_line_of_the_log() {
    let case = case().await;
    let (_, token) = person(&case.app).await;
    let query = format!("{WORD} city");
    assert_eq!(case.search(&token, &query).await.status(), StatusCode::OK);
    case.pixabay.answers(500, format!("{WORD} {KEY}"));
    let response = case.search(&token, &format!("{WORD} coffee")).await;
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    let response = case.search(&token, &format!("{WORD}&")).await;
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    // Nobody is there: the HTTP client's own error names the whole address.
    let nobody = Stock::new(KEY.to_owned(), "http://127.0.0.1:1/api/videos/".to_owned());
    install(nobody.ok());
    let response = case.search(&token, &query).await;
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);

    let log = String::from_utf8(LOG.0.lock().unwrap().clone()).unwrap();
    assert!(log.contains("stock search failed") && log.contains("\"stock search\""));
    assert!(!log.contains(KEY), "the key is in the log");
    assert!(
        !log.to_lowercase().contains(WORD),
        "the words are in the log"
    );
}
