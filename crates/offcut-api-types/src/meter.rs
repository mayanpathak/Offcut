//! The counters of `GET /api/v1/ai/usage` (V6.9 D-919). Unknown members are
//! not refused, so a line can be added later without breaking a page.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// One line of a month: what is used of it.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct AiLine {
    pub used: u32,
    pub limit: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct AiUsageResponse {
    /// Requests for shorts.
    pub requests: AiLine,
    /// Stylings beyond the shorts the requests brought.
    pub styling: AiLine,
    /// Whether the money stop is on for this person (D-951).
    pub stopped: bool,
}
