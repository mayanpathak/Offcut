//! (V6.4) `POST /shorts` and `POST /shorts/allowance` (TS §45.3,
//! v6.4implementation §10.1, D-579, D-580, D-599). One long source's sentences
//! in, the model's shorts out. Everything that can refuse runs before the
//! provider, so a refused request costs nothing. The sentences and the
//! model's text live only in this handler: nothing is stored, and the log
//! line holds counts (P-14). The client sends a request only with the AI
//! switch on (D-595).

use std::time::Duration;

use axum::Json;
use axum::extract::{FromRequest, FromRequestParts, Request, State};
use axum::http::HeaderMap;
use offcut_api_types::{
    SHORTS_MAX_SENTENCES, ShortsAllowanceRequest, ShortsAllowanceResponse, ShortsRequest,
    ShortsResponse,
};
use offcut_plan::shorts_prompt::{shorts_output_schema, shorts_system_prompt, shorts_user_message};
use offcut_plan::shorts_prompt_wish::shorts_prompt_of;
use offcut_types::UserId;
use offcut_types::{DurMs, PlanSource, SHORTS_BODY_LIMIT};
use offcut_types::{WishKind, check_wish};
use time::OffsetDateTime;
use tokio::time::Instant;

use crate::auth::extract::AuthUser;
use crate::db::ai_usage;
use crate::db::users;
use crate::entitlement::issue::plan_now;
use crate::error::{AppError, json_rejection};
use crate::plan::meter;
use crate::plan::provider::{PlanProviderError, ProviderOutput, ProviderRequest, Usage};
use crate::plan::shorts_parse::is_empty_list;
use crate::plan::shorts_parse::{ParsedShorts, parse_shorts};
use crate::plan::shorts_quota::{self, Granted};
use crate::rate_limit::{RateKey, RouteGroup, limit};
use crate::state::AppState;

/// The largest body `/shorts` reads (DC-15 as revised by AQ-4: 256 kB).
pub const MAX_SHORTS_BODY: usize = SHORTS_BODY_LIMIT.get() as usize;
/// The largest answer it sends; a larger one is `E_PLAN_INVALID` (D-579).
pub const MAX_SHORTS_RESPONSE: usize = 32 * 1024;
/// The whole request's time with the provider (D-579 as answered in B4: a
/// 100 s call inside 105 s; the client waits 110 s).
pub const SHORTS_DEADLINE: Duration = Duration::from_secs(105);
/// The parse failure's one retry is made only with this much left (D-579);
/// with 105 s, a retry follows a first answer of at most 90 s.
pub const SHORTS_MIN_RETRY_LEFT: Duration = Duration::from_secs(15);
/// The client's hash of the source's `sourceHashPrefix` (D-599): 64 lower-case
/// hex characters, read beside the body as `X-Offcut-Window` is.
pub const SOURCE_HEADER: &str = "x-offcut-source";
/// Room for `long_videos_remaining` and the braces around the plan.
const RESPONSE_WRAPPER: usize = 64;

/// A header or field that is not 64 lower-case hex characters.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct BadSource;

/// 64 lower-case hex characters as 32 bytes.
pub fn hash_of(text: &str) -> Result<[u8; 32], BadSource> {
    let bytes = text.as_bytes();
    if bytes.len() != 64 {
        return Err(BadSource);
    }
    let nibble = |c: u8| match c {
        b'0'..=b'9' => Some(c - b'0'),
        b'a'..=b'f' => Some(c - b'a' + 10),
        _ => None,
    };
    let mut out = [0u8; 32];
    let (pairs, _) = bytes.as_chunks::<2>();
    for (slot, [hi, lo]) in out.iter_mut().zip(pairs) {
        *slot = (nibble(*hi).ok_or(BadSource)? << 4) | nibble(*lo).ok_or(BadSource)?;
    }
    Ok(out)
}

/// `X-Offcut-Source: <64 hex>`, required on `/shorts`.
pub fn source_of(headers: &HeaderMap) -> Result<[u8; 32], BadSource> {
    let value = headers.get(SOURCE_HEADER).ok_or(BadSource)?;
    hash_of(value.to_str().map_err(|_| BadSource)?)
}

/// Whether the request reads as one long source's sentences: a duration of
/// at most 45 minutes; 1 to 2,000 sentences, each with text (no line break:
/// the user message's separator), its end not before its start nor past the
/// duration, starts in order, and a finite energy.
/// Link release (D-812): with `LINK_SOURCE_ENABLED` on, at most 90 minutes.
pub fn sentences_ok(body: &ShortsRequest) -> bool {
    let duration = body.duration.get();
    if duration == 0 || duration > crate::link_limits::current().max_duration.get() {
        return false;
    }
    if body.sentences.is_empty() || body.sentences.len() > SHORTS_MAX_SENTENCES {
        return false;
    }
    let mut previous_start = 0;
    body.sentences.iter().all(|s| {
        let (start, end) = (s.start.get(), s.end.get());
        let ok = !s.text.trim().is_empty()
            && !s.text.contains(['\n', '\r'])
            && s.energy_z.is_finite()
            && start <= end
            && end <= duration
            && start >= previous_start;
        previous_start = start;
        ok
    })
}

/// V6.9 (D-920): with a wish, `want` is 1 to 10 and the wish passes its own
/// check (`offcut-types/src/wish.rs`). A summary is one short (D-936): its
/// `want` is 1. Without a wish nothing more is checked, as today.
fn wish_ok(r: &ShortsRequest) -> bool {
    let Some(wish) = &r.wish else {
        return true;
    };
    let most = match wish.kind {
        WishKind::Moments => meter::ASK_SHORTS_MAX,
        WishKind::Summary => 1,
    };
    (1..=most).contains(&i32::from(r.want)) && check_wish(wish).is_ok()
}

/// What the log line says of a request that reached the provider.
#[derive(Default)]
struct Calls {
    usage: Usage,
    provider_time: Duration,
    retried: bool,
}

/// A coarse provider time, for the log line.
fn seconds_bucket(time: Duration) -> &'static str {
    match time.as_millis() {
        0..10_000 => "lt10",
        10_000..20_000 => "lt20",
        20_000..40_000 => "lt40",
        40_000..60_000 => "lt60",
        _ => "gte60",
    }
}

/// The log line before the provider: a kind alone.
fn refused(kind: &'static str) {
    tracing::info!(kind, "shorts");
}

/// The log line after it: a kind and counts, never a word (P-14).
fn called(kind: &'static str, sentences: usize, calls: &Calls, parsed: Option<&ParsedShorts>) {
    tracing::info!(
        kind,
        sentences,
        provider_s_bucket = seconds_bucket(calls.provider_time),
        input_tokens = calls.usage.input_tokens,
        cached_input_tokens = calls.usage.cached_input_tokens,
        output_tokens = calls.usage.output_tokens,
        retried = calls.retried,
        shorts = parsed.map_or(0, |p| p.plan.shorts.len()),
        shorts_skipped = parsed.map_or(0, |p| p.shorts_skipped),
        "shorts"
    );
}

pub async fn shorts(
    State(state): State<AppState>,
    request: Request,
) -> Result<Json<ShortsResponse>, AppError> {
    let started = Instant::now();
    // 1. The bearer, before the body; then the person's bucket.
    let (mut parts, body) = request.into_parts();
    let auth = AuthUser::from_request_parts(&mut parts, &state).await?;
    limit(&state, RouteGroup::ShortsUser, RateKey::User(auth.user))?;
    let source = source_of(&parts.headers);
    // V6.9 (D-912): the request's id, read only with the meter on.
    let ask = meter::enabled().then(|| meter::ask_of(&parts.headers));

    // 2. The body: at most 256 kB (the route's layer), JSON, no unknown field.
    let request = Request::from_parts(parts, body);
    let Json(body) = Json::<ShortsRequest>::from_request(request, &state)
        .await
        .map_err(json_rejection)?;

    // 3. The source's hash and the sentences.
    let Ok(client_hash) = source else {
        refused("bad_source");
        return Err(AppError::BadRequest);
    };
    if !sentences_ok(&body) {
        refused("bad_request");
        return Err(AppError::BadRequest);
    }
    // V6.9 (D-920): a wish has its own checks, before anything is counted or asked.
    if !wish_ok(&body) {
        refused("bad_wish");
        return Err(AppError::BadRequest);
    }
    let sentences = body.sentences.len();
    let asking = match ask {
        Some(Ok(ask)) => Some(meter::Asking::new(auth.user, ask, &client_hash, &body)?),
        Some(Err(error)) => {
            refused("bad_ask");
            return Err(error);
        }
        None => None,
    };

    // 4. The person, still there, and their month's long videos.
    if !users::exists(&state.db, auth.user).await? {
        return Err(AppError::Unauthorized);
    }
    let now = OffsetDateTime::now_utc();
    let month = ai_usage::month_of(now);
    let tier = plan_now(&state.db, auth.user, now).await?;
    let key = shorts_quota::grant_key(auth.user, &client_hash, body.duration);
    let standing = shorts_quota::standing(&state.db, auth.user, month, &key).await?;
    // V6.9 (D-912): with the meter on the month's requests decide, not the
    // video's grant.
    if let Some(asking) = &asking {
        match meter::may_ask(&state.db, auth.user, month, tier, asking).await {
            meter::Allowed::Yes => {}
            meter::Allowed::Quota => {
                refused("quota");
                return Err(AppError::ShortsQuota);
            }
            meter::Allowed::Reused => {
                refused("reused");
                return Err(AppError::BadRequest);
            }
        }
    } else if !shorts_quota::allows(tier, standing) {
        refused("quota");
        return Err(AppError::ShortsQuota);
    }

    // 5. The switch, then the month's spend.
    let plan_state = &state.plan;
    if !plan_state.provider.enabled() {
        refused("disabled");
        return Err(AppError::PlanUnavailable);
    }
    if !plan_state.cap.open(&state.db, month).await? {
        refused("cap");
        return Err(AppError::PlanUnavailable);
    }

    // 6. The provider; the parse; its one retry with the error appended.
    let user_text = shorts_user_message(&body);
    let (system, schema) = (shorts_system_prompt(), shorts_output_schema());
    // V6.9 (D-920, D-936): a wish reaches the Director as the variant @w1 with
    // today's schema, a summary as @w1s with its own.
    let (user_text, system, schema) = match &body.wish {
        Some(_) => {
            let asked = shorts_prompt_of(&body);
            (asked.user, asked.system, asked.schema)
        }
        None => (user_text, system, schema),
    };
    let deadline = started + SHORTS_DEADLINE;
    let mut calls = Calls::default();
    let mut note = String::new();
    let parsed = loop {
        let request = ProviderRequest {
            system: system.clone(),
            user: format!("{user_text}{note}"),
            schema: schema.clone(),
        };
        let user = auth.user;
        let output = call(
            &state, &mut calls, month, deadline, sentences, request, user,
        )
        .await?;
        let source = PlanSource::Model {
            provider: plan_state.provider_id.to_owned(),
            model: output.model,
        };
        // V6.9 (D-920, AB-9): with a wish an empty list is an answer, and it is
        // counted. Asked before the parser, which keeps every line.
        if body.wish.is_some() && is_empty_list(&output.text) {
            break ParsedShorts::empty(source);
        }
        match parse_shorts(&output.text, source) {
            Ok(parsed) => break parsed,
            Err(failure)
                if !calls.retried
                    && deadline.saturating_duration_since(Instant::now())
                        >= SHORTS_MIN_RETRY_LEFT =>
            {
                calls.retried = true;
                note = failure.retry_note();
            }
            Err(_) => {
                called("invalid", sentences, &calls, None);
                return Err(AppError::PlanInvalid);
            }
        }
    };

    // V6.9 (D-915): with the meter on the list is cut before anything counts it.
    let mut parsed = parsed;
    let asked = body.wish.as_ref().map(|_| body.want);
    let brought = asking
        .as_ref()
        .map(|_| meter::cut(&mut parsed.plan.shorts, asked));

    // 7. The answer fits (checked before the grant is written).
    let size = serde_json::to_vec(&parsed.plan).map_or(usize::MAX, |bytes| bytes.len());
    if size.saturating_add(RESPONSE_WRAPPER) > MAX_SHORTS_RESPONSE {
        called("too_large", sentences, &calls, Some(&parsed));
        return Err(AppError::PlanInvalid);
    }

    // V6.9 (D-912): with the meter on the request is counted, not the video.
    if let (Some(asking), Some(brought)) = (&asking, brought) {
        match meter::count(&state.db, auth.user, month, tier, asking, brought).await {
            Some(meter::Counted::Refused) => {
                called("quota_race", sentences, &calls, Some(&parsed));
                return Err(AppError::ShortsQuota);
            }
            Some(meter::Counted::Gone) => return Err(AppError::Unauthorized),
            Some(meter::Counted::New | meter::Counted::Repeat) | None => {}
        }
        called("ok", sentences, &calls, Some(&parsed));
        return Ok(Json(ShortsResponse {
            plan: parsed.plan,
            long_videos_remaining: None,
        }));
    }

    // 8. The grant, on success only (D-599).
    let used = match shorts_quota::grant(&state.db, auth.user, month, &key, tier).await? {
        Granted::Already { used } | Granted::New { used } => used,
        Granted::Refused => {
            called("quota_race", sentences, &calls, Some(&parsed));
            return Err(AppError::ShortsQuota);
        }
        Granted::Gone => return Err(AppError::Unauthorized),
    };
    if shorts_quota::above_soft_line(tier, used) {
        tracing::info!(kind = "above_soft_line", "shorts quota");
    }
    called("ok", sentences, &calls, Some(&parsed));
    Ok(Json(ShortsResponse {
        plan: parsed.plan,
        long_videos_remaining: shorts_quota::remaining(tier, used),
    }))
}

/// One Director call within the deadline, its cost charged whatever came of
/// it, as `/plan`'s are. A call the deadline cuts short is not charged: its
/// usage is unknown.
async fn call(
    state: &AppState,
    calls: &mut Calls,
    month: time::Date,
    deadline: Instant,
    sentences: usize,
    request: ProviderRequest,
    user: UserId,
) -> Result<ProviderOutput, AppError> {
    let left = deadline.saturating_duration_since(Instant::now());
    // V6.9 (D-918): with the meter on the call's worst cost is left first.
    let out_cap = meter::OUT_CAP_TOKENS.1;
    let deposit = meter::deposit(&state.plan.cap, &state.db, month, user, &request, out_cap).await;
    let started = Instant::now();
    let result = tokio::time::timeout(left, state.plan.provider.complete_shorts(request)).await;
    calls.provider_time += started.elapsed();
    let charge = |usage: Usage, calls: &mut Calls| {
        calls.usage.input_tokens = calls.usage.input_tokens.saturating_add(usage.input_tokens);
        calls.usage.cached_input_tokens = calls
            .usage
            .cached_input_tokens
            .saturating_add(usage.cached_input_tokens);
        calls.usage.output_tokens = calls
            .usage
            .output_tokens
            .saturating_add(usage.output_tokens);
        usage
    };
    match result {
        Ok(Ok(output)) => {
            let usage = charge(output.usage, calls);
            let cap = &state.plan.cap;
            cap.charge_for(&state.db, month, user, usage, deposit)
                .await?;
            Ok(output)
        }
        Ok(Err(PlanProviderError::Blocked(usage))) => {
            let usage = charge(usage, calls);
            let cap = &state.plan.cap;
            cap.charge_for(&state.db, month, user, usage, deposit)
                .await?;
            called("blocked", sentences, calls, None);
            Err(AppError::PlanUnavailable)
        }
        Ok(Err(PlanProviderError::Unavailable)) => {
            state
                .plan
                .cap
                .refund_for(&state.db, month, user, deposit)
                .await;
            called("unavailable", sentences, calls, None);
            Err(AppError::PlanUnavailable)
        }
        Ok(Err(PlanProviderError::Timeout)) | Err(_) => {
            called("timeout", sentences, calls, None);
            Err(AppError::PlanTimeout)
        }
    }
}

/// `POST /shorts/allowance` (D-580): the long videos left and whether this
/// source has its grant, for the gate before any work. No AI.
pub async fn allowance(
    State(state): State<AppState>,
    request: Request,
) -> Result<Json<ShortsAllowanceResponse>, AppError> {
    let (mut parts, body) = request.into_parts();
    let auth = AuthUser::from_request_parts(&mut parts, &state).await?;
    limit(
        &state,
        RouteGroup::ShortsAllowance,
        RateKey::User(auth.user),
    )?;
    let request = Request::from_parts(parts, body);
    let Json(body) = Json::<ShortsAllowanceRequest>::from_request(request, &state)
        .await
        .map_err(json_rejection)?;
    let client_hash = hash_of(&body.prefix_hash).map_err(|_| AppError::BadRequest)?;
    if body.duration.get() == 0 || body.duration > crate::link_limits::current().max_duration {
        return Err(AppError::BadRequest);
    }
    if !users::exists(&state.db, auth.user).await? {
        return Err(AppError::Unauthorized);
    }
    // V6.9 (D-912): with the meter on a video is not what is counted.
    if meter::enabled() {
        return Ok(Json(ShortsAllowanceResponse {
            long_videos_remaining: None,
            this_source_granted: false,
        }));
    }
    let now = OffsetDateTime::now_utc();
    let month = ai_usage::month_of(now);
    let tier = plan_now(&state.db, auth.user, now).await?;
    let key = shorts_quota::grant_key(auth.user, &client_hash, DurMs::new(body.duration.get()));
    let standing = shorts_quota::standing(&state.db, auth.user, month, &key).await?;
    Ok(Json(ShortsAllowanceResponse {
        long_videos_remaining: shorts_quota::remaining(tier, standing.used),
        this_source_granted: standing.granted,
    }))
}

#[cfg(test)]
mod tests {
    use offcut_api_types::ShortsSentence;
    use offcut_types::SourceMs;
    // Link release (D-812): the code reads the limit from `link_limits`; the cases below name V6.1's.
    use offcut_types::MAX_SOURCE_DURATION;

    use super::*;

    fn body() -> ShortsRequest {
        ShortsRequest {
            duration: DurMs::new(600_000),
            sentences: vec![
                ShortsSentence {
                    text: "The claim.".to_owned(),
                    start: SourceMs::new(1_000),
                    end: SourceMs::new(2_500),
                    energy_z: 0.5,
                    pause_before: DurMs::new(0),
                },
                ShortsSentence {
                    text: "The proof.".to_owned(),
                    start: SourceMs::new(2_400),
                    end: SourceMs::new(4_000),
                    energy_z: -0.5,
                    pause_before: DurMs::new(0),
                },
            ],
            want: 8,
            wish: None,
        }
    }

    #[test]
    fn a_good_request_reads_even_with_overlapping_recogniser_times() {
        assert!(sentences_ok(&body()));
    }

    /// One way to spoil a good request.
    type Change = fn(&mut ShortsRequest);

    #[test]
    fn a_body_that_is_not_a_long_sources_sentences_is_refused() {
        let cases: [(&str, Change); 9] = [
            ("no sentences", |b| b.sentences.clear()),
            ("no duration", |b| b.duration = DurMs::new(0)),
            ("over 45 minutes", |b| {
                b.duration = DurMs::new(MAX_SOURCE_DURATION.get() + 1)
            }),
            ("blank text", |b| b.sentences[0].text = "  ".to_owned()),
            ("a line break", |b| {
                b.sentences[1].text = "a\n[9] b".to_owned()
            }),
            ("ends before it starts", |b| {
                b.sentences[1].end = SourceMs::new(2_000)
            }),
            ("past the end", |b| {
                b.sentences[1].end = SourceMs::new(600_001)
            }),
            ("out of order", |b| {
                b.sentences[1].start = SourceMs::new(900)
            }),
            ("not a number", |b| b.sentences[0].energy_z = f32::INFINITY),
        ];
        for (name, change) in cases {
            let mut b = body();
            change(&mut b);
            assert!(!sentences_ok(&b), "{name}");
        }
        let mut many = body();
        let one = many.sentences[0].clone();
        many.sentences = vec![one; SHORTS_MAX_SENTENCES + 1];
        assert!(!sentences_ok(&many), "2,001 sentences");
    }

    #[test]
    fn the_source_hash_is_64_lower_case_hex() {
        let good = "0123456789abcdef".repeat(4);
        let bytes = hash_of(&good).unwrap();
        assert_eq!(bytes[0], 0x01);
        assert_eq!(bytes[7], 0xef);
        for bad in [
            "0123456789ABCDEF".repeat(4),
            "0".repeat(63),
            "0".repeat(65),
            format!("{}g", "0".repeat(63)),
            String::new(),
        ] {
            assert_eq!(hash_of(&bad), Err(BadSource), "{bad}");
        }
        let mut headers = HeaderMap::new();
        assert_eq!(source_of(&headers), Err(BadSource));
        headers.insert(SOURCE_HEADER, good.parse().unwrap());
        assert_eq!(source_of(&headers), Ok(bytes));
    }

    #[test]
    fn provider_times_are_logged_in_five_buckets() {
        assert_eq!(seconds_bucket(Duration::from_millis(9_999)), "lt10");
        assert_eq!(seconds_bucket(Duration::from_secs(15)), "lt20");
        assert_eq!(seconds_bucket(Duration::from_secs(35)), "lt40");
        assert_eq!(seconds_bucket(Duration::from_secs(59)), "lt60");
        assert_eq!(seconds_bucket(Duration::from_secs(61)), "gte60");
    }
}
