//! The `ai_asks` table (V6.9 D-912): one row for each id an answered `/shorts`
//! call was counted under, with a hash of what was asked. Written only with the
//! meter on. The export shows the counts by month, never an id or a hash.

use offcut_types::UserId;
use serde::Serialize;
use sqlx::PgPool;
use time::Date;

/// One id of one month.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AskRow {
    /// The request's id, 32 bytes.
    pub ask: Vec<u8>,
    /// SHA-256 of what was asked under it.
    pub what: Vec<u8>,
    /// Answers given under this id.
    pub calls: i32,
    /// The most shorts one of them brought, after the ceiling.
    pub shorts: i32,
}

/// What one id counts as requests (plan §6.5): its first answer is one, its
/// first repeat is free, and each answer after that is one more.
pub fn counted(calls: i32) -> i64 {
    i64::from(calls.saturating_sub(1).max(1))
}

/// The person's rows of one month.
pub async fn month(pool: &PgPool, user: UserId, month: Date) -> Result<Vec<AskRow>, sqlx::Error> {
    sqlx::query_as!(
        AskRow,
        "SELECT ask, what, calls, shorts FROM ai_asks WHERE user_id = $1 AND month = $2",
        user.get(),
        month,
    )
    .fetch_all(pool)
    .await
}

/// A month as the export writes it: `"2026-11"`.
pub(crate) fn month_text(month: Date) -> String {
    format!("{:04}-{:02}", month.year(), u8::from(month.month()))
}

/// One month's requests, as the export shows them.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct ExportedAiRequests {
    pub month: String,
    pub count: i64,
}

/// Each month's requests, counted as the limit counts them, oldest first.
pub async fn exported(pool: &PgPool, user: UserId) -> Result<Vec<ExportedAiRequests>, sqlx::Error> {
    let rows = sqlx::query!(
        "SELECT month, calls FROM ai_asks WHERE user_id = $1 ORDER BY month",
        user.get(),
    )
    .fetch_all(pool)
    .await?;
    let mut months: Vec<ExportedAiRequests> = Vec::new();
    for row in rows {
        let month = month_text(row.month);
        let count = counted(row.calls);
        match months.last_mut() {
            Some(last) if last.month == month => last.count += count,
            Some(_) | None => months.push(ExportedAiRequests { month, count }),
        }
    }
    Ok(months)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_repeat_of_an_id_is_free() {
        assert_eq!([1, 2, 3, 4].map(counted), [1, 1, 2, 3]);
    }
}
