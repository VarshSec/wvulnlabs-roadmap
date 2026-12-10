-- ============================================================
-- 0005_indexes_and_views.sql
-- Search, filtering and reporting indexes plus a few read-optimised views.
-- ============================================================

PRAGMA foreign_keys = ON;

-- ---------- catalogue search ----------
CREATE INDEX IF NOT EXISTS idx_labs_vuln ON labs (vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_labs_platform ON labs (platform_id);
CREATE INDEX IF NOT EXISTS idx_labs_type ON labs (lab_type);
CREATE INDEX IF NOT EXISTS idx_labs_resource_type ON labs (resource_type);
CREATE INDEX IF NOT EXISTS idx_labs_difficulty ON labs (difficulty);
CREATE INDEX IF NOT EXISTS idx_labs_environment ON labs (environment);
CREATE INDEX IF NOT EXISTS idx_labs_curriculum_day ON labs (curriculum_day);
CREATE INDEX IF NOT EXISTS idx_labs_variant ON labs (variant_id);

CREATE INDEX IF NOT EXISTS idx_vulns_family ON vulnerabilities (family_id);
CREATE INDEX IF NOT EXISTS idx_vulns_day ON vulnerabilities (curriculum_day);

CREATE INDEX IF NOT EXISTS idx_platforms_type ON platforms (platform_type);

-- ---------- join helpers ----------
CREATE INDEX IF NOT EXISTS idx_variants_vuln ON variants (vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_hunts_stage ON hunts (stage);
CREATE INDEX IF NOT EXISTS idx_hunts_vuln ON hunts (vulnerability_id);
CREATE INDEX IF NOT EXISTS idx_chains_target ON attack_chains (target_lab_id);

-- ---------- read views ----------
-- The catalogue as the API serves it: one row per lab with the display
-- fields already joined.
CREATE VIEW IF NOT EXISTS v_lab_catalog AS
SELECT
  l.id                AS id,
  l.title             AS title,
  l.url               AS url,
  l.vulnerability_id  AS vulnerability_id,
  v.name              AS vulnerability_name,
  v.tag               AS vulnerability_tag,
  l.family_id         AS family_id,
  c.name              AS family_name,
  l.platform_id       AS platform_id,
  l.platform_name     AS platform_name,
  p.color             AS platform_color,
  l.resource_type     AS resource_type,
  l.resource_note     AS resource_note,
  l.lab_type          AS lab_type,
  l.difficulty        AS difficulty,
  l.subtype           AS subtype,
  l.tags_json         AS tags_json,
  l.technology        AS technology,
  l.access_level      AS access_level,
  l.estimated_minutes AS estimated_minutes,
  l.environment       AS environment,
  l.is_local          AS is_local,
  l.individual_challenge AS individual_challenge,
  l.objective         AS objective,
  l.blind_brief       AS blind_brief,
  l.curriculum_day    AS curriculum_day,
  l.tier              AS tier,
  l.is_verified       AS is_verified,
  l.verified_source   AS verified_source,
  l.verification_date AS verification_date,
  l.verification_json AS verification_json,
  l.platform_url      AS platform_url,
  l.topic_url         AS topic_url,
  l.run_command       AS run_command,
  l.quality           AS quality,
  l.source_id         AS source_id,
  l.source_url        AS source_url
FROM labs l
JOIN vulnerabilities v ON v.id = l.vulnerability_id
JOIN platforms p       ON p.id = l.platform_id
LEFT JOIN categories c ON c.id = l.family_id;

-- A user's progress joined to the catalogue, for the dashboard and queue.
CREATE VIEW IF NOT EXISTS v_user_lab_progress AS
SELECT
  up.user_id        AS user_id,
  up.lab_id         AS lab_id,
  up.status         AS status,
  up.attempts       AS attempts,
  up.hints_used     AS hints_used,
  up.time_seconds   AS time_seconds,
  up.score          AS score,
  up.best_score     AS best_score,
  up.started_at     AS started_at,
  up.solved_at      AS solved_at,
  up.blind_revealed AS blind_revealed,
  up.review_done    AS review_done,
  l.title           AS title,
  l.url             AS url,
  l.vulnerability_id AS vulnerability_id,
  l.platform_id     AS platform_id,
  l.lab_type        AS lab_type,
  l.resource_type   AS resource_type,
  l.difficulty      AS difficulty,
  l.estimated_minutes AS estimated_minutes
FROM user_lab_progress up
JOIN labs l ON l.id = up.lab_id;

-- Reviews joined with the vulnerability name, for the review view.
CREATE VIEW IF NOT EXISTS v_user_reviews AS
SELECT
  r.id             AS id,
  r.user_id        AS user_id,
  r.vulnerability_id AS vulnerability_id,
  v.name           AS vulnerability_name,
  r.due_date       AS due_date,
  r.review_type    AS review_type,
  r.lab_id         AS lab_id,
  r.status         AS status,
  r.created_at     AS created_at,
  r.completed_at   AS completed_at
FROM scheduled_reviews r
JOIN vulnerabilities v ON v.id = r.vulnerability_id;
