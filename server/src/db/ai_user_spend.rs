//! The `ai_user_spend` table (V6.9 D-918): one person's month, numbers only:
//! the calls, their tokens, their cost and the video time. Written only with
//! the meter on. The export shows the minutes of video, never the dollars or
//! the tokens.

use offcut_types::UserId;
use serde::Serialize;
use sqlx::PgPool;
use time::Date;

use crate::db::ai_asks::month_text;

/// One month of one person; all zero with no row.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct SpendRow {
    pub micro_usd: i64,
    pub calls: i64,
    pub input_tokens: i64,
    pub cached_tokens: i64,
    pub output_tokens: i64,
    pub audio_ms: i64,
}

pub async fn month(pool: &PgPool, user: UserId, month: Date) -> Result<SpendRow, sqlx::Error> {
    let row = sqlx::query_as!(
        SpendRow,
        "SELECT micro_usd, calls, input_tokens, cached_tokens, output_tokens, audio_ms
         FROM ai_user_spend WHERE user_id = $1 AND month = $2",
        user.get(),
        month,
    )
    .fetch_optional(pool)
    .await?;
    Ok(row.unwrap_or_default())
}

/// One month's video time, as the export shows it, a part minute as a whole one.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct ExportedAiVideo {
    pub month: String,
    pub minutes: i64,
}

fn minutes(audio_ms: i64) -> i64 {
    audio_ms.saturating_add(59_999) / 60_000
}

/// The months that hold video time, oldest first.
pub async fn exported(pool: &PgPool, user: UserId) -> Result<Vec<ExportedAiVideo>, sqlx::Error> {
    let rows = sqlx::query!(
        "SELECT month, audio_ms FROM ai_user_spend
         WHERE user_id = $1 AND audio_ms > 0 ORDER BY month",
        user.get(),
    )
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|row| ExportedAiVideo {
            month: month_text(row.month),
            minutes: minutes(row.audio_ms),
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_part_minute_of_video_is_a_minute() {
        assert_eq!([0, 1, 60_000, 60_001].map(minutes), [0, 1, 1, 2]);
    }
}
