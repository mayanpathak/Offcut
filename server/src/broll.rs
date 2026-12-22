//! (V6.8) The stock search by hand: `POST /broll/search` (v6.8implementation
//! §6.5, D-843, D-863, D-866, D-881; DC-52). A signed-in person's words go to
//! Pixabay through here, so its key never reaches a browser, and at most 12
//! clips come back, each with the one file the server chose for it.
//!
//! **What Pixabay asks of us** (TE-26): every answer is kept for 24 hours (the
//! cache), searches are made by people (two limits a person), and after "too
//! many" nothing is asked for as long as the refusal says, at most a minute
//! (AA-1).
//!
//! **What went wrong is tried again here** (D-888): an answer that was lost is
//! asked for once more at once, and a person whose search met a short pause
//! waits for its end instead of being told that there is nothing.
//!
//! **What is never written down:** the words, and the key. The key is part of
//! the address Pixabay is asked at, so neither that address nor an error of the
//! HTTP client, whose text holds it, is ever logged or returned: only the kind
//! of failure is. The cache knows an answer by a hash of its words.
//!
//! The key is the process's, read once at boot, so that neither `Config` nor
//! `AppState` gains a field (D-843). Without it the route answers 503.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, RwLock};
use std::time::Duration;

use axum::extract::{DefaultBodyLimit, FromRequest, FromRequestParts, Request, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router};
use offcut_api_types::{
    ApiError, ApiErrorCode, BROLL_MAX_RESULTS, BROLL_QUERY_CHARS, BrollSearchRequest,
    BrollSearchResponse, StockClip,
};
use serde::Deserialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use tokio::time::Instant;

use crate::auth::extract::AuthUser;
use crate::db::users;
use crate::error::{AppError, json_rejection};
use crate::rate_limit::{RateKey, RouteGroup, limit};
use crate::state::AppState;

/// The variable that holds Pixabay's key: optional. Its value is in no message.
pub const PIXABAY_API_KEY: &str = "PIXABAY_API_KEY";
/// Where videos are searched.
const SEARCH_URL: &str = "https://pixabay.com/api/videos/";
/// The only addresses a person's browser is given.
const FILES_AT: &str = "https://cdn.pixabay.com/";

/// One answer of Pixabay's has this long: it comes in under a second, or not at all.
const UPSTREAM_TIMEOUT: Duration = Duration::from_secs(5);
/// A search waits for a pause that ends within this; Pixabay's own is 10 s (D-888).
const WAIT_MOST: Duration = Duration::from_secs(10);
/// And this much longer: asked after exactly its 10 s, Pixabay refused again (read 2026-12-22).
const WAIT_MORE: Duration = Duration::from_secs(2);
/// Asked at most this often for one search: the first, one after a lost answer, one after a pause.
const MOST_TRIES: usize = 3;
/// After "too many", nothing is asked for as long as its `Retry-After` says,
/// at most this long, and this long when it says nothing that can be read (AA-1).
const PAUSE: Duration = Duration::from_mins(1);
/// How long an answer is kept, as Pixabay asks, and how many are.
const KEEP: Duration = Duration::from_hours(24);
const KEEP_MOST: usize = 500;

/// The file of a clip: at least this on its short side where there is one (D-866).
const SHORT_SIDE: u32 = 1_080;
/// And never larger than this; the page counts again, as the size is approximate.
const MOST_BYTES: u64 = 40_000_000;
/// A longer clip is refused when it is taken in (D-856), so it is not offered. Pixabay names whole
/// seconds: one it calls 120 may be a little over them (D-889).
const MOST_SECONDS: u32 = 119;
/// So is a version with a longer side than this.
const LONGEST_SIDE: u32 = 3_840;
/// Asked for this many, so that 12 are left when some cannot be offered (D-889).
const ASKED_FOR: usize = 30;

/// Why there are no clips. Holds no text of Pixabay's and no address.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Unavailable;

/// How one try failed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Failed {
    /// No answer in time, a broken connection, or a fault of Pixabay's own.
    Lost,
    /// "Too many": a pause has begun.
    TooMany,
    /// Asked again it would say the same.
    Refused,
}

/// Answers by a hash of their words. The oldest goes first.
#[derive(Default)]
struct Kept {
    answers: HashMap<[u8; 32], (Instant, Arc<Vec<StockClip>>)>,
    /// Nothing is asked before this.
    paused_until: Option<Instant>,
}

impl Kept {
    fn get(&self, key: &[u8; 32], now: Instant) -> Option<Arc<Vec<StockClip>>> {
        let (since, clips) = self.answers.get(key)?;
        (now.saturating_duration_since(*since) < KEEP).then(|| clips.clone())
    }

    fn put(&mut self, key: [u8; 32], clips: Arc<Vec<StockClip>>, now: Instant) {
        self.answers
            .retain(|_, (since, _)| now.saturating_duration_since(*since) < KEEP);
        if self.answers.len() >= KEEP_MOST && !self.answers.contains_key(&key) {
            let oldest = self.answers.iter().min_by_key(|(_, (since, _))| *since);
            if let Some(oldest) = oldest.map(|(key, _)| *key) {
                self.answers.remove(&oldest);
            }
        }
        self.answers.insert(key, (now, clips));
    }

    /// How long nothing may be asked yet; zero: it may.
    fn pause_left(&self, now: Instant) -> Duration {
        self.paused_until
            .map_or(Duration::ZERO, |until| until.saturating_duration_since(now))
    }

    /// "Too many" came at `now`: nothing is asked for `pause`.
    fn refused(&mut self, now: Instant, pause: Duration) {
        self.paused_until = Some(now + pause);
    }
}

/// How long a refusal asks for (AA-1): its `Retry-After` in whole seconds, at
/// most [`PAUSE`]; [`PAUSE`] when it has none, or one that is not a number.
fn pause_of(headers: &HeaderMap) -> Duration {
    let said = headers
        .get(header::RETRY_AFTER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.trim().parse::<u64>().ok());
    said.map_or(PAUSE, |seconds| Duration::from_secs(seconds).min(PAUSE))
}

/// Pixabay, as this process asks it. It has no `Debug`: it holds the key.
pub struct Stock {
    client: reqwest::Client,
    url: String,
    key: String,
    kept: Mutex<Kept>,
}

impl Stock {
    /// `url` is Pixabay's, or a test's own server.
    pub fn new(key: String, url: String) -> Result<Stock, Unavailable> {
        let client = reqwest::Client::builder()
            .timeout(UPSTREAM_TIMEOUT)
            // A redirect would carry the key to wherever it points.
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| Unavailable)?;
        Ok(Stock {
            client,
            url,
            key,
            kept: Mutex::default(),
        })
    }

    /// At most 12 clips for `words`, from what is kept, or else from Pixabay.
    async fn search(&self, words: &str) -> Result<Arc<Vec<StockClip>>, Unavailable> {
        let key: [u8; 32] = Sha256::digest(words.as_bytes()).into();
        if let Some(clips) = self.kept().get(&key, Instant::now()) {
            return Ok(clips);
        }
        let (mut lost, mut waited) = (false, false);
        for _ in 0..MOST_TRIES {
            let pause = self.pause_left();
            if !pause.is_zero() {
                if waited || pause > WAIT_MOST {
                    return Err(Unavailable);
                }
                waited = true;
                tokio::time::sleep(pause + WAIT_MORE).await;
                // Another's search was refused meanwhile: not a second wait.
                if !self.pause_left().is_zero() {
                    return Err(Unavailable);
                }
            }
            match self.ask(words).await {
                Ok(clips) => {
                    let clips = Arc::new(clips);
                    self.kept().put(key, clips.clone(), Instant::now());
                    return Ok(clips);
                }
                Err(Failed::Lost) if !lost => lost = true,
                Err(Failed::TooMany) => {}
                Err(Failed::Lost | Failed::Refused) => return Err(Unavailable),
            }
        }
        Err(Unavailable)
    }

    fn pause_left(&self) -> Duration {
        self.kept().pause_left(Instant::now())
    }

    /// One search at Pixabay.
    async fn ask(&self, words: &str) -> Result<Vec<StockClip>, Failed> {
        let most = ASKED_FOR.to_string();
        let sent = self
            .client
            .get(&self.url)
            .query(&[
                ("key", self.key.as_str()),
                ("q", words),
                ("per_page", most.as_str()),
                // D-881: nothing for adults only.
                ("safesearch", "true"),
                // D-887 (QT3): filmed clips; no drawings, signs or green screens' figures.
                ("video_type", "film"),
            ])
            .send()
            .await;
        let response = sent.map_err(|error| failed(kind_of(&error), 0, Failed::Lost))?;
        let status = response.status();
        if status == StatusCode::TOO_MANY_REQUESTS {
            let pause = pause_of(response.headers());
            self.kept().refused(Instant::now(), pause);
            return Err(failed("refused", status.as_u16(), Failed::TooMany));
        }
        if !status.is_success() {
            // The body is dropped unread: it is plain text, and may quote what was asked.
            let how = if status.is_server_error() {
                Failed::Lost
            } else {
                Failed::Refused
            };
            return Err(failed("refused", status.as_u16(), how));
        }
        let body = response.bytes().await;
        let body = body.map_err(|error| failed(kind_of(&error), status.as_u16(), Failed::Lost))?;
        clips_of(&body).ok_or_else(|| failed("parse", status.as_u16(), Failed::Refused))
    }

    fn kept(&self) -> MutexGuard<'_, Kept> {
        // A poisoned lock is still used: nothing is half-written in it.
        self.kept.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// The kind alone: the error's own text holds the address, and the key with it.
fn kind_of(error: &reqwest::Error) -> &'static str {
    if error.is_timeout() {
        "timeout"
    } else {
        "network"
    }
}

fn failed(kind: &'static str, status: u16, how: Failed) -> Failed {
    tracing::warn!(kind, status, "stock search failed");
    how
}

/// The part of Pixabay's answer that is used; everything else is ignored.
#[derive(Deserialize)]
struct Answer {
    hits: Vec<Value>,
}

#[derive(Deserialize)]
struct Hit {
    id: u32,
    duration: u32,
    videos: Sizes,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct Sizes {
    large: File,
    medium: File,
    small: File,
    tiny: File,
}

/// One version of a clip. A version that is missing has an empty address and the size 0.
#[derive(Default, Deserialize)]
#[serde(default)]
struct File {
    url: String,
    width: u32,
    height: u32,
    size: u64,
    thumbnail: String,
}

impl File {
    fn short_side(&self) -> u32 {
        self.width.min(self.height)
    }

    fn fits(&self) -> bool {
        self.url.starts_with(FILES_AT)
            && self.short_side() > 0
            && self.width.max(self.height) <= LONGEST_SIDE
            && (1..=MOST_BYTES).contains(&self.size)
    }
}

/// Pixabay's answer as clips. One that cannot be offered is left out; `None`: this is not an answer.
fn clips_of(body: &[u8]) -> Option<Vec<StockClip>> {
    let answer: Answer = serde_json::from_slice(body).ok()?;
    let clips = answer.hits.into_iter().filter_map(|hit| {
        let hit: Hit = serde_json::from_value(hit).ok()?;
        clip_of(&hit)
    });
    Some(clips.take(BROLL_MAX_RESULTS).collect())
}

/// D-866: the smallest version with 1080 px on its short side; without one, the largest below it.
fn clip_of(hit: &Hit) -> Option<StockClip> {
    if hit.duration == 0 || hit.duration > MOST_SECONDS {
        return None;
    }
    let Sizes {
        large,
        medium,
        small,
        tiny,
    } = &hit.videos;
    let sizes = || [tiny, small, medium, large].into_iter();
    let usable = || sizes().filter(|file| file.fits());
    let file = usable()
        .filter(|file| file.short_side() >= SHORT_SIDE)
        .min_by_key(|file| file.short_side())
        .or_else(|| usable().max_by_key(|file| file.short_side()))?;
    // The smallest picture: it is shown small.
    let thumb = sizes()
        .map(|file| &file.thumbnail)
        .find(|thumb| thumb.starts_with(FILES_AT))?;
    Some(StockClip {
        id: hit.id,
        duration_ms: hit.duration * 1_000,
        width: file.width,
        height: file.height,
        bytes: u32::try_from(file.size).ok()?,
        thumb_url: thumb.clone(),
        video_url: file.url.clone(),
    })
}

static STOCK: RwLock<Option<Arc<Stock>>> = RwLock::new(None);

/// Sets who is asked; `None`: nobody, and the route answers 503.
pub fn install(stock: Option<Stock>) {
    *STOCK.write().unwrap_or_else(PoisonError::into_inner) = stock.map(Arc::new);
}

/// At boot: Pixabay with the key of the environment. Without one, or with an empty one, nobody.
pub fn install_from(get: impl Fn(&str) -> Option<String>) {
    let key = get(PIXABAY_API_KEY).map(|key| key.trim().to_owned());
    let key = key.filter(|key| !key.is_empty());
    install(key.and_then(|key| Stock::new(key, SEARCH_URL.to_owned()).ok()));
}

fn installed() -> Option<Arc<Stock>> {
    STOCK.read().unwrap_or_else(PoisonError::into_inner).clone()
}

/// The words as they are asked and kept: one space between two, in lower case.
/// `None`: more than 40 characters, or one that has no place in a search.
fn words_of(query: &str) -> Option<String> {
    let words = query.replace('\u{2019}', "'").to_lowercase();
    let words = words.split_whitespace().collect::<Vec<_>>().join(" ");
    // The signs of India's scripts are no letters of their own, and no word is written without them.
    let allowed =
        |c: char| c.is_alphanumeric() || matches!(c, ' ' | '-' | '\'' | '\u{0900}'..='\u{0D7F}');
    let good = words.chars().count() <= BROLL_QUERY_CHARS
        && words.chars().all(allowed)
        && words.chars().any(char::is_alphanumeric);
    good.then_some(words)
}

/// What the route answers when it has no clips to give.
pub enum SearchError {
    App(AppError),
    /// No key, Pixabay is down, or it said "too many": 503.
    Unavailable,
}

impl<E: Into<AppError>> From<E> for SearchError {
    fn from(error: E) -> Self {
        Self::App(error.into())
    }
}

impl IntoResponse for SearchError {
    fn into_response(self) -> Response {
        match self {
            Self::App(error) => error.into_response(),
            Self::Unavailable => {
                let body = ApiError {
                    code: ApiErrorCode::Internal,
                    retry_after_secs: None,
                };
                (StatusCode::SERVICE_UNAVAILABLE, Json(body)).into_response()
            }
        }
    }
}

/// The largest body the route reads (§6.5).
const MOST_BODY: usize = 1_024;

/// The route, for `router.rs`' table.
pub fn routes() -> Router<AppState> {
    let limited = post(search).layer(DefaultBodyLimit::max(MOST_BODY));
    Router::new().route("/broll/search", limited)
}

async fn search(
    State(state): State<AppState>,
    request: Request,
) -> Result<Json<BrollSearchResponse>, SearchError> {
    let (mut parts, body) = request.into_parts();
    let auth = AuthUser::from_request_parts(&mut parts, &state).await?;
    let stock = installed().ok_or(SearchError::Unavailable)?;
    for group in [RouteGroup::BrollSearchMinute, RouteGroup::BrollSearchDay] {
        limit(&state, group, RateKey::User(auth.user))?;
    }
    let request = Request::from_parts(parts, body);
    let Json(body) = Json::<BrollSearchRequest>::from_request(request, &state)
        .await
        .map_err(json_rejection)?;
    let words = words_of(&body.query).ok_or(AppError::BadRequest)?;
    if !users::exists(&state.db, auth.user).await? {
        return Err(AppError::Unauthorized.into());
    }
    let clips = stock
        .search(&words)
        .await
        .map_err(|Unavailable| SearchError::Unavailable)?;
    tracing::info!(clips = clips.len(), "stock search");
    Ok(Json(BrollSearchResponse {
        results: clips.to_vec(),
    }))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn file(width: u32, height: u32, size: u64, name: &str) -> Value {
        json!({ "url": format!("{FILES_AT}{name}.mp4"), "width": width, "height": height, "size": size, "thumbnail": format!("{FILES_AT}{name}.jpg") })
    }

    fn missing() -> Value {
        json!({ "url": "", "width": 0, "height": 0, "size": 0, "thumbnail": "" })
    }

    fn hit(large: Value, medium: Value, small: Value, tiny: Value) -> Value {
        json!({ "id": 7, "duration": 12, "tags": "x", "videos": { "large": large, "medium": medium, "small": small, "tiny": tiny } })
    }

    fn one(hit: Value) -> Option<StockClip> {
        clips_of(json!({ "total": 1, "hits": [hit] }).to_string().as_bytes())?.pop()
    }

    #[test]
    fn the_words_that_may_be_asked() {
        for (said, asked) in [
            ("City  at night ", "city at night"),
            ("rock-n-roll", "rock-n-roll"),
            ("chef\u{2019}s knife", "chef's knife"),
            ("café 24", "café 24"),
            ("रात में शहर", "रात में शहर"),
        ] {
            assert_eq!(words_of(said).as_deref(), Some(asked), "{said}");
        }
        let forty = "a".repeat(40);
        assert_eq!(words_of(&forty), Some(forty));
        for bad in [
            "",
            "  ",
            "-'",
            "a&key=b",
            "a,b",
            "a\u{0}b",
            "http://x",
            &"a".repeat(41),
        ] {
            assert_eq!(words_of(bad), None, "{bad}");
        }
    }

    #[test]
    fn the_smallest_file_of_1080_px_and_at_most_40_mb_else_the_next_smaller() {
        let small = || file(1280, 720, 5_000_000, "small");
        let tiny = || file(640, 360, 1_000_000, "tiny");
        let chosen = |large, medium| one(hit(large, medium, small(), tiny())).unwrap();

        let both = chosen(
            file(3840, 2160, 39_000_000, "large"),
            file(1920, 1080, 12_000_000, "medium"),
        );
        assert_eq!(both.video_url, format!("{FILES_AT}medium.mp4"));
        assert_eq!(
            (both.width, both.height, both.bytes),
            (1920, 1080, 12_000_000)
        );
        assert_eq!((both.id, both.duration_ms), (7, 12_000));
        assert_eq!(both.thumb_url, format!("{FILES_AT}tiny.jpg"));

        // A `large` that is not there has the size 0: it is not the smallest file.
        let no_large = chosen(missing(), file(1080, 1920, 12_000_000, "medium"));
        assert_eq!(no_large.video_url, format!("{FILES_AT}medium.mp4"));
        // An old video's `medium` is 720p: its `large` is the first of 1080 px.
        let old = chosen(
            file(1920, 1080, 30_000_000, "large"),
            file(1280, 720, 9_000_000, "medium"),
        );
        assert_eq!(old.video_url, format!("{FILES_AT}large.mp4"));
        // Wider than 4K, which is refused when it is taken in: the next smaller.
        let wide = chosen(
            file(4096, 2160, 30_000_000, "large"),
            file(1280, 720, 9_000_000, "medium"),
        );
        assert_eq!(wide.video_url, format!("{FILES_AT}medium.mp4"));
        // Too heavy at 1080 px: the next smaller.
        let heavy = chosen(
            file(3840, 2160, 90_000_000, "large"),
            file(1920, 1080, 40_000_001, "medium"),
        );
        assert_eq!(heavy.video_url, format!("{FILES_AT}small.mp4"));
    }

    #[test]
    fn what_cannot_be_offered_is_left_out() {
        let good = || file(1920, 1080, 9, "a");
        let at = |url: &str| json!({ "url": url, "width": 1920, "height": 1080, "size": 9, "thumbnail": format!("{FILES_AT}t.jpg") });
        for wrong in [
            "https://cdn.pixabay.com.evil.example/a.mp4",
            "http://cdn.pixabay.com/a.mp4",
            "https://cdn.pixabay.com@evil.example/a.mp4",
            "https://player.vimeo.com/a.mp4",
        ] {
            assert!(
                one(hit(missing(), at(wrong), missing(), missing())).is_none(),
                "{wrong}"
            );
        }
        let mut no_thumb = good();
        no_thumb["thumbnail"] = json!("https://evil.example/t.jpg");
        assert!(one(hit(missing(), no_thumb, missing(), missing())).is_none());
        for duration in [json!(0), json!(120), json!("12"), Value::Null] {
            let mut long = hit(missing(), good(), missing(), missing());
            long["duration"] = duration;
            assert!(one(long).is_none());
        }
        // One bad clip does not cost the others, and there are 12 at most.
        let mut hits = vec![json!({ "id": "x" })];
        hits.extend((0..20).map(|_| hit(missing(), good(), missing(), missing())));
        let clips = clips_of(json!({ "hits": hits }).to_string().as_bytes()).unwrap();
        assert_eq!(clips.len(), 12);
        for not_an_answer in ["[ERROR 400] \"q\" is too long", "{}", ""] {
            assert!(clips_of(not_an_answer.as_bytes()).is_none());
        }
        assert_eq!(clips_of(br#"{"hits":[]}"#), Some(vec![]));
    }

    #[tokio::test(start_paused = true)]
    async fn an_answer_is_kept_for_a_day_and_at_most_500_are() {
        let mut kept = Kept::default();
        let start = Instant::now();
        let key = |n: usize| -> [u8; 32] { Sha256::digest(n.to_string()).into() };
        for n in 0..=KEEP_MOST {
            let later = Duration::from_secs(u64::try_from(n).unwrap());
            kept.put(key(n), Arc::default(), start + later);
        }
        assert_eq!(kept.answers.len(), KEEP_MOST);
        assert!(kept.get(&key(0), start).is_none(), "the oldest went");
        assert!(kept.get(&key(1), start).is_some());
        let nearly = start + KEEP;
        assert!(kept.get(&key(1), nearly).is_some());
        assert!(kept.get(&key(1), nearly + Duration::from_secs(1)).is_none());
        kept.put(key(0), Arc::default(), nearly + KEEP);
        assert_eq!(kept.answers.len(), 1, "what is too old goes");
    }

    fn refusal(retry_after: Option<&str>) -> HeaderMap {
        let mut headers = HeaderMap::new();
        if let Some(value) = retry_after {
            headers.insert(header::RETRY_AFTER, value.parse().unwrap());
        }
        headers
    }

    #[tokio::test(start_paused = true)]
    async fn after_too_many_the_pause_is_as_long_as_it_says_at_most_a_minute() {
        let second = Duration::from_secs(1);
        let cases = [
            (Some("10"), 10 * second),
            (Some(" 3 "), 3 * second),
            (Some("60"), PAUSE),
            (Some("3600"), PAUSE),
            (None, PAUSE),
            (Some("soon"), PAUSE),
            (Some("Wed, 21 Oct 2026 07:28:00 GMT"), PAUSE),
            (Some("-5"), PAUSE),
        ];
        for (said, pause) in cases {
            let mut kept = Kept::default();
            let start = Instant::now();
            assert!(kept.pause_left(start).is_zero());
            kept.refused(start, pause_of(&refusal(said)));
            assert_eq!(kept.pause_left(start), pause, "{said:?}");
            tokio::time::advance(pause - Duration::from_millis(1)).await;
            assert!(
                !kept.pause_left(Instant::now()).is_zero(),
                "{said:?}: still paused"
            );
            tokio::time::advance(Duration::from_millis(1)).await;
            assert!(
                kept.pause_left(Instant::now()).is_zero(),
                "{said:?}: asks again"
            );
        }
        let mut kept = Kept::default();
        kept.refused(Instant::now(), pause_of(&refusal(Some("0"))));
        assert!(
            kept.pause_left(Instant::now()).is_zero(),
            "0 s: no pause at all"
        );
    }

    #[test]
    fn without_a_key_nobody_is_asked() {
        for none in [None, Some(""), Some("  ")] {
            install_from(|name| {
                assert_eq!(name, "PIXABAY_API_KEY");
                none.map(str::to_owned)
            });
            assert!(installed().is_none());
        }
    }
}
