//! (V6.4) The Director's quota (TS §52, v6.4implementation D-580, D-599): long
//! videos a month, counted as rows of `ai_shorts_grants` (the table of V6.2's
//! migration 0002; no new migration), on success only. A second call for the
//! same source in the month uses no grant, so a failed or repeated run is
//! never charged twice.
//!
//! The row's `prefix_hash` is `SHA-256(user_id ‖ client_hash ‖ duration_ms)`
//! (D-599): it links no file across people, and the same client hash with
//! another duration is another video. The grant is written inside one
//! transaction that first locks the person's row, so two requests at the last
//! grant cannot both take it.

use offcut_types::{DurMs, FREE_LONG_VIDEOS_PER_MONTH, Plan, UserId};
use sha2::{Digest as _, Sha256};
use sqlx::PgPool;
use time::Date;

/// Free: long videos a month (TS §52).
pub const FREE_LONG_VIDEOS: i64 = FREE_LONG_VIDEOS_PER_MONTH as i64;
/// Creator: above this many, each new grant logs one line (soft, D-580).
pub const CREATOR_LONG_VIDEOS_SOFT: i64 = 200;
/// Creator: at this many, the month's long videos are used up (3×, D-580).
pub const CREATOR_LONG_VIDEOS_HARD: i64 = 600;

/// The grant's key of a source (D-599).
pub fn grant_key(user: UserId, client_hash: &[u8; 32], duration: DurMs) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(user.get().as_bytes());
    hasher.update(client_hash);
    hasher.update(duration.get().to_be_bytes());
    hasher.finalize().into()
}

/// The count at which a new source is refused.
fn limit(plan: Plan) -> i64 {
    match plan {
        Plan::Free => FREE_LONG_VIDEOS,
        Plan::Creator => CREATOR_LONG_VIDEOS_HARD,
    }
}

/// A person's month: the grants used, and whether this source has one.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Standing {
    pub used: i64,
    pub granted: bool,
}

/// Whether a call for this source may go on: it has its grant already, or
/// one is left.
pub fn allows(plan: Plan, standing: Standing) -> bool {
    standing.granted || standing.used < limit(plan)
}

/// What the person is told after `used` grants: the long videos left on
/// Free, nothing on Creator (its quota is not one to count down).
pub fn remaining(plan: Plan, used: i64) -> Option<u32> {
    match plan {
        Plan::Free => Some(u32::try_from(FREE_LONG_VIDEOS.saturating_sub(used)).unwrap_or(0)),
        Plan::Creator => None,
    }
}

/// Whether a Creator's `used`-th grant is above the soft line.
pub fn above_soft_line(plan: Plan, used: i64) -> bool {
    plan == Plan::Creator && used > CREATOR_LONG_VIDEOS_SOFT
}

/// The person's month for the source keyed `key`.
pub async fn standing(
    pool: &PgPool,
    user: UserId,
    month: Date,
    key: &[u8; 32],
) -> Result<Standing, sqlx::Error> {
    let row = sqlx::query!(
        r#"SELECT count(*) AS "used!", coalesce(bool_or(prefix_hash = $3), false) AS "granted!"
           FROM ai_shorts_grants WHERE user_id = $1 AND month = $2"#,
        user.get(),
        month,
        key.as_slice(),
    )
    .fetch_one(pool)
    .await?;
    Ok(Standing {
        used: row.used,
        granted: row.granted,
    })
}

/// How the grant of a successful call came out.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Granted {
    /// The source had its grant this month: nothing written.
    Already { used: i64 },
    /// A new grant was written; `used` counts it.
    New { used: i64 },
    /// None was left (another request took the last one meanwhile).
    Refused,
    /// The account is gone.
    Gone,
}

/// Writes the grant of a successful call (D-599): the person's row locked,
/// then the month read again, then the row inserted only if the source has
/// none and one is left.
pub async fn grant(
    pool: &PgPool,
    user: UserId,
    month: Date,
    key: &[u8; 32],
    plan: Plan,
) -> Result<Granted, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let locked = sqlx::query!("SELECT id FROM users WHERE id = $1 FOR UPDATE", user.get())
        .fetch_optional(&mut *tx)
        .await?;
    if locked.is_none() {
        return Ok(Granted::Gone);
    }
    let row = sqlx::query!(
        r#"SELECT count(*) AS "used!", coalesce(bool_or(prefix_hash = $3), false) AS "granted!"
           FROM ai_shorts_grants WHERE user_id = $1 AND month = $2"#,
        user.get(),
        month,
        key.as_slice(),
    )
    .fetch_one(&mut *tx)
    .await?;
    if row.granted {
        tx.commit().await?;
        return Ok(Granted::Already { used: row.used });
    }
    if row.used >= limit(plan) {
        return Ok(Granted::Refused);
    }
    sqlx::query!(
        "INSERT INTO ai_shorts_grants (user_id, month, prefix_hash) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING",
        user.get(),
        month,
        key.as_slice(),
    )
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(Granted::New {
        used: row.used.saturating_add(1),
    })
}

#[cfg(test)]
mod tests {
    use uuid::Uuid;

    use super::*;

    #[test]
    fn free_has_one_long_video_and_creator_600_with_a_soft_line_at_200() {
        let new = |used| Standing {
            used,
            granted: false,
        };
        assert!(allows(Plan::Free, new(0)));
        assert!(!allows(Plan::Free, new(1)), "the second video");
        assert!(allows(
            Plan::Free,
            Standing {
                used: 1,
                granted: true
            }
        ));
        assert!(allows(Plan::Creator, new(599)));
        assert!(!allows(Plan::Creator, new(600)), "the 601st");
        assert!(!above_soft_line(Plan::Creator, 200));
        assert!(above_soft_line(Plan::Creator, 201));
        assert!(!above_soft_line(Plan::Free, 201));
        assert_eq!(remaining(Plan::Free, 0), Some(1));
        assert_eq!(remaining(Plan::Free, 1), Some(0));
        assert_eq!(remaining(Plan::Free, 3), Some(0), "never below zero");
        assert_eq!(remaining(Plan::Creator, 5), None);
    }

    #[test]
    fn the_key_differs_by_person_by_hash_and_by_duration() {
        let a = UserId::new(Uuid::from_u128(1));
        let b = UserId::new(Uuid::from_u128(2));
        let hash = [7u8; 32];
        let key = grant_key(a, &hash, DurMs::new(1_500_000));
        assert_eq!(key, grant_key(a, &hash, DurMs::new(1_500_000)));
        assert_ne!(key, grant_key(b, &hash, DurMs::new(1_500_000)));
        assert_ne!(key, grant_key(a, &[8u8; 32], DurMs::new(1_500_000)));
        assert_ne!(key, grant_key(a, &hash, DurMs::new(1_500_001)));
        assert_ne!(&key, &hash, "the client's hash is never stored as it is");
    }
}
