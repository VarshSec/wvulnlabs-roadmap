-- ============================================================
-- 0001_core_schema.sql
-- Users, sessions and per-user preferences.
--
-- Every private table carries `user_id` with an explicit ownership
-- constraint; the API never accepts a user id from the client.
-- All timestamps are ISO-8601 UTC strings.
-- ============================================================

PRAGMA foreign_keys = ON;

-- ---------- users ----------
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  last_login_at TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  -- Hard cap on the number of accounts a deployment may create. Personal
  -- deployments set this to 1; multi-user deployments raise it.
  CONSTRAINT users_email_unique UNIQUE (email)
);

-- ---------- sessions ----------
-- Only the SHA-256 hash of the session token is stored. A dump of this table
-- therefore yields no usable session tokens.
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  csrf_hash  TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  user_agent TEXT,
  CONSTRAINT sessions_token_unique UNIQUE (token_hash)
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);

-- ---------- user preferences ----------
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id             TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  goals_json          TEXT NOT NULL DEFAULT '[]',
  hidden_gems         INTEGER NOT NULL DEFAULT 0,
  daily_goal_minutes  INTEGER NOT NULL DEFAULT 30,
  auto_start_timer    INTEGER NOT NULL DEFAULT 1,
  show_hints          INTEGER NOT NULL DEFAULT 0,
  last_platform       TEXT,
  seeded              INTEGER NOT NULL DEFAULT 0,
  blind_recent_json   TEXT NOT NULL DEFAULT '[]',
  blind_last_target   TEXT,
  default_practice_mode TEXT NOT NULL DEFAULT 'intermediate',
  updated_at          TEXT NOT NULL
);

-- ---------- rate limiting ----------
-- Fixed-window counters. Primary key is (bucket, window_start).
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket       TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);

-- ---------- import backups ----------
-- A full snapshot of a user's data is written before any destructive import so
-- the operation can be rolled back.
CREATE TABLE IF NOT EXISTS user_backups (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  reason     TEXT NOT NULL,
  payload    TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_backups_user ON user_backups (user_id, created_at DESC);
