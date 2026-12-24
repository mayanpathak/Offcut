//! The AI plan (v6.2implementation §7, D-458): `POST /plan` (and, V6.4, the
//! Director's `POST /shorts`, D-579), its provider and
//! the one adapter that names DeepSeek (D-500), the reading of the model's
//! answer, the quotas and the spend cap. The only code that calls the AI
//! provider. Nothing here stores or logs a transcript or the model's text
//! (P-14).

use std::sync::Arc;

pub mod deepseek;
// V6.7 (P348, D-750): the music answer in the same call.
pub mod music;
// V6.8 (P404, D-868 to D-871): the B-roll ask in the same call.
pub mod broll;
// V6.9 (P422, D-911): the month's limits of one person, behind `AI_METER_ENABLED`.
pub mod meter;
// V6.9 (P427, D-919): `GET /ai/usage`, registered only with the meter on.
pub mod meter_route;
pub mod parse;
pub mod provider;
pub mod quota;
pub mod route;
pub mod shorts_parse;
pub mod shorts_quota;
pub mod shorts_route;
pub mod spend;

/// What the route needs, built once at boot.
pub struct PlanState {
    /// `UnconfiguredPlanProvider` when `PLAN_ENABLED=false`.
    pub provider: Arc<dyn provider::PlanProvider>,
    /// The provider's id in a plan's `source` (`deepseek::PROVIDER`).
    pub provider_id: &'static str,
    pub cap: spend::SpendCap,
}
