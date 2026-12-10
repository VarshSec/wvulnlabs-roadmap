-- ============================================================
-- 0004_sources.sql
-- External source metadata and the synchronisation ledger.
--
-- Only provider-owned columns live here. The catalogue's own pedagogical
-- fields are never overwritten by a sync.
-- ============================================================

PRAGMA foreign_keys = ON;

-- ---------- source registry ----------
CREATE TABLE IF NOT EXISTS sources (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  homepage    TEXT,
  docs_url    TEXT,
  api_base    TEXT,
  requires_secret TEXT,
  created_at  TEXT NOT NULL
);

-- ---------- per-lab source attribution ----------
CREATE TABLE IF NOT EXISTS lab_sources (
  id          TEXT PRIMARY KEY,
  lab_id      TEXT NOT NULL REFERENCES labs (id) ON DELETE CASCADE,
  source_id   TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  source_url  TEXT NOT NULL,
  source_type TEXT,
  checked_at  TEXT,
  http_status INTEGER,
  final_url   TEXT,
  notes       TEXT,
  UNIQUE (lab_id, source_id)
);

CREATE INDEX IF NOT EXISTS idx_lab_sources_lab ON lab_sources (lab_id);
CREATE INDEX IF NOT EXISTS idx_lab_sources_source ON lab_sources (source_id, checked_at DESC);

CREATE TABLE IF NOT EXISTS platform_sources (
  id          TEXT PRIMARY KEY,
  platform_id TEXT NOT NULL REFERENCES platforms (id) ON DELETE CASCADE,
  source_id   TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  source_url  TEXT NOT NULL,
  checked_at  TEXT,
  http_status INTEGER,
  final_url   TEXT,
  notes       TEXT,
  UNIQUE (platform_id, source_id)
);

-- ---------- NVD / CVE ----------
CREATE TABLE IF NOT EXISTS cve_records (
  cve_id                TEXT PRIMARY KEY,
  summary               TEXT,
  description           TEXT,
  published_at          TEXT,
  last_modified_at      TEXT,
  status                TEXT,
  cvss_version          TEXT,
  cvss_score            REAL,
  cvss_severity         TEXT,
  cvss_vector           TEXT,
  cwe_ids_json          TEXT NOT NULL DEFAULT '[]',
  affected_products_json TEXT NOT NULL DEFAULT '[]',
  source_id             TEXT NOT NULL REFERENCES sources (id) ON DELETE RESTRICT,
  synced_at             TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cve_modified ON cve_records (last_modified_at DESC);
CREATE INDEX IF NOT EXISTS idx_cve_severity ON cve_records (cvss_severity);

CREATE TABLE IF NOT EXISTS cve_references (
  id           TEXT PRIMARY KEY,
  cve_id       TEXT NOT NULL REFERENCES cve_records (cve_id) ON DELETE CASCADE,
  url          TEXT NOT NULL,
  source       TEXT,
  tags_json    TEXT NOT NULL DEFAULT '[]',
  synced_at    TEXT NOT NULL,
  UNIQUE (cve_id, url)
);

CREATE INDEX IF NOT EXISTS idx_cve_refs_cve ON cve_references (cve_id);

-- ---------- GitHub ----------
-- `record_kind` distinguishes official advisories from repository metadata and
-- community submissions.
CREATE TABLE IF NOT EXISTS github_advisories (
  id             TEXT PRIMARY KEY,
  ghsa_id        TEXT NOT NULL UNIQUE,
  cve_id         TEXT,
  summary        TEXT,
  description    TEXT,
  severity       TEXT,
  advisory_type  TEXT,
  record_kind    TEXT NOT NULL DEFAULT 'community'
                   CHECK (record_kind IN ('official_advisory', 'repository', 'community')),
  cvss_score     REAL,
  cvss_vector    TEXT,
  repo_full_name TEXT,
  url            TEXT,
  published_at   TEXT,
  updated_at     TEXT,
  source_id      TEXT NOT NULL REFERENCES sources (id) ON DELETE RESTRICT,
  synced_at      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gh_adv_repo ON github_advisories (repo_full_name);
CREATE INDEX IF NOT EXISTS idx_gh_adv_cve ON github_advisories (cve_id);

CREATE TABLE IF NOT EXISTS github_repositories (
  id             TEXT PRIMARY KEY,
  full_name      TEXT NOT NULL UNIQUE,
  description    TEXT,
  html_url       TEXT,
  default_branch TEXT,
  language       TEXT,
  stargazers_count INTEGER,
  license        TEXT,
  pushed_at      TEXT,
  archived       INTEGER NOT NULL DEFAULT 0,
  source_id      TEXT NOT NULL REFERENCES sources (id) ON DELETE RESTRICT,
  synced_at      TEXT NOT NULL
);

-- ---------- OWASP projects ----------
CREATE TABLE IF NOT EXISTS owasp_projects (
  id             TEXT PRIMARY KEY,
  slug           TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  project_url    TEXT NOT NULL,
  latest_release TEXT,
  released_at    TEXT,
  checked_at     TEXT,
  http_status    INTEGER,
  source_id      TEXT NOT NULL REFERENCES sources (id) ON DELETE RESTRICT,
  synced_at      TEXT NOT NULL
);

-- ---------- synchronisation ledger ----------
CREATE TABLE IF NOT EXISTS source_sync_runs (
  id              TEXT PRIMARY KEY,
  source_id       TEXT NOT NULL REFERENCES sources (id) ON DELETE CASCADE,
  mode            TEXT NOT NULL DEFAULT 'incremental',
  status          TEXT NOT NULL DEFAULT 'running'
                    CHECK (status IN ('running', 'success', 'partial', 'failed')),
  started_at      TEXT NOT NULL,
  finished_at     TEXT,
  records_seen    INTEGER NOT NULL DEFAULT 0,
  records_written INTEGER NOT NULL DEFAULT 0,
  records_skipped INTEGER NOT NULL DEFAULT 0,
  next_cursor     TEXT,
  error_code      TEXT,
  error_message   TEXT,
  triggered_by    TEXT,
  UNIQUE (id)
);

CREATE INDEX IF NOT EXISTS idx_sync_runs_source ON source_sync_runs (source_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_runs_status ON source_sync_runs (status, started_at DESC);
