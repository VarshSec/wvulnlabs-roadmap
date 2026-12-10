# Database Schema — Cloudflare D1

**Phase C deliverable.** The schema is defined by the versioned SQL files in
`migrations/`. This document explains the relationships and the decisions.

```
migrations/
├─ 0001_core_schema.sql          users, sessions, preferences, rate limits, backups
├─ 0002_catalog.sql             categories, platforms, vulnerabilities, labs, hunting
├─ 0003_progress.sql            every per-user progress table
├─ 0004_sources.sql             external source metadata + the sync ledger
└─ 0005_indexes_and_views.sql   indexes and the read views
```

**Conventions**

- Primary keys are stable strings. The catalogue reuses the original
  application's ids verbatim (`labs.id` = `sqli-2` / `juiceshop-001`,
  `vulnerabilities.id` = `xss-dom`, `categories.id` = `injection`).
- Every timestamp is an **ISO-8601 UTC string** (`2026-10-20T06:31:14.512Z`).
  The legacy `epoch milliseconds` are converted on import.
- Every private table has `user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
  and a leading index on `user_id`.
- Foreign keys are enforced. `PRAGMA foreign_keys = ON` is a no-op in D1 — it is
  already on — and the statement is kept in the migration for clarity.
- JSON is used only for genuinely flexible metadata (a note body, a quiz, a
  reflection). Anything that is queried, filtered or joined is a real column.

---

## 1. Relationship diagram

```
                       ┌──────────────┐
                       │    users     │  id, email, password_hash
                       └──────┬───────┘
        ┌──────────────────────┼───────────────────────────┐
        │                      │                           │
 ┌──────▼──────┐      ┌────────▼────────┐         ┌────────▼────────┐
 │  sessions   │      │ user_preferences│         │  user_backups   │
 │ token_hash  │      │ goals, timers   │         │ pre-import JSON │
 └─────────────┘      └─────────────────┘         └─────────────────┘
        │
        │  user_id
        ▼
 ┌──────────────────────────────────────────────────────────────────┐
 │  user_lab_progress  ──1:1──▶  user_notes                        │
 │  user_vulnerability_progress ──1:N──▶ knowledge_checks            │
 │  practice_sessions  ──1:N──▶ practice_attempts, hint_events     │
 │  scheduled_reviews                                              │
 │  writeups, activity_events, practice_heat, blind_attempts,      │
 │  bookmarks, workbench_tabs, cli_history                         │
 │  mastery_snapshots, weakness_snapshots (derived)                 │
 │  user_orphan_records (never silently discarded)                  │
 └──────────────────────────────────────────────────────────────────┘

              ── read-only, shared ──

 ┌───────────────┐        ┌────────────────┐        ┌──────────────┐
 │ vulnerabilities│◀──────│      labs      │───────▶│  platforms   │
 │  id (key)     │ 1:N    │  id            │  N:1   │  id (slug)   │
 │  family_id ───┼──▶ categories           │        └──────────────┘
 └───────┬───────┘
         │ 1:N
   ┌─────▼──────┐      ┌────────────┐
   │  variants  │      │ techniques │  (vuln_techniques joins them)
   └────────────┘      └────────────┘

 ┌────────────────┐  ┌──────────────────┐  ┌────────────────────────┐
 │ attack_chains  │  │  hunt_stages    │  │ workbench_resources    │
 └────────────────┘  │  hunts          │  └────────────────────────┘
                      └──────────────────┘
```

---

## 2. Core tables (`0001`)

### `users`
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | `usr_<32 hex>` |
| `email` | TEXT UNIQUE | normalised to lowercase |
| `password_hash` | TEXT | `pbkdf2_sha256$<iterations>$<salt>$<hash>` — never the password |
| `created_at` / `updated_at` / `last_login_at` | TEXT | ISO-8601 UTC |
| `is_active` | INTEGER | 0 disables the account |

### `sessions`
| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | |
| `user_id` | TEXT FK | `ON DELETE CASCADE` |
| `token_hash` | TEXT UNIQUE | **SHA-256 of the token**, not the token |
| `csrf_hash` | TEXT | SHA-256 of the CSRF token |
| `expires_at` | TEXT | 30-day TTL |
| `revoked_at` | TEXT | set on sign-out |

Only the hash is stored, so a database dump yields no usable session token.

### `user_preferences`
One row per user: `goals_json`, `hidden_gems`, `daily_goal_minutes`,
`auto_start_timer`, `show_hints`, `last_platform`, `seeded`, `blind_recent_json`,
`blind_last_target`, `default_practice_mode`.

`goals` is a short list of vulnerability keys that is always read whole — a
legitimate JSON column.

### `rate_limits`
Fixed-window counters, PK `(bucket, window_start)`. Buckets are
`register:<ip>`, `login:<ip>`, `sync:<provider>`.

### `user_backups`
A full JSON snapshot of a user's data, written **before** any destructive
import. This is what makes the import reversible.

---

## 3. Catalogue tables (`0002`)

### `vulnerabilities`
`id` (the vulnerability key), `name`, `tag`, `family_id` → `categories`,
`curriculum_day`, `summary`, `points_json`, `quiz_json`, `brief_json`,
`hints_json`, `method_text`, `topic_url`, `canonical_only`.

`canonical_only = 1` marks the 19 taxonomy-only ids (from the original's
`CANON_EXTRA`) that have no lab backing. They are counted as canonical
vulnerabilities but never as progress.

### `labs`
The big one. Column groups:

| Group | Columns |
|---|---|
| Identity | `id`, `title`, `url` |
| Classification | `vulnerability_id`, `family_id`, `category`, `subtype`, `variant_id` |
| Placement | `platform_id`, `platform_name`, `platform_url`, `topic_url`, `run_command` |
| Practice | `lab_type`, `difficulty`, `access_level`, `estimated_minutes`, `environment`, `is_local` |
| Classification | `resource_type`, `resource_note`, `individual_challenge` |
| Teaching | `objective`, `attack_surface_json`, `blind_brief`, `curriculum_day` |
| Provenance | `is_linked`, `is_verified`, `verified_source`, `verification_date`, `verification_json`, `source_id`, `source_url` |

`resource_type` is one of `LAB`, `POOL`, `PROJECT`, `BOX`, `WARGAME`, `MISSION`,
`ASSESSMENT`, `HUNT`. **Only `LAB` counts as an individual lab** — the same
honesty rule the original application applied.

`blind_brief` holds the label-free description shown in blind mode. The API
strips the vulnerability metadata from a blind lab until the user reveals it.

### `platforms`
`id` (slug), `name`, `url`, `platform_type`, `access_level`, `is_web`, `note`,
`color`, `tier`, `verified_source`, `verified_at`, `source_url`.

The seed merges the original's two registries (a 112-entry directory and a
25-entry metadata map) by display name, producing **117 rows**. 19 are
referenced by labs. Both registries are preserved — finding #4 in
`docs/FEATURE_INVENTORY.md`.

### Relationship tables
- `variants` — `id`, `vulnerability_id`, `name`, `note`
- `techniques` — `id`, `name`, `note`
- `vuln_techniques` — `(vulnerability_id, technique_id)` composite PK
- `vuln_prerequisites` — `(vulnerability_id, prerequisite_id)` composite PK
  (the original's `kg` knowledge graph)

### Hunting content
`attack_chains`, `hunt_stages`, `hunts`, `assessments`, `bug_hunter_targets`,
`workbench_resources`. All read-only, shared.

### `catalog_meta`
Key/value metadata: `seeded_at`, `source`, `counts`, `review_types`.

---

## 4. Progress tables (`0003`)

| Table | Purpose | Key columns |
|---|---|---|
| `user_lab_progress` | Per-lab progress | `status` (checked enum), `attempts`, `hints_used`, `time_seconds`, `score`, `best_score`, `started_at`, `solved_at`, `blind_revealed`, `review_done` |
| `user_notes` | The six structured note fields | `hypothesis`, `observations`, `requests`, `payloads`, `endpoints`, `evidence` |
| `hint_events` | One row per hint used | `seq`, `label`, `hint_index` |
| `user_vulnerability_progress` | Per-vulnerability progress | `concept_read`, `mastered`, `mastered_at` |
| `knowledge_checks` | One row per check | `score`, `passed`, `taken_at` |
| `practice_sessions` | The live practice session | `practice_mode`, `status`, `accumulated_seconds`, `running_since`, `hints_used`, `notes_json`, `evidence_json`, `score`, `reflection_json` |
| `practice_attempts` | The attempt log | `client_attempt_id` (UNIQUE per user), `time_seconds`, `hints_used`, `score`, `notes_json`, `reflection_json` |
| `scheduled_reviews` | The spaced-repetition schedule | `due_date`, `review_type`, `lab_id`, `status` |
| `writeups` | The personal knowledge base | `legacy_id`, `title`, `vulnerability_id`, `body_json`, `tags_json` |
| `activity_events` | The activity log | `seq`, `event_type`, `lab_id`, `vulnerability_id`, `label`, `payload_json` |
| `practice_heat` | The practice heatmap | `(user_id, practice_date)` PK, `minutes` |
| `blind_attempts` | Blind-mode attempts | `seq`, `lab_id`, `solved`, `identified`, `family` |
| `bookmarks` | Workbench bookmarks | `url` (UNIQUE per user), `title`, `category` |
| `workbench_tabs` | Open workbench tabs | `seq`, `url`, `title`, `resource_id` |
| `cli_history` | CLI command history | `seq`, `command` |
| `mastery_snapshots` | Derived mastery | `score`, `bars_json`, `reqs_json`, `mastered`, `missing_json`, `counts_json`, `hint_heavy`, `source` |
| `weakness_snapshots` | Derived weaknesses | `category`, `severity`, `why`, `actions_json`, `stats_json` |
| `user_orphan_records` | Records that no longer match the catalogue | `entity_type`, `entity_id`, `reason`, `payload_json` |

### Why `client_attempt_id` exists
A replayed request must not create a second attempt. `UNIQUE (user_id,
client_attempt_id)` makes the insert an upsert, so a client that retries after
a network timeout is safe.

### Derived values
`mastery_snapshots` and `weakness_snapshots` are **derived**. They are written
for history and for fast dashboard reads, but every write path that could
change them invalidates the affected rows, and the read path recomputes when a
snapshot is missing. The `source` column records whether a snapshot was
`computed` or came from a `legacy_import`.

### The orphan table
A legacy record whose id is no longer in the catalogue is written to
`user_orphan_records` rather than discarded. **Nothing the user typed is ever
lost.**

---

## 5. Source tables (`0004`)

| Table | Contents |
|---|---|
| `sources` | The provider registry (`id`, `label`, `homepage`, `docs_url`, `api_base`, `requires_secret`) |
| `lab_sources` | Per-lab attribution: `source_url`, `checked_at`, `http_status`, `final_url` |
| `platform_sources` | The same, per platform |
| `cve_records` | NVD metadata: `summary`, `published_at`, `last_modified_at`, `status`, `cvss_*`, `cwe_ids_json`, `affected_products_json` |
| `cve_references` | The CVE's own reference URLs |
| `github_advisories` | `ghsa_id`, `cve_id`, `severity`, `record_kind`, `cvss_*`, `repo_full_name` |
| `github_repositories` | Repository metadata |
| `owasp_projects` | Project URL, latest release, `checked_at` |
| `source_sync_runs` | The sync ledger: `mode`, `status`, `records_seen/written/skipped`, `next_cursor`, `error_code` |

**A missing value is `NULL`, never a fabricated zero.** A CVE with no CVSS
metric stores `cvss_score = NULL`.

`record_kind` distinguishes `official_advisory`, `repository` and `community` —
the brief requires the distinction to be preserved rather than flattened.

---

## 6. Indexes and views (`0005`)

### Indexes
- Catalogue: `labs(vulnerability_id)`, `labs(platform_id)`, `labs(lab_type)`,
  `labs(resource_type)`, `labs(difficulty)`, `labs(environment)`,
  `labs(curriculum_day)`, `labs(variant_id)`, `vulnerabilities(family_id)`.
- Progress: `user_lab_progress(user_id, status)`, `user_lab_progress(lab_id)`,
  `hint_events(user_id, created_at DESC)`,
  `practice_attempts(user_id, created_at DESC)`,
  `practice_attempts(user_id, lab_id)`,
  `practice_attempts(user_id, vulnerability_id)`,
  `scheduled_reviews(user_id, status, due_date)`,
  `writeups(user_id, updated_at DESC)`,
  `activity_events(user_id, created_at DESC)`, and one per collection.
- Sources: `cve_records(last_modified_at DESC)`, `cve_records(cvss_severity)`,
  `github_advisories(repo_full_name)`, `source_sync_runs(source_id, started_at DESC)`.

### Views

| View | Purpose |
|---|---|
| `v_lab_catalog` | The catalogue with the vulnerability, family and platform already joined. The API's `GET /labs` selects from it. |
| `v_user_lab_progress` | A user's progress joined to the catalogue — the queue and dashboard read this. |
| `v_user_reviews` | Reviews joined with the vulnerability name. |

> The view's column names are what the API's `WHERE` clauses use. The search
> predicates run against `v_lab_catalog l`, so they reference `l.vulnerability_name`
> and `l.platform_name` — not the base tables' aliases. An integration test
> covers this.

---

## 7. Ownership rules

1. Every private table has `user_id NOT NULL` with a cascade delete.
2. Every private query filters on `WHERE user_id = ?` with the **server-derived**
   id. `userId` is never accepted from a request body.
3. Every private **write** re-checks ownership with an explicit
   `WHERE id = ? AND user_id = ?`, so a guessed id returns `404` rather than
   touching someone else's row.
4. The catalogue is read-only for users. Only the seed and the sync workers
   write to it.
5. `GET /api/v1/labs/:id` strips the vulnerability metadata from a blind lab
   until the user reveals it.

---

## 8. Retention

| Data | Policy |
|---|---|
| `activity_events` | The legacy app capped the log at 600 entries; the import respects that cap. The table itself has no automatic expiry. |
| `practice_attempts` | The legacy app capped it at 500; the import respects that. |
| `sessions` | Expired sessions are removed by a scheduled cleanup (or a manual `DELETE FROM sessions WHERE expires_at < ?`). |
| `rate_limits` | Old windows are pruned opportunistically. |
| `user_backups` | Kept so an import can be reversed. Delete manually once the import is verified. |
| `user_orphan_records` | Kept so nothing is lost; safe to delete once the catalogue catches up. |

Nothing in the progress tables is deleted automatically — the brief requires
that existing user data is never silently discarded.
