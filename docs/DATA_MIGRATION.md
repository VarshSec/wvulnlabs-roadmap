# Data Migration — legacy `localStorage` state → Cloudflare D1

**Phase A deliverable.** Defines how the existing browser state becomes relational rows,
how it is validated, and how it is reconciled.

---

## 1. Source of truth about the legacy state

Everything below is derived from the **actual source**, not assumptions:

| Fact | Evidence |
|---|---|
| Current key | `const STORE_KEY = 'wvlabos_state_v1'` (source line 2835) |
| Legacy key | `const LEGACY_KEY = 'cmc_labos_v1'` (source line 2836) |
| Current version | `const STATE_VERSION = 7` (source line 2837) |
| Load order | `loadState()` tries `wvlabos_state_v1` → `migrateState(JSON.parse(...))`; on a JSON error it falls through to `cmc_labos_v1` → `fromLegacy(...)`; if neither exists → `defaultState()` (source 2940–2951) |
| Migration entry | `migrateState(raw)` (source 2873) |
| Legacy converter | `fromLegacy(legacy)` (source 2907) |

Both keys are read; **neither is deleted by the migration**. The original browser data
stays untouched until the import is verified.

---

## 2. The complete legacy shape

### 2.1 Current key — `wvlabos_state_v1` (version 7)

```jsonc
{
  "version": 7,
  "createdAt": 1730000000000,
  "labs": {
    "sqli-2": {
      "status": "solved",          // available | in_progress | solved | failed
      "attempts": 2,
      "hints": 1,
      "hintLog": [ /* … */ ],
      "time": 1830,                 // seconds
      "score": 84,
      "bestScore": 84,
      "startedAt": 1730000100000,
      "solvedAt": 1730000900000,
      "blindRevealed": false,
      "reviewDone": false,
      "notes": {
        "hypothesis": "", "observations": "", "requests": "",
        "payloads": "", "endpoints": "", "evidence": ""
      },
      "log": [ { "t": "14:32", "m": "Session started" } ]
    }
  },
  "vulnerabilities": {
    "sqli": {
      "conceptRead": true,
      "checks": [ { "at": 1730001000000, "score": 80, "passed": true } ],
      "mastered": false,
      "masteredAt": null,
      "writeupIds": []
    }
  },
  "mastery":    { "sqli": { /* cached MasterySnapshot */ } },
  "attempts":   [ { /* Attempt */ } ],
  "reviews":    [ { /* Review */ } ],
  "weaknesses": [ { /* Weakness snapshot */ } ],
  "writeups":   [ { /* Writeup */ } ],
  "history":    [ { "t": 1730000000000, "type": "solved", "…": "…" } ],
  "preferences": {
    "goals": [], "hiddenGems": false, "dailyGoalMinutes": 30,
    "autoStartTimer": true, "showHints": false, "lastPlatform": null, "seeded": false
  },
  "currentSession": {
    "labId": "xsss-1", "practiceMode": "blind",
    "startedAt": 1730000000000, "accumulated": 120, "running": false, "tickStart": 0
  },
  "heat": { "2026-10-01": 42.5 },
  "blind": { "attempts": [], "recent": [], "lastTargetId": null },
  "workbench": { "bookmarks": [], "tabs": [], "lastUrl": null, "lastResourceId": null, "activeTabId": null },
  "cli": { "history": [], "open": false }
}
```

### 2.2 Legacy key — `cmc_labos_v1`

Per `fromLegacy()`:

```jsonc
{
  "hiddenGems": false,
  "lastPlatform": null,
  "heat": { "2026-01-01": 30 },
  "labs": {
    "<id>": {
      "status": "solved", "attempts": 1, "hints": 0, "time": 600,
      "score": 70, "startedAt": 0, "solvedAt": 0,
      "blindRevealed": false, "log": [], "note": "free text"
    }
  },
  "vuln": {
    "<vk>": { "learnRead": true, "knowScore": 80, "knowPassed": true, "mastered": false, "masteredAt": null }
  },
  "reviews": [ { "vk": "sqli", "due": "2026-01-05", "labId": null } ]
}
```

---

## 3. Mapping to the D1 schema

### 3.1 `labs` → `user_lab_progress`

| Legacy field | Column | Type | Transform |
|---|---|---|---|
| `labs[id].status` | `status` | `TEXT` | enum check `available|in_progress|solved|failed`; unknown → `available` |
| `labs[id].attempts` | `attempts` | `INTEGER` | default 0 |
| `labs[id].hints` | `hints` | `INTEGER` | default 0 |
| `labs[id].time` | `time_seconds` | `INTEGER` | seconds, default 0 |
| `labs[id].score` | `score` | `INTEGER` | nullable, clamp 0–100 |
| `labs[id].bestScore` | `best_score` | `INTEGER` | nullable; `max(score, bestScore)` |
| `labs[id].startedAt` | `started_at` | `TEXT` | epoch ms → ISO-8601 UTC |
| `labs[id].solvedAt` | `solved_at` | `TEXT` | epoch ms → ISO-8601 UTC |
| `labs[id].blindRevealed` | `blind_revealed` | `INTEGER` | 0/1 |
| `labs[id].reviewDone` | `review_done` | `INTEGER` | 0/1 |
| `labs[id].notes` | → `user_notes` (separate row) | | 6 text fields |
| `labs[id].hintLog` | → `hint_events` | | one row each |
| `labs[id].log` | → `activity_events` | | one row each |

`user_lab_progress` PK is `(user_id, lab_id)`; `lab_id` is a **FK to `labs.id`**.
A legacy `labs[id]` whose id is not in the catalog is **not silently dropped** — it is
written to `user_orphan_records` and reported (§6).

### 3.2 `vulnerabilities` → `user_vulnerability_progress`

| Legacy | Column |
|---|---|
| `conceptRead` | `concept_read` (0/1) |
| `mastered` | `mastered` (0/1) |
| `masteredAt` | `mastered_at` |
| `checks[]` | → `knowledge_checks` (`user_id, vulnerability_key, score, passed, taken_at`) |
| `writeupIds[]` | resolved against `writeups.id`; unmatched ids recorded in the import report |

### 3.3 `attempts` → `practice_attempts`

| Legacy | Column |
|---|---|
| `vk` | `vulnerability_key` |
| `labId` | `lab_id` |
| `time` | `time_seconds` |
| `hints` | `hints_used` |
| `notes` | `notes_json` (JSON column) |
| `reflect` | `reflection` (JSON column) |
| `practiceMode` | `practice_mode` (`guided|intermediate|blind`) |
| — | `client_attempt_id` — generated deterministically for the import so re-imports are idempotent: `legacy:<sha1(userId|labId|startedAt|attempts)>` |
| — | `created_at` — from the legacy timestamp, or `imported_at` when absent |

`reflect` is stored as JSON because its shape is genuinely flexible
(`found, rootcause, surface, method, payload, impact, why`) and it is never queried
field-by-field.

### 3.4 `reviews` → `scheduled_reviews`

| Legacy | Column |
|---|---|
| `id` (`rv_<vk>_<due>`) | `id` (TEXT, stable — the legacy id is preserved so links keep working) |
| `vk` | `vulnerability_key` |
| `due` | `due_date` (ISO date) |
| `type` | `review_type` |
| `labId` | `lab_id` |
| `status` | `status` |
| `createdAt` / `completedAt` | `created_at` / `completed_at` |

### 3.5 `writeups` → `writeups`

The legacy writeup body is a set of free-text fields. It is stored in a
`body_json` JSON column **and** mirrored into first-class columns
(`title`, `vulnerability_key`, `tags`) because those two are queried and filtered.
The markdown rendering is produced on demand, not stored.

### 3.6 `history` → `activity_events`

| Legacy | Column |
|---|---|
| `t` | `created_at` |
| `type` | `event_type` |
| `labId` | `lab_id` |
| `vk` | `vulnerability_key` |
| `label` | `label` |
| anything else | `payload_json` |

`history` is capped at 600 entries in the legacy app; the import respects that cap and
reports it.

### 3.7 `preferences` → `user_preferences`

One row per user. `goals` is stored as a JSON array (a short list of vulnerability keys
that is always read whole and never filtered in SQL) — this is a legitimate use of a
JSON column.

### 3.8 `currentSession` → `practice_sessions`

| Legacy | Column |
|---|---|
| `labId` | `lab_id` |
| `practiceMode` | `practice_mode` |
| `startedAt` | `started_at` |
| `accumulated` | `accumulated_seconds` |
| `running` | `status` (`active`/`paused`/`completed`/`abandoned`) |
| `tickStart` | `running_since` |

A session that was `running` at export time is imported as **`paused`**, with
`running_since = NULL`. Elapsed time while the browser was closed is **not** invented.
This is the single most important correctness rule in the whole migration.

### 3.9 `heat` → `practice_heat`

`{ "2026-10-01": 42.5 }` → one row per date with `minutes REAL`.
`heat` values are fractional minutes; the legacy `addPracticeSeconds` adds `sec/60`.
Rounding to 2 decimals preserves the original values exactly.

### 3.10 `blind` → `blind_attempts` + `blind_state`

`blind.attempts[]` → `blind_attempts` (one row per attempt:
`lab_id`, `solved`, `identified`, `family`, `created_at`).
`blind.recent[]` and `blind.lastTargetId` → `user_preferences.blind_recent_json` and
`user_preferences.blind_last_target_id`.

### 3.11 `workbench` → `bookmarks` + `workbench_tabs`

| Legacy | Destination |
|---|---|
| `bookmarks[]` (`{url, title, category}`) | `bookmarks` rows — **each URL is re-validated against the scheme allow-list** (`http`/`https` only). A bookmark with an unsafe scheme is **skipped and reported**, not imported. |
| `tabs[]` | `workbench_tabs` |
| `lastUrl`, `lastResourceId`, `activeTabId` | `user_preferences` |

### 3.12 `cli` → `cli_history`

`cli.history[]` → `cli_history` (capped at 200 rows). `cli.open` is transient UI state
and is **not** persisted.

### 3.13 `mastery` / `weaknesses` → snapshots

`mastery[vk]` and `weaknesses[]` are **derived**. On import they are:
1. stored into `mastery_snapshots` / `weakness_snapshots` with
   `source='legacy_import'` for audit, and
2. **recomputed** from the imported facts by the shared engine.

If the recomputed value differs from the legacy stored value, the discrepancy is
recorded in the import report under `mastery_divergences` — it is never silently
overwritten, and the recomputed value wins because it is derived from the facts.

---

## 4. The migration pipeline

```
  [browser localStorage]          [user-uploaded JSON]
        │                                   │
        │ tools/legacy-export.html          │ POST /api/v1/me/import
        │ (standalone page, reads the old   │ (Content-Type: application/json,
        │  key, writes a file — no quota)  │  2 MB cap, CSRF header)
        ▼                                   ▼
   backup JSON  ────────────────►  ┌───────────────────────────┐
   (untouched original stays)      │ 1. size + media-type check │
                                   │ 2. JSON parse             │
                                   │ 3. schema validation      │
                                   │ 4. version detection      │
                                   │ 5. dry-run mapping        │
                                   │ 6. BACKUP (pre-import)    │
                                   │ 7. transaction import     │
                                   │ 8. recompute derived      │
                                   │ 9. reconcile + report     │
                                   └───────────────────────────┘
                                              │
                                              ▼
                                     import_report.json
```

### 4.1 Step 1–4: intake validation

| Check | Failure |
|---|---|
| `Content-Type` is `application/json` | `415 unsupported_media_type` |
| Body ≤ 2 MB | `413 payload_too_large` |
| Parses as JSON | `400 validation_failed` |
| Root is an object | `400 validation_failed` |
| Has `labs` **or** `vulnerabilities` **or** `vuln` | `400 validation_failed` (mirrors the legacy app's own check at source 6250) |
| `version` present and ≤ 7 | `409 conflict` with the detected version |
| Key detection | `labs`+`vulnerabilities` → v7 shape; `vuln` → legacy `cmc_labos_v1` shape |

A v7 payload is run through a **server-side port of `migrateState()`** first — the same
repair rules the browser app applies — so the importer sees a normalised object.

### 4.2 Step 5: dry run

The importer always runs a **dry run first** and returns a report *before* writing:

```jsonc
{
  "mode": "dry_run",
  "detectedVersion": 7,
  "detectedShape": "wvlabos_state_v1",
  "counts": {
    "labs": 84, "notes": 84, "hintEvents": 21, "attempts": 37,
    "reviews": 12, "writeups": 5, "history": 214, "heatDays": 18,
    "preferences": 1, "blindAttempts": 3, "bookmarks": 6, "activeSessions": 1
  },
  "skipped": [ { "kind": "unknown_lab_id", "id": "legacy-xyz", "reason": "not in catalog" } ],
  "failed":  [],
  "warnings": [ { "kind": "legacy_score_out_of_range", "id": "sqli-2", "value": 140 } ]
}
```

The client shows this report and requires an explicit **confirm** before the write.

### 4.3 Step 6: backup before change

Before any write, the current D1 state for the user is exported to
`user_backups` (a JSON blob row) and the backup id is returned in the final report.
A failed import can be rolled back with `POST /api/v1/me/import` `mode: 'restore'`
and the backup id.

### 4.4 Step 7: transaction import

D1 runs each statement in an implicit transaction per `batch()` call; explicit
`BEGIN`/`COMMIT` is **not** supported in D1's Workers binding, so the importer uses
`db.batch([...])` which D1 executes as a single atomic transaction. If any statement
fails, the whole batch is rolled back.

Rows are inserted in dependency order:
`user_preferences` → `user_lab_progress` → `user_notes` → `hint_events` →
`activity_events` → `practice_attempts` → `knowledge_checks` →
`user_vulnerability_progress` → `scheduled_reviews` → `writeups` → `bookmarks` →
`practice_heat` → `blind_attempts` → `practice_sessions`.

### 4.5 Idempotency / duplicate detection

| Rule | Implementation |
|---|---|
| Attempt rows | `UNIQUE(user_id, client_attempt_id)`; a legacy-derived deterministic id makes re-import a no-op |
| Reviews | The legacy id `rv_<vk>_<due>` is the primary key → re-import upserts the same row |
| Notes / lab progress | `UPSERT` on `(user_id, lab_id)` |
| Writeups | `UNIQUE(user_id, legacy_id)` when the legacy writeup carries an id; otherwise a content hash |
| Heat | `UPSERT` on `(user_id, practice_date)` — values are absolute, not additive, so re-import is safe |
| Bookmarks | `UNIQUE(user_id, url)` |
| Sessions | A new import does **not** overwrite an existing active session; the report flags the conflict |

Re-running the same import twice produces **zero** new rows. This is verified by an
integration test.

### 4.6 Merge vs replace

| Mode | Behaviour |
|---|---|
| `merge` (default) | Upsert everything. Existing rows are updated by the imported values; rows the legacy state does not mention are left alone. |
| `replace` | The user's progress tables are cleared and rebuilt from the payload. **Requires `confirm: true` and an explicit UI confirmation**, and writes a `user_backups` row first. |

An existing account is never silently overwritten: `replace` without `confirm: true`
returns `409 conflict` with the current counts.

---

## 5. Reconciliation

After the import, the importer re-reads the user's rows and compares them against the
payload. Every category reports `expected / imported / matched / skipped / failed`.

```
labs         expected 84   imported 84   matched 84   skipped 0   failed 0
notes        expected 84   imported 84   matched 84   skipped 0   failed 0
attempts     expected 37   imported 37   matched 37   skipped 0   failed 0
reviews      expected 12   imported 12   matched 12   skipped 0   failed 0
writeups     expected 5    imported 5    matched 5    skipped 0   failed 0
```

`matched` compares the meaningful fields (not timestamps) so that a `null` vs `0`
difference does not produce a false mismatch.

A mismatch of **any** kind makes the import report `status: 'needs_review'`. The
import is still committed (the data is there) but the UI flags it.

---

## 6. Skipped and failed records

Nothing is discarded silently. Every skipped or failed record lands in the report:

| Kind | Meaning | Example |
|---|---|---|
| `unknown_lab_id` | The lab id is not in the catalog | A lab that was removed upstream |
| `unknown_vulnerability_key` | The vuln key is not in the catalog | `ldap` before it was added to the catalog |
| `unsafe_bookmark_url` | The bookmark URL uses a forbidden scheme | `javascript:alert(1)` |
| `legacy_score_out_of_range` | `score` outside 0–100 | `score: 140` → clamped to 100, flagged |
| `invalid_timestamp` | A timestamp is not a number or a valid date | `startedAt: "never"` → `NULL`, flagged |
| `duplicate_attempt` | The deterministic attempt id already exists | Re-import |
| `unknown_writeup_ref` | `vulnerabilities[vk].writeupIds[]` points at a missing writeup | Recorded, not fatal |
| `mastery_divergence` | The recomputed mastery differs from the stored legacy snapshot | Recomputed wins; both values recorded |
| `row_failed` | The DB rejected the row | Constraint violation; details captured, no secrets |

Records with `unknown_lab_id` / `unknown_vulnerability_key` are **not** thrown away:
they are written to `user_orphan_records` (`user_id`, `entity_type`, `entity_id`,
`payload_json`, `reason`) so nothing the user typed is ever lost.

---

## 7. The legacy exporter (no quota problem)

`tools/legacy-export.html` is a standalone page. The user opens it **from the same
origin** as the original app (or drags it in), presses **Export**, and it:

1. reads `localStorage['wvlabos_state_v1']` (falling back to `localStorage['cmc_labos_v1']`),
2. writes the JSON to a downloadable file,
3. **does not modify or delete either key**.

It has no dependency on the new application, so it works even before the new app is
deployed and even if the old app's storage is large.

---

## 8. Verification plan

| Test | Assertion |
|---|---|
| `legacy-conversion.spec.ts` | A fixture v7 payload converts to the expected row set; a `cmc_labos_v1` payload converts to the same rows as its v7 equivalent |
| `legacy-conversion.spec.ts` | `migrateState()` repairs: missing `notes`, `hintLog`, `log`; non-array `attempts`/`reviews`/`history`; `labs[id].note` → `notes.observations`; `attempts[].practiceMode` back-fill |
| `legacy-conversion.spec.ts` | A `running` session imports as `paused` with no invented elapsed time |
| `import.spec.ts` | Import twice → the second run creates 0 new rows |
| `import.spec.ts` | `replace` without `confirm` → `409` and no change |
| `import.spec.ts` | A failed import rolls back the whole batch |
| `import.spec.ts` | The pre-import backup exists and restores correctly |
| `import.spec.ts` | Reconciliation counts match for every category |
| `import.spec.ts` | `javascript:` bookmarks are skipped and reported |
| `export.spec.ts` | Export → import round-trip preserves every category |
| `e2e/import.spec.ts` | Export in the UI, re-import, reload, progress still present |

---

## 9. Legacy data → D1, at a glance

| Legacy collection | Rows created | Idempotency key |
|---|---|---|
| `labs` | `user_lab_progress` | `(user_id, lab_id)` |
| `labs[].notes` | `user_notes` | `(user_id, lab_id)` |
| `labs[].hintLog` | `hint_events` | `(user_id, lab_id, seq)` |
| `labs[].log` | `activity_events` | `(user_id, lab_id, seq, created_at)` |
| `vulnerabilities` | `user_vulnerability_progress` | `(user_id, vulnerability_key)` |
| `vulnerabilities[].checks` | `knowledge_checks` | `(user_id, vulnerability_key, taken_at)` |
| `attempts` | `practice_attempts` | `(user_id, client_attempt_id)` |
| `reviews` | `scheduled_reviews` | `id` (legacy `rv_<vk>_<due>`) |
| `writeups` | `writeups` | `(user_id, legacy_id)` / content hash |
| `history` | `activity_events` | `(user_id, seq)` |
| `preferences` | `user_preferences` | `user_id` |
| `currentSession` | `practice_sessions` | `(user_id, status='active')` |
| `heat` | `practice_heat` | `(user_id, practice_date)` |
| `blind.attempts` | `blind_attempts` | `(user_id, seq)` |
| `blind.recent` / `lastTargetId` | `user_preferences` | `user_id` |
| `workbench.bookmarks` | `bookmarks` | `(user_id, url)` |
| `workbench.tabs` | `workbench_tabs` | `(user_id, tab_id)` |
| `cli.history` | `cli_history` | `(user_id, seq)` |
| `mastery` / `weaknesses` | `mastery_snapshots` / `weakness_snapshots` | recomputed |
