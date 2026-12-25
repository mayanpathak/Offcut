//! The meter (V6.9 D-911, DC-65): the limits of one person's month. With
//! `AI_METER_ENABLED` unset every quota, answer and log line of the server is
//! as before, byte for byte.
//!
//! The value is the process's, set once at boot, as `link_limits` sets its own.

use std::sync::OnceLock;

use axum::http::HeaderMap;
use offcut_types::{CLOUD_OVERLAP_S, CLOUD_WINDOW_S, Plan, UserId};
use sha2::{Digest as _, Sha256};
use sqlx::PgPool;
use time::{Date, OffsetDateTime};

use crate::config::ConfigError;
use crate::db::ai_asks::{self, AskRow};
use crate::db::ai_usage::month_of;
use crate::db::ai_user_spend;
use crate::entitlement::issue::plan_now;
use crate::error::{AppError, db_error_kind};
use crate::plan::provider::{ProviderRequest, Usage};
use crate::plan::shorts_route::hash_of;
use crate::plan::spend::SpendCap;
use crate::state::AppState;

/// The variable's name: optional, `true` or `false`.
pub const AI_METER_ENABLED: &str = "AI_METER_ENABLED";
/// The page's id of one request (D-912): 64 lower-case hex characters.
pub const ASK_HEADER: &str = "x-offcut-ask";

/// Requests for shorts a month: Free, paid (D-914).
pub const REQUESTS: (i64, i64) = (3, 100);
/// The most shorts one request brings (D-915).
pub const ASK_SHORTS_MAX: i32 = 10;

/// Stylings a month beyond the shorts the requests brought: Free, paid (D-915).
pub const STYLING_BASE: (i64, i64) = (40, 300);
/// A person's money stop for a month, in micro-dollars: Free, paid (D-951;
/// the founder's values at CP 1, O-6: Free $1.50, paid $10, not the plan's
/// $20).
pub const SPEND_STOP_MICRO_USD: (i64, i64) = (1_500_000, 10_000_000);
/// Hours of video transcribed a month: Free (an assumption, asked at CP 1),
/// paid (D-917).
pub const AUDIO_HOURS: (i64, i64) = (5, 50);
/// How far over the line a later window is still taken: the backstop for a
/// page that skips the first window (D-917).
pub const AUDIO_GRACE_MS: i64 = 7_200_000;
/// What a window of a long source adds to its video's time, the last one
/// apart: the step from one window to the next.
const WINDOW_STEP_MS: i64 = (CLOUD_WINDOW_S - CLOUD_OVERLAP_S) as i64 * 1_000;
/// A call's output cap, for `/plan` and for `/shorts`: the numbers of
/// `deepseek.rs` (`MAX_TOKENS`, `SHORTS_MAX_TOKENS`), which a frozen test pins.
pub const OUT_CAP_TOKENS: (u32, u32) = (8_000, 32_000);
/// The bytes of text a deposit counts as one input token, times ten: 2.7.
/// TE-69 (P432) read 2.79 to 2.80 bytes a token on `/shorts` requests of 45
/// and 90 minutes (3.02 to 3.06 at 10 minutes, 2.96 to 3.45 on `/plan`), so
/// the planned 2.9 would have left a long request's deposit under its real
/// input. Set under the lowest reading: a deposit is never less than the call.
pub const DEPOSIT_BYTES_PER_TOKEN_X10: u32 = 27;

/// The plan's half of a (Free, paid) pair.
pub(crate) fn of_plan<T>(plan: Plan, (free, paid): (T, T)) -> T {
    match plan {
        Plan::Free => free,
        Plan::Creator => paid,
    }
}

static ENABLED: OnceLock<bool> = OnceLock::new();

/// Sets the process's value, at boot; the first line of an on-state test. Only
/// the first call counts.
pub fn install(on: bool) {
    let _ = ENABLED.set(on);
}

/// Whether the meter is on; `false` until `install`.
pub fn enabled() -> bool {
    ENABLED.get().copied().unwrap_or(false)
}

/// The setting: unset, empty or `false` is off, `true` is on, and anything
/// else stops the boot with the variable's name.
pub fn enabled_from(value: Option<&str>) -> Result<bool, ConfigError> {
    match value {
        None | Some("" | "false") => Ok(false),
        Some("true") => Ok(true),
        Some(_) => Err(ConfigError::Malformed(AI_METER_ENABLED)),
    }
}

/// A month's requests as they stand for one id.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Asks {
    /// Requests counted this month.
    pub used: i64,
    /// This id's row, if it has one.
    pub this: Option<AskSeen>,
    /// The shorts this month's requests brought (D-915).
    pub included: i64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AskSeen {
    pub calls: i32,
    /// Whether it was made for what is asked now.
    pub same: bool,
}

/// Whether a request may be answered.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Allowed {
    Yes,
    Quota,
    /// The id with another request: 400 (D-913).
    Reused,
}

fn asks_of(rows: &[AskRow], ask: &[u8; 32], what: &[u8; 32]) -> Asks {
    Asks {
        used: rows.iter().map(|row| ai_asks::counted(row.calls)).sum(),
        this: rows.iter().find(|row| row.ask == ask).map(|row| AskSeen {
            calls: row.calls,
            same: row.what == what,
        }),
        included: rows.iter().map(|row| i64::from(row.shorts)).sum(),
    }
}

pub async fn asks(
    pool: &PgPool,
    user: UserId,
    month: Date,
    ask: &[u8; 32],
    what: &[u8; 32],
) -> Result<Asks, sqlx::Error> {
    let rows = ai_asks::month(pool, user, month).await?;
    Ok(asks_of(&rows, ask, what))
}

/// The id's first repeat is free; anything else needs a request left (D-913).
pub fn allows_ask(plan: Plan, asks: &Asks) -> Allowed {
    let left = asks.used < of_plan(plan, REQUESTS);
    match asks.this {
        Some(seen) if !seen.same => Allowed::Reused,
        Some(seen) if seen.calls == 1 => Allowed::Yes,
        Some(_) | None if left => Allowed::Yes,
        Some(_) | None => Allowed::Quota,
    }
}

/// How the count of an answered request came out.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Counted {
    New,
    Repeat,
    /// None was left, or the id holds another request: the answer is withheld.
    Refused,
    /// The account is gone.
    Gone,
}

/// Counts an answered request in one transaction: the person's row locked, the
/// month read again (`what` compared again too), then the row written.
pub async fn count_ask(
    pool: &PgPool,
    user: UserId,
    month: Date,
    ask: &[u8; 32],
    what: &[u8; 32],
    shorts: i32,
    plan: Plan,
) -> Result<Counted, sqlx::Error> {
    let mut tx = pool.begin().await?;
    if !ai_asks::lock_person(&mut *tx, user).await? {
        return Ok(Counted::Gone);
    }
    let asks = asks_of(&ai_asks::month(&mut *tx, user, month).await?, ask, what);
    if allows_ask(plan, &asks) != Allowed::Yes {
        return Ok(Counted::Refused);
    }
    ai_asks::add(&mut *tx, user, month, ask, what, shorts).await?;
    tx.commit().await?;
    Ok(if asks.this.is_some() {
        Counted::Repeat
    } else {
        Counted::New
    })
}

/// The id a request came under, or one of the server's own without a header,
/// so that such a call always counts.
pub fn ask_of(headers: &HeaderMap) -> Result<[u8; 32], AppError> {
    let Some(value) = headers.get(ASK_HEADER) else {
        let mut ask = [0u8; 32];
        getrandom::fill(&mut ask).map_err(|_| AppError::Internal)?;
        return Ok(ask);
    };
    let text = value.to_str().map_err(|_| AppError::BadRequest)?;
    hash_of(text).map_err(|_| AppError::BadRequest)
}

/// One `/shorts` call as the meter sees it.
pub struct Asking {
    pub ask: [u8; 32],
    /// SHA-256 of the person, the source header and the body as the server
    /// writes it again.
    pub what: [u8; 32],
}

impl Asking {
    pub fn new(
        user: UserId,
        ask: [u8; 32],
        source: &[u8; 32],
        body: &impl serde::Serialize,
    ) -> Result<Asking, AppError> {
        let body = serde_json::to_vec(body).map_err(|_| AppError::Internal)?;
        let mut hasher = Sha256::new();
        hasher.update(user.get().as_bytes());
        hasher.update(source);
        hasher.update(&body);
        let what = hasher.finalize().into();
        Ok(Asking { ask, what })
    }
}

/// Whether a window `(index, total)` may be transcribed after `used_ms` of
/// video this month (D-917): the first only if the whole video fits, any one
/// only while the month is within the backstop.
pub fn allows_audio(plan: Plan, used_ms: i64, window: (u32, u32)) -> bool {
    let line = of_plan(plan, AUDIO_HOURS) * 3_600_000;
    let (index, total) = window;
    let whole = i64::from(total) * WINDOW_STEP_MS;
    used_ms <= line.saturating_add(AUDIO_GRACE_MS)
        && (index > 0 || used_ms.saturating_add(whole) <= line)
}

/// The video time one transcribed request adds: a window the step to the next,
/// the last one and a single clip their own length.
pub fn video_ms(window: Option<(u32, u32)>, duration_ms: u32) -> i64 {
    match window {
        Some((index, total)) if index.saturating_add(1) < total => WINDOW_STEP_MS,
        Some(_) | None => i64::from(duration_ms),
    }
}

/// Before a window's sound is read. A read that fails is logged and the window
/// is taken.
pub async fn may_hear(state: &AppState, user: UserId, window: (u32, u32)) -> bool {
    let pool = &state.db;
    let now = OffsetDateTime::now_utc();
    let Ok(plan) = plan_now(pool, user, now).await else {
        tracing::warn!(step = "audio_plan", "meter");
        return true;
    };
    match ai_user_spend::month(pool, user, month_of(now)).await {
        Ok(row) => allows_audio(plan, row.audio_ms, window),
        Err(error) => {
            failed("audio_read", &error);
            true
        }
    }
}

/// A transcribed request's video time added to the person's month, best effort.
pub async fn heard(state: &AppState, user: UserId, video_ms: i64) {
    let month = month_of(OffsetDateTime::now_utc());
    if let Err(error) = ai_user_spend::add_audio(&state.db, user, month, video_ms).await {
        failed("audio_add", &error);
    }
}

/// The most a call can use (D-951): its input by the length of the system
/// text, the schema as compact JSON and the user text, and its output cap.
pub fn deposit_usage(system: &str, schema: &serde_json::Value, user: &str, out_cap: u32) -> Usage {
    let bytes = system.len() + schema.to_string().len() + user.len();
    let tokens = (u64::try_from(bytes).unwrap_or(u64::MAX))
        .saturating_mul(10)
        .div_ceil(u64::from(DEPOSIT_BYTES_PER_TOKEN_X10));
    Usage {
        input_tokens: u32::try_from(tokens).unwrap_or(u32::MAX),
        cached_input_tokens: 0,
        output_tokens: out_cap,
    }
}

/// Before a provider call (D-918): its worst cost written to the person's
/// month. What was written: 0 with the meter off, or when the write failed.
pub async fn deposit(
    cap: &SpendCap,
    pool: &PgPool,
    month: Date,
    user: UserId,
    request: &ProviderRequest,
    out_cap: u32,
) -> i64 {
    if !enabled() {
        return 0;
    }
    let ProviderRequest {
        system,
        user: text,
        schema,
    } = request;
    let worst = cap.cost(deposit_usage(system, schema, text, out_cap));
    cap.deposit_for(pool, month, user, worst).await
}

/// A read or write of the meter that failed: its kind, never an id or a text.
pub(crate) fn failed(step: &'static str, error: &sqlx::Error) {
    tracing::warn!(step, kind = db_error_kind(error), "meter");
}

/// Whether one more styling is allowed after `plans` this month, of which
/// `included` shorts came with the month's requests (D-915).
pub fn allows_styling(plan: Plan, plans: i32, included: i64) -> bool {
    i64::from(plans) < of_plan(plan, STYLING_BASE).saturating_add(included)
}

/// The shorts this month's requests brought.
pub async fn included(pool: &PgPool, user: UserId, month: Date) -> Result<i64, sqlx::Error> {
    let rows = ai_asks::month(pool, user, month).await?;
    Ok(rows.iter().map(|row| i64::from(row.shorts)).sum())
}

/// Whether a month's cost is still under the person's money stop (D-951).
pub fn under_stop(plan: Plan, micro_usd: i64) -> bool {
    micro_usd < of_plan(plan, SPEND_STOP_MICRO_USD)
}

/// Whether the money stop is on for this person. A read that fails is logged
/// and the stop is taken as off.
pub async fn stopped(pool: &PgPool, user: UserId, month: Date, plan: Plan) -> bool {
    match ai_user_spend::month(pool, user, month).await {
        Ok(row) => !under_stop(plan, row.micro_usd),
        Err(error) => {
            failed("spend_read", &error);
            false
        }
    }
}

/// Before `/plan`'s AI: under the money stop and on the styling line. A read
/// that fails is logged and the call is allowed.
pub async fn may_style(pool: &PgPool, user: UserId, month: Date, plan: Plan, plans: i32) -> bool {
    if stopped(pool, user, month, plan).await {
        return false;
    }
    match included(pool, user, month).await {
        Ok(included) => allows_styling(plan, plans, included),
        Err(error) => {
            failed("included_read", &error);
            true
        }
    }
}

/// Before `/shorts`' AI: under the money stop, then on the requests' line. A
/// read that fails is logged and the call is allowed.
pub async fn may_ask(
    pool: &PgPool,
    user: UserId,
    month: Date,
    plan: Plan,
    asking: &Asking,
) -> Allowed {
    if stopped(pool, user, month, plan).await {
        return Allowed::Quota;
    }
    match asks(pool, user, month, &asking.ask, &asking.what).await {
        Ok(asks) => allows_ask(plan, &asks),
        Err(error) => {
            failed("asks_read", &error);
            Allowed::Yes
        }
    }
}

/// The answer cut to the most one request brings: at most `ASK_SHORTS_MAX`,
/// and at most `asked`, the request's `want`, when it had a wish (D-915); how
/// many are left in it.
pub fn cut<T>(shorts: &mut Vec<T>, asked: Option<u8>) -> i32 {
    let most = usize::try_from(ASK_SHORTS_MAX).unwrap_or(0);
    shorts.truncate(asked.map_or(most, |want| most.min(usize::from(want))));
    i32::try_from(shorts.len()).unwrap_or(ASK_SHORTS_MAX)
}

/// After the answer. `None`: the count could not be written; it is logged and
/// the answer is sent.
pub async fn count(
    pool: &PgPool,
    user: UserId,
    month: Date,
    plan: Plan,
    asking: &Asking,
    shorts: i32,
) -> Option<Counted> {
    let Asking { ask, what } = asking;
    count_ask(pool, user, month, ask, what, shorts, plan)
        .await
        .inspect_err(|error| failed("ask_count", error))
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_setting_is_off_unless_it_says_true() {
        for off in [None, Some(""), Some("false")] {
            assert_eq!(enabled_from(off).ok(), Some(false), "{off:?}");
        }
        assert_eq!(enabled_from(Some("true")).ok(), Some(true));
        for bad in ["1", "yes", "TRUE", " true", "on"] {
            let error = enabled_from(Some(bad)).unwrap_err().to_string();
            assert_eq!(error, "config error: AI_METER_ENABLED", "{bad}");
        }
        // Nothing in this binary installs a value.
        assert!(!enabled());
    }

    #[test]
    fn a_first_repeat_is_free_and_another_request_under_an_id_is_refused() {
        let asks = |used, this| Asks {
            used,
            this,
            included: 0,
        };
        let seen = |calls, same| Some(AskSeen { calls, same });
        assert_eq!(allows_ask(Plan::Free, &asks(2, None)), Allowed::Yes);
        assert_eq!(allows_ask(Plan::Free, &asks(3, None)), Allowed::Quota);
        assert_eq!(
            allows_ask(Plan::Free, &asks(3, seen(1, true))),
            Allowed::Yes
        );
        assert_eq!(
            allows_ask(Plan::Free, &asks(3, seen(2, true))),
            Allowed::Quota
        );
        assert_eq!(
            allows_ask(Plan::Free, &asks(2, seen(2, true))),
            Allowed::Yes
        );
        assert_eq!(
            allows_ask(Plan::Free, &asks(0, seen(1, false))),
            Allowed::Reused
        );
        assert_eq!(allows_ask(Plan::Creator, &asks(99, None)), Allowed::Yes);
        assert_eq!(allows_ask(Plan::Creator, &asks(100, None)), Allowed::Quota);
    }

    #[test]
    fn a_deposit_counts_every_byte_at_2_7_a_token_and_the_whole_output_cap() {
        // 10 + 2 (the schema `{}`) + 15 bytes = 27, so 10 tokens; one more byte, 11.
        let schema = serde_json::json!({});
        let usage = deposit_usage(&"s".repeat(10), &schema, &"u".repeat(15), 8_000);
        assert_eq!((usage.input_tokens, usage.output_tokens), (10, 8_000));
        let usage = deposit_usage(&"s".repeat(10), &schema, &"u".repeat(16), 32_000);
        assert_eq!((usage.input_tokens, usage.output_tokens), (11, 32_000));
        // TE-69's lowest reading: a 90-minute request of 157,252 bytes was 56,312 tokens.
        // At 2.7 the deposit counts more tokens than the call had.
        let usage = deposit_usage(&"s".repeat(157_250), &schema, "", 32_000);
        assert_eq!(usage.input_tokens, 58_242);
        assert!(usage.input_tokens > 56_312);
    }

    #[test]
    fn the_styling_line_grows_by_the_included_shorts_and_the_stop_by_the_plan() {
        assert!(allows_styling(Plan::Free, 39, 0));
        assert!(!allows_styling(Plan::Free, 40, 0), "the 41st");
        assert!(allows_styling(Plan::Free, 49, 10));
        assert!(!allows_styling(Plan::Free, 50, 10));
        assert!(allows_styling(Plan::Creator, 299, 0));
        assert!(!allows_styling(Plan::Creator, 300, 0), "the 301st");
        assert!(under_stop(Plan::Free, 1_499_999));
        assert!(!under_stop(Plan::Free, 1_500_000));
        assert!(under_stop(Plan::Creator, 9_999_999));
        assert!(!under_stop(Plan::Creator, 10_000_000), "$10 (CP 1, O-6)");
    }

    #[test]
    fn a_video_is_checked_whole_at_its_first_window_and_counted_by_the_steps() {
        const HOUR: i64 = 3_600_000;
        // 45 windows are an hour of video.
        assert!(allows_audio(Plan::Free, 4 * HOUR, (0, 45)));
        assert!(!allows_audio(Plan::Free, 4 * HOUR + 1, (0, 45)));
        assert!(allows_audio(Plan::Free, 4 * HOUR + 1, (1, 45)), "it passed");
        assert!(allows_audio(Plan::Free, 7 * HOUR, (1, 45)));
        assert!(!allows_audio(Plan::Free, 7 * HOUR + 1, (1, 45)), "backstop");
        assert!(allows_audio(Plan::Creator, 49 * HOUR, (0, 45)));
        assert!(!allows_audio(Plan::Creator, 49 * HOUR + 1, (0, 45)));
        // A 90-minute video: 67 steps of 80 s and the last window's 40 s.
        let total: i64 = (0..68).map(|i| video_ms(Some((i, 68)), 40_000)).sum();
        assert_eq!(total, 5_400_000);
        assert_eq!(video_ms(None, 61_000), 61_000);
    }

    #[test]
    fn an_answer_is_cut_to_ten_shorts() {
        let mut shorts: Vec<u8> = vec![0; 25];
        assert_eq!((cut(&mut shorts, None), shorts.len()), (10, 10));
        let mut shorts: Vec<u8> = vec![0; 3];
        assert_eq!((cut(&mut shorts, None), shorts.len()), (3, 3));
        // With a wish: at most the number asked, and never more than ten.
        let mut shorts: Vec<u8> = vec![0; 25];
        assert_eq!((cut(&mut shorts, Some(3)), shorts.len()), (3, 3));
        let mut shorts: Vec<u8> = vec![0; 25];
        assert_eq!((cut(&mut shorts, Some(200)), shorts.len()), (10, 10));
        let mut shorts: Vec<u8> = vec![0; 2];
        assert_eq!((cut(&mut shorts, Some(3)), shorts.len()), (2, 2));
    }
}
