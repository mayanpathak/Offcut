//! `GET /api/v1/ai/usage` (V6.9 D-919): the person's two counters of the month
//! and whether the money stop is on. The route is in the router only while the
//! meter is on.

use axum::Json;
use axum::extract::State;
use offcut_api_types::{AiLine, AiUsageResponse};
use offcut_types::Plan;
use time::OffsetDateTime;

use crate::auth::extract::AuthUser;
use crate::db::ai_usage::{self, AiKind};
use crate::db::users;
use crate::entitlement::issue::plan_now;
use crate::error::AppError;
use crate::plan::meter;
use crate::rate_limit::{RateKey, RouteGroup, limit};
use crate::state::AppState;

/// A count as the answer holds it: never below zero, never past `u32`.
fn count(n: i64) -> u32 {
    u32::try_from(n.max(0)).unwrap_or(u32::MAX)
}

/// The two lines from the month's numbers. The stylings shown are only those
/// beyond the shorts the requests brought, up to the line (plan §6.5).
fn lines(plan: Plan, requests: i64, plans: i64, included: i64) -> (AiLine, AiLine) {
    let base = meter::of_plan(plan, meter::STYLING_BASE);
    let requests = AiLine {
        used: count(requests),
        limit: count(meter::of_plan(plan, meter::REQUESTS)),
    };
    let styling = AiLine {
        used: count(plans.saturating_sub(included).min(base)),
        limit: count(base),
    };
    (requests, styling)
}

pub async fn usage(
    State(state): State<AppState>,
    auth: AuthUser,
) -> Result<Json<AiUsageResponse>, AppError> {
    limit(&state, RouteGroup::AiUsage, RateKey::User(auth.user))?;
    if !users::exists(&state.db, auth.user).await? {
        return Err(AppError::Unauthorized);
    }
    let now = OffsetDateTime::now_utc();
    let month = ai_usage::month_of(now);
    let tier = plan_now(&state.db, auth.user, now).await?;
    // An id and a text of nobody: only the month's sums are read.
    let asks = meter::asks(&state.db, auth.user, month, &[0; 32], &[0; 32]).await?;
    let plans = ai_usage::count(&state.db, auth.user, month, AiKind::Plan).await?;
    let (requests, styling) = lines(tier, asks.used, i64::from(plans), asks.included);
    Ok(Json(AiUsageResponse {
        requests,
        styling,
        stopped: meter::stopped(&state.db, auth.user, month, tier).await,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_requests_own_shorts_never_show_as_stylings_used() {
        let styling = |plans, included| lines(Plan::Free, 1, plans, included).1.used;
        assert_eq!(styling(5, 10), 0);
        assert_eq!(styling(45, 10), 35);
        assert_eq!(styling(60, 10), 40, "never past the line");
        let (requests, styling) = lines(Plan::Creator, 7, 3, 0);
        assert_eq!((requests.used, requests.limit), (7, 100));
        assert_eq!((styling.used, styling.limit), (3, 300));
    }
}
