//! The `ai_user_spend` table (V6.9 D-918): one person's month, numbers only:
//! the calls, their tokens, their cost and the video time. Written only with
//! the meter on. The export shows the minutes of video, never the dollars or
//! the tokens.

use offcut_types::UserId;
use serde::Serialize;
use sqlx::PgPool;
use time::Date;

use crate::db::ai_asks::month_text;
use crate::plan::provider::Usage;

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

/// A call's deposit: its worst cost added, and the call counted.
pub async fn deposit(
    pool: &PgPool,
    user: UserId,
    month: Date,
    micro_usd: i64,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO ai_user_spend (user_id, month, micro_usd, calls) VALUES ($1, $2, $3, 1)
         ON CONFLICT (user_id, month) DO UPDATE
         SET micro_usd = ai_user_spend.micro_usd + EXCLUDED.micro_usd,
             calls = ai_user_spend.calls + 1",
        user.get(),
        month,
        micro_usd,
    )
    .execute(pool)
    .await?;
    Ok(())
}

/// An answered call: its tokens, and its cost less its deposit (negative for
/// almost every call).
pub async fn charge(
    pool: &PgPool,
    user: UserId,
    month: Date,
    usage: Usage,
    micro_usd: i64,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO ai_user_spend
           (user_id, month, micro_usd, input_tokens, cached_tokens, output_tokens)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id, month) DO UPDATE
         SET micro_usd = ai_user_spend.micro_usd + EXCLUDED.micro_usd,
             input_tokens = ai_user_spend.input_tokens + EXCLUDED.input_tokens,
             cached_tokens = ai_user_spend.cached_tokens + EXCLUDED.cached_tokens,
             output_tokens = ai_user_spend.output_tokens + EXCLUDED.output_tokens",
        user.get(),
        month,
        micro_usd,
        i64::from(usage.input_tokens),
        i64::from(usage.cached_input_tokens),
        i64::from(usage.output_tokens),
    )
    .execute(pool)
    .await?;
    Ok(())
}

/// A refused call's deposit taken back.
pub async fn refund(
    pool: &PgPool,
    user: UserId,
    month: Date,
    deposit: i64,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "UPDATE ai_user_spend SET micro_usd = micro_usd - $3 WHERE user_id = $1 AND month = $2",
        user.get(),
        month,
        deposit,
    )
    .execute(pool)
    .await?;
    Ok(())
}

/// A transcribed window's or clip's video time.
pub async fn add_audio(
    pool: &PgPool,
    user: UserId,
    month: Date,
    audio_ms: i64,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        "INSERT INTO ai_user_spend (user_id, month, audio_ms) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, month) DO UPDATE
         SET audio_ms = ai_user_spend.audio_ms + EXCLUDED.audio_ms",
        user.get(),
        month,
        audio_ms,
    )
    .execute(pool)
    .await?;
    Ok(())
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
