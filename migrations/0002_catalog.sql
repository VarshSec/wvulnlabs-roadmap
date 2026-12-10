-- ============================================================
-- 0002_catalog.sql
-- The shared catalogue. Read-only for users; owned by the seeding pipeline.
--
-- Canonical identifiers from the original application are preserved:
--   labs.id                (e.g. 'sqli-2', 'juiceshop-001')
--   vulnerabilities.id     (the vulnerability key, e.g. 'xss-dom')
--   categories.id          (family id, e.g. 'injection')
--   platforms.id           (platform slug, e.g. 'portswigger')
-- ============================================================

PRAGMA foreign_keys = ON;

-- ---------- taxonomy ----------
CREATE TABLE IF NOT EXISTS categories (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS platforms (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  url            TEXT NOT NULL,
  platform_type  TEXT,
  access_level   TEXT,
  is_web         INTEGER NOT NULL DEFAULT 0,
  note           TEXT,
  color          TEXT,
  tier           TEXT,
  verified_source TEXT,
  verified_at    TEXT,
  source_url     TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vulnerabilities (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  tag            TEXT,
  family_id      TEXT REFERENCES categories (id),
  curriculum_day INTEGER,
  summary        TEXT,
  points_json    TEXT NOT NULL DEFAULT '[]',
  quiz_json      TEXT NOT NULL DEFAULT '[]',
  brief_json     TEXT,
  hints_json     TEXT NOT NULL DEFAULT '[]',
  method_text    TEXT,
  topic_url      TEXT,
  -- Taxonomy-only canonical ids have no lab backing.
  canonical_only INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS variants (
  id             TEXT PRIMARY KEY,
  vulnerability_id TEXT NOT NULL REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  note           TEXT
);

CREATE TABLE IF NOT EXISTS techniques (
  id   TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  note TEXT
);

-- ---------- labs ----------
CREATE TABLE IF NOT EXISTS labs (
  id                   TEXT PRIMARY KEY,
  title                TEXT NOT NULL,
  url                  TEXT,
  vulnerability_id     TEXT NOT NULL REFERENCES vulnerabilities (id),
  family_id            TEXT REFERENCES categories (id),
  platform_id          TEXT NOT NULL REFERENCES platforms (id),
  platform_name        TEXT,
  resource_type        TEXT NOT NULL DEFAULT 'LAB',
  resource_note        TEXT,
  lab_type             TEXT NOT NULL DEFAULT 'intermediate',
  difficulty           TEXT,
  category             TEXT,
  subtype              TEXT,
  technology           TEXT,
  access_level         TEXT,
  estimated_minutes    INTEGER,
  environment          TEXT,
  is_local             INTEGER NOT NULL DEFAULT 0,
  individual_challenge INTEGER NOT NULL DEFAULT 0,
  objective            TEXT,
  attack_surface_json  TEXT NOT NULL DEFAULT '[]',
  blind_brief          TEXT,
  curriculum_day       INTEGER,
  tier                 TEXT,
  tags_json            TEXT NOT NULL DEFAULT '[]',
  variant_id           TEXT REFERENCES variants (id),
  technique_ids_json   TEXT NOT NULL DEFAULT '[]',
  is_linked            INTEGER NOT NULL DEFAULT 0,
  is_verified          INTEGER NOT NULL DEFAULT 0,
  verified_source      TEXT,
  verification_date    TEXT,
  verification_json    TEXT,
  platform_url         TEXT,
  topic_url            TEXT,
  run_command          TEXT,
  quality              INTEGER,
  source_id            TEXT,
  source_url           TEXT,
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);

-- ---------- hunting / assessment content ----------
CREATE TABLE IF NOT EXISTS attack_chains (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  difficulty  TEXT,
  estimated_minutes INTEGER,
  target_lab_id TEXT REFERENCES labs (id) ON DELETE SET NULL,
  objective   TEXT,
  links_json  TEXT NOT NULL DEFAULT '[]',
  steps_json  TEXT NOT NULL DEFAULT '[]',
  why         TEXT
);

CREATE TABLE IF NOT EXISTS hunt_stages (
  id         TEXT PRIMARY KEY,
  num        TEXT,
  name       TEXT NOT NULL,
  goal       TEXT,
  mindset    TEXT,
  look_json  TEXT NOT NULL DEFAULT '[]',
  mistakes_json TEXT NOT NULL DEFAULT '[]',
  vulns_json TEXT NOT NULL DEFAULT '[]',
  exercise   TEXT
);

CREATE TABLE IF NOT EXISTS hunts (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  url         TEXT,
  vulnerability_id TEXT REFERENCES vulnerabilities (id) ON DELETE SET NULL,
  platform_id TEXT REFERENCES platforms (id) ON DELETE SET NULL,
  stage       TEXT,
  skills_json TEXT NOT NULL DEFAULT '[]',
  technology  TEXT,
  objective   TEXT,
  difficulty  TEXT,
  estimated_minutes INTEGER,
  run_command TEXT,
  verified_source TEXT
);

CREATE TABLE IF NOT EXISTS assessments (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  objective   TEXT,
  difficulty  TEXT,
  estimated_minutes INTEGER,
  phases_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS bug_hunter_targets (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  url         TEXT,
  objective   TEXT,
  difficulty  TEXT,
  estimated_minutes INTEGER
);

CREATE TABLE IF NOT EXISTS workbench_resources (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  url            TEXT NOT NULL,
  category       TEXT NOT NULL,
  iframe_allowed TEXT NOT NULL DEFAULT 'unknown',
  is_neutral     INTEGER NOT NULL DEFAULT 0,
  vulns_json     TEXT NOT NULL DEFAULT '[]',
  verified_at    TEXT
);

-- ---------- relationship tables ----------
CREATE TABLE IF NOT EXISTS vuln_techniques (
  vulnerability_id TEXT NOT NULL REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  technique_id     TEXT NOT NULL REFERENCES techniques (id) ON DELETE CASCADE,
  PRIMARY KEY (vulnerability_id, technique_id)
);

CREATE TABLE IF NOT EXISTS vuln_prerequisites (
  vulnerability_id TEXT NOT NULL REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  prerequisite_id  TEXT NOT NULL REFERENCES vulnerabilities (id) ON DELETE CASCADE,
  PRIMARY KEY (vulnerability_id, prerequisite_id)
);

-- ---------- catalogue metadata ----------
CREATE TABLE IF NOT EXISTS catalog_meta (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
