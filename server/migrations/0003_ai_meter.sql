-- 0003_ai_meter.sql (written once, in P423)
CREATE TABLE IF NOT EXISTS ai_asks (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month DATE NOT NULL,
  ask BYTEA NOT NULL,
  what BYTEA NOT NULL,                  -- SHA-256 of what was asked
  calls INTEGER NOT NULL DEFAULT 1,     -- answers given under this id
  shorts INTEGER NOT NULL DEFAULT 0,    -- the most shorts one of them brought, after the ceiling
  PRIMARY KEY (user_id, month, ask));
CREATE TABLE IF NOT EXISTS ai_user_spend (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month DATE NOT NULL,
  micro_usd BIGINT NOT NULL DEFAULT 0,
  calls BIGINT NOT NULL DEFAULT 0,
  input_tokens BIGINT NOT NULL DEFAULT 0,
  cached_tokens BIGINT NOT NULL DEFAULT 0,
  output_tokens BIGINT NOT NULL DEFAULT 0,
  audio_ms BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, month));
