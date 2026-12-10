-- ============================================================
-- 0003_progress.sql
-- Per-user progress. Every table has explicit ownership and a leading
-- index on user_id, because every private query filters on it.
-- ============================================================

PRAGMA foreign_keys = ON;

-- ---------- per-lab progress ----------
CREATE TABLE IF NOT EXISTS user_lab_progress (
  user_id        TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  lab_id         TEXT NOT NULL REFERENCES labs (id) ON DELETE CASCADE,
  status         TEXT NOT NULL DEFAULT 'available'
                   CHECK (status IN ('available', 'in_progress', 'solved', 'failed')),
  attempts       INTEGER NOT NULL DEFAULT 0,
  hints_used     INTEGER NOT NULL DEFAULT 0,
  time_seconds   INTEGER NOT NULL DEFAULT 0,
  score          INTEGER CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  best_score     INTEGER CHECK (best_score IS NULL OR (best_score >= 0 AND best_score <= 100)),
  started_at     TEXT,
  solved_at      TEXT,
  blind_revealed INTEGER NOT NULL DEFAULT 0,
  review_done    INTEGER NOT NULL DEFAULT 0,
  updated_at     TEXT NOT NULL,
  PRIMARY KEY (user_id, lab_id)
);

CREATE INDEX IF NOT EXISTS idx_ulp_user_status ON user_lab_progress (user_id, status);
CREATE INDEX IF NOT EXISTS idx_ulp_lab ON user_lab_progress (lab_id);

-- ---------- per-lab notes (the six structured fields) ----------
CREATE TABLE IF NOT EXISTS user_notes (
  user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  lab_id      TEXT NOT NULL REFERENCES labs (id) ON DELETE CASCADE,
  hypothesis  TEXT NOT NULL DEFAULT '',
  observations TEXT NOT NULL DEFAULT '',
  requests    TEXT NOT NULL DEFAULT '',
  payloads    TEXT NOT NULL DEFAULT '',
  endpoints   TEXT NOT NULL DEFAULT '',
  evidence    TEXT NOT NULL DEFAULT '',
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (user_id, lab_id)
);

-- ---------- hint events ----------
CREATE TABLE IF NOT EXISTS hint_events (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  lab_id     TEXT NOT NULL REFERENCES labs (id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  label      TEXT,
  hint_index INTEGER,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, lab_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_hint_events_user ON hint_events (user_id, created_at DESC);

-- ---------- per-vulnerability progress ----------
CREATE TABLE IF NOT EXISTS user_vulnerability_progress (
  user_id           TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  vulnerability_id  TEXT NOT NULL REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  concept_read      INTEGER NOT NULL DEFAULT 0,
  mastered          INTEGER NOT NULL DEFAULT 0,
  mastered_at       TEXT,
  updated_at        TEXT NOT NULL,
  PRIMARY KEY (user_id, vulnerability_id)
);

CREATE TABLE IF NOT EXISTS knowledge_checks (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  vulnerability_id TEXT NOT NULL REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  score            INTEGER NOT NULL DEFAULT 0,
  passed           INTEGER NOT NULL DEFAULT 0,
  taken_at         TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_knowledge_checks_user ON knowledge_checks (user_id, vulnerability_id);

-- ---------- practice sessions ----------
CREATE TABLE IF NOT EXISTS practice_sessions (
  id                 TEXT PRIMARY KEY,
  user_id            TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  lab_id             TEXT NOT NULL REFERENCES labs (id) ON DELETE CASCADE,
  practice_mode      TEXT NOT NULL DEFAULT 'intermediate'
                       CHECK (practice_mode IN ('guided', 'intermediate', 'blind')),
  status             TEXT NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'paused', 'completed', 'abandoned')),
  started_at         TEXT NOT NULL,
  accumulated_seconds INTEGER NOT NULL DEFAULT 0,
  running_since      TEXT,
  hints_used         INTEGER NOT NULL DEFAULT 0,
  notes_json         TEXT NOT NULL DEFAULT '{}',
  evidence_json      TEXT NOT NULL DEFAULT '[]',
  score              INTEGER,
  reflection_json    TEXT,
  created_at         TEXT NOT NULL,
  completed_at       TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON practice_sessions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON practice_sessions (user_id, status);

-- ---------- practice attempts ----------
-- `client_attempt_id` makes retries safe: a duplicate submission upserts
-- instead of creating a second attempt.
CREATE TABLE IF NOT EXISTS practice_attempts (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  client_attempt_id TEXT NOT NULL,
  lab_id           TEXT REFERENCES labs (id) ON DELETE SET NULL,
  vulnerability_id TEXT REFERENCES vulnerabilities (id) ON DELETE SET NULL,
  practice_mode    TEXT NOT NULL DEFAULT 'intermediate',
  time_seconds     INTEGER NOT NULL DEFAULT 0,
  hints_used       INTEGER NOT NULL DEFAULT 0,
  score            INTEGER,
  notes_json       TEXT NOT NULL DEFAULT '{}',
  reflection_json  TEXT,
  created_at       TEXT NOT NULL,
  UNIQUE (user_id, client_attempt_id)
);

CREATE INDEX IF NOT EXISTS idx_attempts_user ON practice_attempts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_lab ON practice_attempts (user_id, lab_id);
CREATE INDEX IF NOT EXISTS idx_attempts_vuln ON practice_attempts (user_id, vulnerability_id);

-- ---------- reviews ----------
CREATE TABLE IF NOT EXISTS scheduled_reviews (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  vulnerability_id TEXT NOT NULL REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  due_date       TEXT NOT NULL,
  review_type    TEXT NOT NULL DEFAULT 'knowledge_check',
  lab_id         TEXT REFERENCES labs (id) ON DELETE SET NULL,
  status         TEXT NOT NULL DEFAULT 'scheduled'
                   CHECK (status IN ('scheduled', 'completed', 'skipped')),
  created_at     TEXT NOT NULL,
  completed_at   TEXT
);

CREATE INDEX IF NOT EXISTS idx_reviews_user_due ON scheduled_reviews (user_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_reviews_user_vuln ON scheduled_reviews (user_id, vulnerability_id);

-- ---------- writeups ----------
CREATE TABLE IF NOT EXISTS writeups (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  legacy_id      TEXT,
  title          TEXT NOT NULL,
  vulnerability_id TEXT REFERENCES vulnerabilities (id) ON DELETE SET NULL,
  body_json      TEXT NOT NULL DEFAULT '{}',
  tags_json      TEXT NOT NULL DEFAULT '[]',
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_writeups_user ON writeups (user_id, updated_at DESC);

-- A legacy writeup keeps its original id, which makes the import idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS idx_writeups_legacy ON writeups (user_id, legacy_id)
  WHERE legacy_id IS NOT NULL;

-- ---------- activity events ----------
CREATE TABLE IF NOT EXISTS activity_events (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  lab_id     TEXT REFERENCES labs (id) ON DELETE SET NULL,
  vulnerability_id TEXT REFERENCES vulnerabilities (id) ON DELETE SET NULL,
  label      TEXT,
  payload_json TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_type ON activity_events (user_id, event_type);

-- ---------- practice heatmap ----------
CREATE TABLE IF NOT EXISTS practice_heat (
  user_id       TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  practice_date TEXT NOT NULL,
  minutes       REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, practice_date)
);

-- ---------- blind practice ----------
CREATE TABLE IF NOT EXISTS blind_attempts (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  lab_id     TEXT REFERENCES labs (id) ON DELETE SET NULL,
  solved     INTEGER NOT NULL DEFAULT 0,
  identified INTEGER NOT NULL DEFAULT 0,
  family     TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_blind_attempts_user ON blind_attempts (user_id, created_at DESC);

-- ---------- bookmarks ----------
CREATE TABLE IF NOT EXISTS bookmarks (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  url        TEXT NOT NULL,
  title      TEXT NOT NULL,
  category   TEXT NOT NULL DEFAULT 'LEARNING',
  created_at TEXT NOT NULL,
  UNIQUE (user_id, url)
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks (user_id, created_at DESC);

-- ---------- workbench tabs ----------
CREATE TABLE IF NOT EXISTS workbench_tabs (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  url        TEXT NOT NULL,
  title      TEXT,
  category   TEXT,
  resource_id TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, seq)
);

-- ---------- CLI history ----------
CREATE TABLE IF NOT EXISTS cli_history (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  seq        INTEGER NOT NULL,
  command    TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (user_id, seq)
);

-- ---------- derived snapshots ----------
-- Derived values are stored for history and fast reads. Every write path that
-- could change them invalidates the affected rows, and the read path
-- recomputes when a snapshot is missing.
CREATE TABLE IF NOT EXISTS mastery_snapshots (
  id                TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  vulnerability_id  TEXT NOT NULL REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  score             INTEGER NOT NULL DEFAULT 0,
  bars_json         TEXT NOT NULL DEFAULT '{}',
  reqs_json         TEXT NOT NULL DEFAULT '{}',
  mastered          INTEGER NOT NULL DEFAULT 0,
  missing_json      TEXT NOT NULL DEFAULT '[]',
  avg_score         INTEGER NOT NULL DEFAULT 0,
  counts_json       TEXT NOT NULL DEFAULT '{}',
  hint_heavy        INTEGER NOT NULL DEFAULT 0,
  source            TEXT NOT NULL DEFAULT 'computed',
  computed_at       TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mastery_user ON mastery_snapshots (user_id, vulnerability_id);

CREATE TABLE IF NOT EXISTS weakness_snapshots (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  vulnerability_id TEXT REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  category     TEXT NOT NULL,
  severity     TEXT NOT NULL,
  why          TEXT,
  actions_json TEXT NOT NULL DEFAULT '[]',
  stats_json   TEXT NOT NULL DEFAULT '{}',
  computed_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_weakness_user ON weakness_snapshots (user_id, computed_at DESC);

-- ---------- orphan records ----------
-- Legacy records whose id is not in the catalogue are kept here rather than
-- discarded, so nothing the user typed is ever lost.
CREATE TABLE IF NOT EXISTS user_orphan_records (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id  TEXT NOT NULL,
  reason     TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orphans_user ON user_orphan_records (user_id, entity_type);
