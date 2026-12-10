# Architecture — Web Vulnerability Lab OS

**Phase A deliverable.** Proposed target architecture for the migrated application.

---

## 1. Architectural goals (derived from the brief)

1. The **deployed application must not depend on browser `localStorage` as its primary
   persistent database**. D1 is the source of truth.
2. The **File A workbench** is the visual target; File B's functionality must survive.
3. The app must work **without an AI provider** and without any paid SaaS.
4. It must be **multi-user capable** from day one, but **personal-use first**.
5. **No fabricated data.** Every statistic is computed from real records.
6. Every phase must leave a **working application**.

---

## 2. Stack decision

### 2.1 Frontend

| Choice | Version | Rationale |
|---|---|---|
| React | 19.3.1 | Current stable; required by the brief |
| TypeScript | **5.9.3** (pinned, not 7.0.2) | `typescript-eslint@8.72.0` declares `typescript: ">=4.8.4 <6.1.0"`. TS 7.0.2 (the Go port) is outside that range, so the lint/type-check toolchain would be unsupported. 5.9.3 is the last 5.x and is the newest version the whole toolchain supports. |
| Vite | 8.3.4 | Requires Node `^20.19 \|\| >=22.12`; local Node is 22.18 ✓ |
| `@vitejs/plugin-react` | 6.1.2 | Peer `vite: ^8.0.0` ✓ |
| Routing | `react-router-dom` 7.18.4 | Peer `react: >=18` ✓. Chosen over a hand-rolled router: 17 real views + deep links + a command palette that navigates across them. Lightweight enough. |
| Styling | **CSS Modules + a single `tokens.css`** | The brief explicitly says "Do not introduce a large UI component framework". CSS Modules give per-component scoping with zero runtime, and keep File A's exact CSS values verbatim. |
| Validation | `zod` 4.6.7 | Single schema source shared by client and server (Pages Functions can import from `src/lib` via a path alias). |

**No UI component library.** File A's visual identity is bespoke and dense; Material UI /
Chakra / shadcn would all fight it.

### 2.2 Backend

| Choice | Version | Rationale |
|---|---|---|
| Cloudflare Pages | — | Frontend hosting + Pages Functions in one project |
| Pages Functions | — | `functions/api/v1/**` → `GET /api/v1/labs`, etc. Same origin as the SPA ⇒ no CORS, cookies work first-party |
| Cloudflare D1 | — | SQLite-compatible relational store; versioned SQL migrations |
| Wrangler | 4.151.2 | Requires Node `>=22.0.0`; local Node 22.18 ✓ |
| `vitest` | 5.0.5 | Peer `vite: ^6.4 \|\| ^7 \|\| ^8` ✓ |
| `@playwright/test` | 1.64.1 | E2E against the built app + `wrangler dev` |
| `eslint` | 10.13.0 | Supported by `typescript-eslint@8.72.0` (`eslint: ^10.0.0` ✓) |
| `prettier` | 3.9.10 | Formatting |

**No KV / R2 at launch.** Neither has a justified use-case yet: D1 covers catalog,
progress and source metadata; the catalog is small enough (≈712 rows) to serve from D1
with an in-process LRU + `Cache-Control`. KV is introduced only if sync caching or
rate-limit counters need it. R2 only if file uploads become a feature.

### 2.3 Runtime versions

```
Node      22.18.0   (wrangler 4 requires >=22.0.0; vite 8 requires >=22.12)
npm       10.9.3
Wrangler  4.151.2
D1        SQLite dialect (no better-sqlite3, no node:sqlite — Workers runtime)
```

---

## 3. Why authentication is self-hosted (verification performed)

The brief requires: *"Use a supported Cloudflare-compatible authentication
implementation. Verify the selected library's current compatibility with Pages
Functions, D1, and the chosen framework before committing to it."*

Verification actually performed (npm registry + upstream docs tree):

| Library | Latest | Cloudflare/Pages Functions guidance | D1 guidance | Verdict |
|---|---|---|---|---|
| `better-auth` | 1.7.11 | **No Cloudflare integration guide.** `docs/content/docs/integrations/` contains astro, convex, effect, electron, elysia, encore, expo, express, fastify, hono, lynx, nestjs, next, nitro, nuxt, react-router, solid-start, svelte-kit, tanstack, waku — **no `cloudflare.mdx`**. `docs/content/docs/guides/` likewise has no Cloudflare entry. | Requires Drizzle/Prisma/Kysely adapter | **Rejected** — Pages Functions is exactly the undocumented path |
| `@auth/core` | 0.41.3 | Requires a hand-written DB adapter for any non-`next` deployment; the Cloudflare path is community-maintained | No D1 guidance | **Rejected** — no first-party support for the target runtime |
| Clerk / Auth0 / Supabase | — | Require SaaS accounts, dashboard setup and third-party secrets | n/a | **Rejected** — adds an external dependency to a self-contained tool |

**Decision: implement a self-hosted session authentication** in `functions/lib/auth.ts`,
built entirely on the Workers-runtime WebCrypto API:

- **Password hashing** — PBKDF2-HMAC-SHA-256, 210 000 iterations, 16-byte random salt,
  stored as `pbkdf2_sha256$210000$<salt_b64>$<hash_b64>`. Uses `crypto.subtle`, which
  exists in the Workers runtime — no native modules, no `node:crypto` polyfill needed.
- **Sessions** — 32 random bytes from `crypto.getRandomValues`, delivered as an
  opaque token; only `SHA-256(token)` is stored in D1. A stolen database dump therefore
  yields no usable session tokens.
- **Cookie** — `HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=…`. `Secure` is
  omitted only on `http://localhost` so local `wrangler dev` works.
- **CSRF** — double-submit: a non-HttpOnly `csrf` cookie holding a random value that
  must be echoed in the `X-CSRF-Token` header on every mutating request. Verified with
  a constant-time comparison.
- **Rate limiting** — per-IP and per-account counters in D1 for `/auth/login`,
  `/auth/register` and `/auth/password`.
- **Identity** — resolved **server-side on every protected request** from the session
  cookie. The client never sends a `userId`.

This satisfies "Cloudflare-compatible" (pure WebCrypto + D1, zero platform-specific
APIs), needs **no dashboard setup and no secrets beyond an optional session pepper**,
and keeps the whole authentication surface in one auditable module with its own unit
tests. `AUTH_SESSION_PEPPER` is **optional** — when unset, sessions still work (the
pepper merely binds stored hashes to the deployment).

**Future multi-user path:** the schema already separates `users` from
`user_*` tables and every private query is `WHERE user_id = ?` bound to the
server-derived identity. Adding OAuth providers later means adding a
`user_identities` table and a second session issuer — no data migration needed.

---

## 4. System shape

```
┌──────────────────────────────────────────────────────────────────────┐
│  Cloudflare Pages — project "wvlabos"                               │
│                                                                      │
│  ┌────────────────────────────────────────┐  ┌────────────────────┐  │
│  │  /  (static)  React + TS + Vite       │  │  /api/v1/*         │  │
│  │  SPA fallback via _redirects / _routes │  │  Pages Functions   │  │
│  │  → index.html for non-/api paths      │  │  (TypeScript)      │  │
│  └────────────────────────────────────────┘  └─────────┬──────────┘  │
│                                                            │           │
│                                       ┌────────────────────┴───────┐  │
│                                       │  functions/lib/              │  │
│                                       │   auth.ts    session+CSRF    │  │
│                                       │   db.ts      D1 helpers      │  │
│                                       │   http.ts    json/errors/CORS│  │
│                                       │   validate.ts zod schemas   │  │
│                                       │   ratelimit.ts               │  │
│                                       │   repositories/*.ts ownership│  │
│                                       │   providers/*.ts  source sync│  │
│                                       └────────────┬────────────────┘  │
│                                                    │                   │
│                    ┌───────────────────────────────┼─────────────┐     │
│                    │  D1 binding                   │  KV (later) │     │
│                    │  database_id = <placeholder>   │             │     │
│                    └───────────────────────────────┘             │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 5. Directory layout

```
wvlabos/
├─ docs/                        # Phase A deliverables + deployment docs
│  ├─ originals/                # byte-identical backups of both supplied files
│  ├─ FEATURE_INVENTORY.md
│  ├─ ARCHITECTURE.md           # this file
│  ├─ DATA_MIGRATION.md
│  ├─ EXTERNAL_SOURCES.md
│  ├─ IMPLEMENTATION_PLAN.md
│  ├─ DATABASE_SCHEMA.md
│  ├─ DEPLOYMENT.md
│  └─ UI_REGRESSION.md
├─ catalog/                     # extracted catalog snapshot + integrity report
│  ├─ catalog.json
│  ├─ catalog-report.json
│  └─ app-audit.json
├─ tools/                       # Phase 0 audit harnesses (read-only)
│  ├─ extract-catalog.mjs
│  └─ audit-app.mjs
├─ scripts/                     # operational scripts
│  ├─ seed-catalog.mjs          # load catalog into D1
│  ├─ validate-catalog.mjs      # integrity gate
│  ├─ export-user.mjs           # dump a user's data
│  └─ import-user.mjs           # import legacy JSON into D1
├─ migrations/                  # versioned SQL, applied in order by wrangler
│  ├─ 0001_core_schema.sql
│  ├─ 0002_progress.sql
│  ├─ 0003_sources.sql
│  └─ 0004_indexes_and_views.sql
├─ functions/
│  ├─ api/v1/
│  │  ├─ auth/            register.ts login.ts logout.ts session.ts
│  │  ├─ labs/            index.ts [id].ts
│  │  ├─ vulnerabilities/  index.ts [id].ts
│  │  ├─ platforms/       index.ts
│  │  ├─ queue/           index.ts
│  │  ├─ sessions/        index.ts [id].ts
│  │  ├─ attempts/        index.ts
│  │  ├─ hints/           index.ts
│  │  ├─ reviews/         index.ts [id].ts
│  │  ├─ notes/           index.ts [id].ts
│  │  ├─ writeups/        index.ts [id].ts
│  │  ├─ bookmarks/       index.ts
│  │  ├─ preferences/     index.ts
│  │  ├─ me/              progress.ts stats.ts export.ts import.ts validate.ts
│  │  └─ sync/            status.ts [provider].ts
│  └─ lib/                auth.ts db.ts http.ts validate.ts ratelimit.ts
│     ├─ repositories/    labs.ts progress.ts sessions.ts reviews.ts notes.ts
│     │                   writeups.ts stats.ts bookmarks.ts preferences.ts
│     └─ providers/       nvd.ts github.ts owasp.ts portswigger.ts index.ts
├─ src/
│  ├─ app/                 AppShell.tsx, Router.tsx, AuthProvider.tsx
│  ├─ components/          CommandBar, IconRail, FacetSidebar, ContextPanel,
│  │                       StatusStrip, CommandPalette, LabRow, MasteryPanel,
│  │                       SessionPanel, WeaknessCard, EmptyState, …
│  ├─ features/            labs/ practice/ mastery/ reviews/ notes/ workbench/
│  │                       vulnerabilities/ hunting/ assessment/ cli/
│  ├─ lib/                 api.ts, query.ts, format.ts, validate.ts, engine/
│  ├─ styles/              tokens.css, base.css, layout.css, components.css
│  └─ types/               shared API + domain types
├─ tests/
│  ├─ unit/                engines, legacy conversion, validation, dates
│  ├─ integration/         API + D1 (miniflare)
│  └─ e2e/                 Playwright
├─ public/                 static assets
├─ wrangler.jsonc
├─ vite.config.ts
├─ tsconfig.json
└─ package.json
```

---

## 6. Frontend architecture

### 6.1 Shell

`AppShell` reproduces File A exactly:

```
.app  { display:grid; grid-template-rows:52px 1fr 26px; height:100dvh }
.body { display:grid; grid-template-columns:66px 246px 1fr 330px; min-height:0 }
```

Responsive behaviour (File A has **no** media queries — it is desktop-only, so responsive
rules are additive and must not disturb the desktop rendering):

| Breakpoint | Layout |
|---|---|
| ≥ 1280 px | File A exactly: `66px 246px 1fr 330px` |
| 1024–1279 px | right column collapses to 290 px; facet rail 210 px |
| 768–1023 px | right column becomes a slide-over drawer; grid `66px 220px 1fr` |
| < 768 px | single column; rail becomes a bottom bar; facets become a filter sheet; command bar keeps the palette but hides the KPI tiles |

### 6.2 Routing

`react-router-dom` with a `HashRouter`-free `BrowserRouter`. Routes map 1:1 to the 17
File B views. The SPA fallback is configured so that **only** non-`/api` paths fall back
to `index.html` (see §9).

### 6.3 Data access

A thin typed fetch layer (`src/lib/api.ts`) over `fetch('/api/v1/...')`:

- Credentials: `same-origin` (cookies).
- CSRF: reads the non-HttpOnly `csrf` cookie and sets `X-CSRF-Token` on mutations.
- Errors: a single `ApiError` shape `{ error: { code, message, details? } }`.
- No client-side cache library. A `useQuery`-style hook (`src/lib/query.ts`) with
  request de-duplication, in-flight cancellation and a 30 s TTL cache is enough for
  this data size and avoids a dependency.

### 6.4 Engines run client-side

The scoring / mastery / weakness / recommendation engines are **pure functions over a
materialised progress snapshot**. They stay in `src/lib/engine/` so they can be
unit-tested in isolation and so the UI can recompute instantly without a round-trip.
The server exposes the same snapshot via `/api/v1/me/progress`; the client never
re-implements the maths.

**Authority rule:** the server is authoritative for *persisted* values (scores, mastery
flags, review status). The client recomputes for display and for the "why" text, and the
server recomputes and persists on write. Both use the **same module** (`src/lib/engine/`
is imported by `functions/lib/` via a path alias), so they cannot drift. This is
enforced by a shared unit test that runs both copies against a fixture.

---

## 7. API design

Base path `/api/v1`. JSON in, JSON out. All responses carry `Cache-Control: no-store`
except catalog reads.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | no | Create account (first run) |
| POST | `/auth/login` | no | Issue session cookie |
| POST | `/auth/logout` | yes | Revoke session |
| GET | `/auth/session` | no | Current identity (200 with user, 401 without) |
| GET | `/labs` | no | Catalog search/filter/paginate |
| GET | `/labs/:id` | no | Lab detail + source metadata |
| GET | `/vulnerabilities` | no | Vulnerability list + family + mastery summary |
| GET | `/vulnerabilities/:key` | no | Detail: brief, hints, method, labs, sources |
| GET | `/platforms` | no | 112-entry platform directory + usage counts |
| GET | `/queue` | yes | Personal practice queue |
| POST | `/queue` | yes | Enqueue a lab |
| DELETE | `/queue/:labId` | yes | Dequeue |
| GET | `/sessions` | yes | Active + recent sessions |
| POST | `/sessions` | yes | Start a session (`labId`, `practiceMode`) |
| PATCH | `/sessions/:id` | yes | Pause / resume / update notes |
| POST | `/sessions/:id/complete` | yes | Submit outcome → attempt + mastery update |
| POST | `/attempts` | yes | Record an attempt (idempotent via `clientAttemptId`) |
| POST | `/hints` | yes | Record a hint event |
| GET | `/reviews` | yes | Due / upcoming / completed |
| POST | `/reviews/:id/complete` | yes | Complete a review |
| POST | `/reviews/:id/skip` | yes | Skip a review |
| GET/POST | `/notes` | yes | Lab notes (6 structured fields) |
| GET/POST/PATCH/DELETE | `/writeups` | yes | Personal knowledge base |
| GET/POST/DELETE | `/bookmarks` | yes | Workbench bookmarks |
| GET/PATCH | `/preferences` | yes | Goals, timers, hidden gems, daily goal |
| GET | `/me/progress` | yes | Full progress snapshot for the engines |
| GET | `/me/stats` | yes | Dashboard statistics (real, computed) |
| GET | `/me/export` | yes | Full user-data export (JSON) |
| POST | `/me/import` | yes | Import legacy/backup JSON (idempotent) |
| POST | `/me/validate` | yes | Data-integrity validation of the user's data |
| GET | `/sync/status` | yes | Last successful sync per provider |
| POST | `/sync/:provider` | yes | Trigger a manual sync (admin-ish) |

### 7.1 Error contract

```jsonc
{ "error": { "code": "validation_failed", "message": "…", "details": [ { "path": "…", "message": "…" } ] } }
```

Codes: `validation_failed` (400), `unauthenticated` (401), `forbidden` (403),
`not_found` (404), `conflict` (409), `rate_limited` (429), `payload_too_large` (413),
`unsupported_media_type` (415), `server_error` (500).

Stack traces and SQL text are **never** included.

### 7.2 API security rules

| Threat | Control |
|---|---|
| SQL injection | Every query is a prepared statement with bound parameters. No string-concatenated SQL anywhere. A lint rule rejects template literals inside `db.prepare(...)` calls. |
| IDOR | Every private query filters `WHERE user_id = ?` with the **server-derived** id. `userId` is never accepted from the request body (mass-assignment guard: an explicit allow-list of writable fields per endpoint). |
| XSS | React escapes by default. The app's `esc()` helper is replaced by React's own escaping. No `dangerouslySetInnerHTML` except for one audited use (writeup markdown → HTML) which runs through a strict sanitizer allow-list. |
| CSRF | Double-submit token required on all `POST/PATCH/PUT/DELETE`. `SameSite=Lax` cookie. Origin check on mutations. |
| Secrets | No `VITE_*` variable holds a secret. `VITE_*` is used only for the public API base path. No GitHub token, NVD key or session secret reaches the bundle. |
| Rate limiting | `/auth/*` and `/sync/*` are rate limited; `/labs` is rate limited at a higher ceiling. |
| Request size | `Content-Length` cap (256 KB default, 2 MB for import) → `413`. |
| External URLs | Bookmarks and workbench resources are validated against an **allow-list of schemes** (`http`, `https` only) *and* a host allow-list for embedded resources. The server rejects `javascript:`, `data:`, `file:`, `blob:`, `vbscript:`. No arbitrary-URL fetch endpoint exists. |
| CORS | Same-origin only. `Access-Control-Allow-Origin` is **not** emitted. A preflight handler exists solely to return 204 for same-origin `OPTIONS` probes. |
| Cookies | `HttpOnly; Secure; SameSite=Lax; Path=/`. |
| Headers | `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`. |

### 7.3 Idempotency & concurrency

- `POST /attempts` accepts a client-generated `clientAttemptId` (UUID). A unique index
  on `(user_id, client_attempt_id)` makes retries safe; a duplicate returns the
  original attempt with `200` instead of creating a second one.
- Lab progress uses `INSERT … ON CONFLICT(user_id, lab_id) DO UPDATE`, so a replayed
  session update cannot double-count time.
- Session time is stored as an absolute `accumulated_seconds` plus `running_since`;
  the server computes elapsed time itself, so a duplicated "pause" cannot inflate it.

---

## 8. Persistence architecture

### 8.1 Source of truth

**D1 is authoritative.** `localStorage` is retained only for:
- the command palette's last query,
- the facet rail's collapsed groups,
- an **offline write queue** for session time ticks when the network is down, which
  flushes on reconnect with the same `clientAttemptId` idempotency key.

Nothing that matters is stored only in the browser.

### 8.2 Catalogue vs user data

- **Shared, read-only for users:** `vulnerabilities`, `labs`, `platforms`, `categories`,
  `variants`, `techniques`, `attack_chains`, `hunt_stages`, `hunts`, `assessments`,
  `bug_hunter_targets`, `workbench_resources`, `lab_sources`, `source_sync_runs`.
- **Per-user, private:** `users`, `sessions`, `user_preferences`, `user_lab_progress`,
  `practice_sessions`, `practice_attempts`, `hint_events`, `user_vulnerability_progress`,
  `mastery_snapshots`, `scheduled_reviews`, `user_notes`, `writeups`, `activity_events`,
  `bookmarks`, `blind_attempts`.

Every private table has `user_id NOT NULL REFERENCES users(id) ON DELETE CASCADE` and a
leading index on `user_id`.

### 8.3 The legacy `STATE` → relational mapping

The v7 state blob maps as follows:

| Legacy path | Destination |
|---|---|
| `labs[id]` | `user_lab_progress` (one row per lab) + `user_notes` (one row per lab, 6 JSON fields) |
| `labs[id].hintLog` | `hint_events` (one row per hint) |
| `labs[id].log` | `activity_events` (`type='lab_activity'`) |
| `labs[id].status/attempts/hints/time/score/bestScore/startedAt/solvedAt/blindRevealed/reviewDone` | columns on `user_lab_progress` |
| `vulnerabilities[vk]` | `user_vulnerability_progress` |
| `vulnerabilities[vk].checks[]` | `knowledge_checks` |
| `mastery[vk]` | `mastery_snapshots` (recomputed on import, stored for history) |
| `attempts[]` | `practice_attempts` (+ `practice_attempts.reflection` JSON) |
| `reviews[]` | `scheduled_reviews` |
| `weaknesses[]` | `weakness_snapshots` (recomputed) |
| `writeups[]` | `writeups` |
| `history[]` | `activity_events` |
| `preferences` | `user_preferences` |
| `currentSession` | `practice_sessions` (row with `status='active'`) |
| `heat` | `practice_heat` (date → minutes) |
| `blind.attempts[]` | `blind_attempts` |
| `blind.recent[]`, `blind.lastTargetId` | `user_preferences` / `blind_state` |
| `workbench.bookmarks[]` | `bookmarks` |
| `workbench.tabs[]`, `lastUrl`, `lastResourceId`, `activeTabId` | `workbench_tabs` + `user_preferences` |
| `cli.history[]` | `cli_history` |

Details and reconciliation rules are in `docs/DATA_MIGRATION.md`.

### 8.4 Derived values

`mastery_snapshots` and `weakness_snapshots` are **derived**. They are written for
history/audit and for fast dashboard reads, but every write path that could change
them also invalidates the user's affected snapshot rows (`DELETE … WHERE user_id = ? AND
vulnerability_key = ?`) and the read path recomputes if the snapshot is missing. This
is the "clear invalidation or recomputation strategy" the brief requires.

---

## 9. Cloudflare deployment architecture

### 9.1 `wrangler.jsonc`

```jsonc
{
  "name": "wvlabos",
  "compatibility_date": "2026-10-01",
  "pages_build_output_dir": "dist",
  "d1_databases": [
    { "binding": "DB", "database_name": "wvlabos", "database_id": "<REPLACE_WITH_D1_DATABASE_ID>" }
  ]
}
```

`database_id` is a **placeholder** — no real Cloudflare resource id is invented.
Separate `wrangler.dev.jsonc` (dev DB) and `wrangler.prod.jsonc` (prod DB).

### 9.2 SPA fallback without shadowing the API

Cloudflare Pages serves static assets first and falls back to the SPA only for unmatched
paths. Because Pages Functions live under `/api/*`, a static `api` directory would
shadow them — there is none. The explicit `_redirects` file:

```
/api/*  /api/:splat  200
/*      /index.html  200
```

The `/api/*` rule guarantees API requests are never rewritten to `index.html`, and the
catch-all gives client-side routes a real 200.

### 9.3 Bindings and secrets

| Binding / secret | Type | Required | Purpose |
|---|---|---|---|
| `DB` | D1 | yes | Primary database |
| `AUTH_SESSION_PEPPER` | secret | no (recommended) | Binds stored session hashes to the deployment |
| `GITHUB_TOKEN` | secret | no | Raises the GitHub API rate limit for advisory sync |
| `NVD_API_KEY` | secret | no | Raises the NVD API rate limit |

**No secret is ever placed in `VITE_*`.** `VITE_API_BASE` (default `/api/v1`) is the
only build-time variable and it is public by definition.

### 9.4 Scheduled sync

Cloudflare Pages does **not** run cron triggers. A scheduled Worker is a separate
project (`wrangler.sync.jsonc`) with its own `triggers.crons` entry, bound to the same
D1 database. The documented manual path (`POST /api/v1/sync/:provider`) works regardless
and is the primary supported mechanism. See `docs/EXTERNAL_SOURCES.md` §5.

---

## 10. Testing strategy

| Layer | Tool | Scope |
|---|---|---|
| Unit | Vitest | Legacy state conversion, DB mapping, scoring, mastery, weakness, review scheduling, recommendation, session duration/pause-resume, input validation, import/export validation, source normalisation, date handling |
| Integration | Vitest + `@cloudflare/vitest-pool-workers` (miniflare) | Real D1 reads/writes, auth requirements, ownership enforcement, invalid input, duplicate requests, DB failure handling, source API failures, pagination, rate limiting |
| E2E | Playwright | First run, auth, workbench, search/filter, start+complete a session, persistence across reload, notes CRUD, mastery + reviews, export/import, logout/login, cross-user isolation, mobile nav |
| UI regression | Playwright + screenshots | Compare the built app against File A at 1440×900 and 390×844 |

### 10.1 Security test matrix

SQL injection payloads in every string parameter · IDOR by swapping ids between two
accounts · stored/reflected XSS in notes, writeups and lab titles · CSRF by omitting the
header · secret leakage by scanning the production bundle · unsafe URL schemes in
bookmarks · missing authorisation on each private endpoint · malformed import payloads ·
CORS preflight behaviour · cookie flags on the session and CSRF cookies.

---

## 11. Risks and mitigations

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | Two lab authoring styles in one catalog | Schema drift | `normalizeDB()` runs at seed time in D1; the importer validates every row |
| R2 | Blind-lab metadata leaking through an API response | Breaks blind practice | The server strips `v`, `subtype`, `vulnerability`, `blind` and `platform` from blind-lab payloads until `reveal` is posted |
| R3 | Mastery drift between client and server | Wrong scores | One shared engine module, imported by both, covered by a parity test |
| R4 | D1 write throughput on every timer tick | Rate limits / cost | Time is **not** written per second. The client sends an accumulated duration on pause/complete; a 60 s heartbeat is the upper bound |
| R5 | Cloudflare account not yet provisioned | Cannot deploy | `wrangler.jsonc` carries placeholders; `docs/DEPLOYMENT.md` lists the exact steps |
| R6 | `localStorage` quota on legacy users | Data loss | The legacy exporter is a standalone HTML tool that reads the old key and emits JSON; no quota issue |
| R7 | NVD/GitHub rate limits break sync | Stale data | Sync is asynchronous, cached, incremental (by `lastModified` date), and failures never block the app |
| R8 | Playwright browsers not installed in CI | E2E cannot run | `npx playwright install chromium` documented; E2E is skippable via env var without failing unit/integration |
| R9 | Importing over an existing account silently | Data loss | Import requires an explicit `mode: 'merge' | 'replace'` plus a `confirm: true` flag; `replace` also writes a pre-import backup row |
| R10 | D1 has no `ALTER TABLE ... ADD CONSTRAINT` | Migration friction | SQLite migrations use table rebuilds; the migration runner is tested against a scratch DB in CI |

---

## 12. Deviations from the brief's suggested structure

| Brief suggestion | Actual | Reason |
|---|---|---|
| "CSS modules or organized application stylesheets" | CSS Modules **plus** one `tokens.css` and one `components.css` | Tokens and a few shared primitives are used across modules; pure CSS Modules would duplicate them |
| "A lightweight routing solution appropriate for a compact application" | `react-router-dom` v7 | 17 real routes + palette navigation; a hand-rolled router adds risk for no benefit |
| "Cloudflare KV only where caching … is justified" | **Not introduced at launch** | D1 + HTTP caching is sufficient for a 712-row catalog; KV is documented as the escalation path |
| "Cloudflare R2 only if file storage becomes necessary" | **Not introduced** | No file-upload feature exists today |
| `functions/api/v1/` | Same | — |
| `migrations/` | Same | — |
| `scripts/` | Same | — |
| `tests/` | Same, split into `unit/`, `integration/`, `e2e/` | — |
| `src/features/` | Same | — |
