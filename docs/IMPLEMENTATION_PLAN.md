# Implementation Plan

**Phase A deliverable.** Phased execution protocol, acceptance criteria and test plan.

---

## 1. Phase map

| Phase | Name | Exit criterion |
|---|---|---|
| **A** | Audit, inventory, architecture, migration plan | This document set + `catalog/app-audit.json` with 0 load errors |
| **B** | Frontend workbench (File A fidelity) | Desktop render matches File A; empty + populated states verified |
| **C** | D1 schema, migrations, API layer | Migrations apply cleanly; catalog seeded; API integration tests pass |
| **D** | Auth, ownership, legacy import | Sign-in works; cross-user isolation proven by test; import reconciles |
| **E** | Learning engine connected to persistence | End-to-end practice → attempt → mastery → review flow |
| **F** | External source integrations + sync | Providers implemented with fixtures; failures degrade gracefully |
| **G** | Security checks, regression tests, deployment docs | All checks run and reported honestly |

**Each phase ends with a report**: what changed, files touched, checks run, actual
results, known limitations. A phase is not "complete" until its acceptance criteria
have been *executed*, not merely written.

---

## 2. Phase A — Audit & plan *(in progress → complete)*

### Work
1. Read both supplied files completely.
2. Extract the catalog with `acorn` + an isolated `vm` (`tools/extract-catalog.mjs`).
3. Boot the whole original app in a DOM stub (`tools/audit-app.mjs`) and run its own
   validators.
4. Produce the five documents.
5. Preserve byte-identical backups of both originals in `docs/originals/`.

### Acceptance criteria
- [x] Both files inspected completely (8,299 lines of File B; 329 of File A).
- [x] Every navigation item, view, overlay, action handler, data structure and
      workflow inventoried.
- [x] Canonical identifiers identified (`labs.id`, `vulnerabilities.key`, family ids).
- [x] State version (7) and migration functions (`migrateState`, `fromLegacy`) located.
- [x] Both localStorage keys located.
- [x] Scoring / mastery / weakness / review / recommendation logic located and classified
      as reusable.
- [x] Inconsistent / duplicate / malformed records catalogued (12 findings) rather than
      deleted.
- [x] Originals preserved and unmodified.

### Deliverables
`docs/FEATURE_INVENTORY.md`, `docs/ARCHITECTURE.md`, `docs/DATA_MIGRATION.md`,
`docs/EXTERNAL_SOURCES.md`, `docs/IMPLEMENTATION_PLAN.md`,
`docs/originals/*`, `catalog/catalog.json`, `catalog/catalog-report.json`,
`catalog/app-audit.json`, `tools/extract-catalog.mjs`, `tools/audit-app.mjs`.

---

## 3. Phase B — Frontend workbench (File A fidelity)

### 3.1 Scope
Build the application shell and the primary workbench view **before** the data layer,
using a typed mock repository so the UI can be verified in both empty and populated
states.

### 3.2 Deliverables
```
src/styles/tokens.css          # File A's :root verbatim
src/styles/base.css            # reset + body + .app grid
src/app/AppShell.tsx           # .app > .cmd + .body + .strip
src/app/Router.tsx
src/components/CommandBar.tsx  # .cmd, .logo, .pal, .kstats
src/components/IconRail.tsx    # .rail, .rbtn
src/components/FacetSidebar.tsx# .facets, .fx, .bar
src/components/ContextPanel.tsx# .ctx, .panel, .weak
src/components/StatusStrip.tsx # .strip
src/components/CommandPalette.tsx
src/components/LabRow.tsx      # .row
src/components/HeroCard.tsx    # .hero
src/components/EmptyState.tsx
src/features/labs/QueuePanel.tsx
src/features/mastery/MasteryPanel.tsx
src/features/practice/SessionPanel.tsx   # live timer, pause/resume
src/features/weakness/WeaknessList.tsx
src/lib/mock/                  # typed mock repository (dev only)
```

### 3.3 Acceptance criteria
- [ ] The desktop render (1440×900) matches File A: command bar, 4-column grid
      (`66px 246px 1fr 330px`), icon rail, facet rail, hero, queue rows, right context
      panels, status strip.
- [ ] Typography, colour tokens, borders, radii, spacing and font sizes match File A's
      computed values (a Playwright screenshot comparison is part of the exit check).
- [ ] Every File B view is reachable (17 views) — none dropped.
- [ ] Command palette opens on `Ctrl+K`, navigates with arrows, executes with Enter.
- [ ] Search and filters operate on real catalog records.
- [ ] Lab rows are selectable; the queue supports add/remove/reorder.
- [ ] The practice session view runs a live timer with correct pause/resume.
- [ ] Loading, empty, error and success states all exist and are reachable.
- [ ] Focus indicators are visible; contrast meets WCAG AA for text.
- [ ] Usable at 390 px width (rail collapses, panels become sheets).
- [ ] No hard-coded statistics anywhere — every number comes from the repository.

### 3.4 Checks
`npm run lint` · `npm run typecheck` · `npm run test:unit` · `npm run build` ·
`npm run test:e2e -- --grep "workbench"` · screenshot diff vs `docs/originals/`.

---

## 4. Phase C — D1 schema, migrations, API layer

### 4.1 Migrations
```
migrations/0001_core_schema.sql       users, sessions, preferences
migrations/0002_catalog.sql            vulnerabilities, labs, platforms, categories, …
migrations/0003_progress.sql           lab progress, attempts, hints, reviews, notes, …
migrations/0004_sources.sql            lab_sources, cve_records, github_advisories, …
migrations/0005_indexes.sql            all indexes + views
```

### 4.2 API
All routes in `docs/ARCHITECTURE.md` §7, plus:
- `functions/lib/db.ts` — D1 helpers, `query`, `queryOne`, `batch`, `withUser`.
- `functions/lib/http.ts` — JSON responses, error mapping, security headers, CORS.
- `functions/lib/validate.ts` — zod schemas shared with the client.
- `functions/lib/ratelimit.ts` — fixed-window counters in D1.

### 4.3 Acceptance criteria
- [ ] `wrangler d1 migrations apply` succeeds on a fresh database.
- [ ] `scripts/seed-catalog.mjs` loads all 712 labs, 32 vulnerabilities, 112 platforms,
      15 categories, 23 variants, 18 techniques, 7 chains, 9 hunts, 12 hunt stages,
      18 workbench resources — and the counts in D1 **match the audit exactly**.
- [ ] Every endpoint returns the documented error contract for invalid input.
- [ ] No endpoint concatenates a request value into SQL.
- [ ] Integration tests cover reads, writes, invalid input, pagination, and a
      simulated DB failure.
- [ ] The catalog seed is idempotent (running twice → identical row counts).

### 4.4 Checks
`npm run lint` · `npm run typecheck` · `npm run test:integration` ·
`npm run build` · `npm run db:validate`.

---

## 5. Phase D — Authentication, ownership, legacy import

### 5.1 Auth
- `functions/lib/auth.ts` — PBKDF2 hashing, session issue/verify, CSRF, rate limiting.
- `functions/api/v1/auth/{register,login,logout,session}.ts`.
- `src/features/auth/SignInPage.tsx`, `src/app/AuthProvider.tsx`.

### 5.2 Ownership
Every private repository function takes the server-derived `userId` and filters on it.
A shared `functions/lib/repositories/guard.ts` exposes only user-scoped helpers.

### 5.3 Import
- `scripts/import-user.mjs` — CLI import of a JSON file into D1.
- `POST /api/v1/me/import` — the in-app import path (dry-run → confirm → apply).
- `tools/legacy-export.html` — the standalone legacy exporter.

### 5.4 Acceptance criteria
- [ ] Register → session cookie → authenticated API call works.
- [ ] Logout invalidates the session server-side.
- [ ] An unauthenticated request to any private endpoint returns `401`.
- [ ] **User A cannot read or modify User B's records** — proven by an integration test
      that swaps ids across every private endpoint.
- [ ] `userId` supplied in a request body is ignored (mass-assignment guard).
- [ ] The legacy import: dry-run report → confirm → apply → reconciliation counts
      match → a second import creates 0 new rows.
- [ ] `replace` mode without `confirm` returns `409` and changes nothing.
- [ ] The pre-import backup exists and restores correctly.
- [ ] `javascript:` bookmarks are skipped and reported.
- [ ] A `running` legacy session imports as `paused` with no invented elapsed time.
- [ ] The session cookie is `HttpOnly; Secure; SameSite=Lax`.

### 5.5 Checks
`npm run test:integration -- --grep auth` · `--grep ownership` · `--grep import` ·
an E2E sign-in/sign-out test · a manual `curl` check of the cookie flags.

---

## 6. Phase E — Learning engine connected to persistence

### 6.1 Scope
Move the File B engines into `src/lib/engine/` (pure), import them from both the
client and the Functions code, and wire every write path to the API.

### 6.2 Flows to prove end to end
| Flow | Steps |
|---|---|
| Lab discovery | Search → filter → select → briefing → start practice |
| Practice | Start session → track time → notes + hints → submit → attempt saved → history + mastery updated |
| Learning | Concept → knowledge check → result recorded → review scheduled → progress updated |
| Recommendation | Real history → evidence-backed weakness → suitable lab → **a real explanation** |
| Data management | Export → validate → import with confirmation → verify restored |
| Workbench | Bookmarks, curated resources, safe external navigation preserved |

### 6.3 Acceptance criteria
- [ ] The engine modules are byte-identical in logic to File B and covered by unit
      tests ported from the original behaviour.
- [ ] A client/server parity test proves both copies produce identical results for the
      same fixture.
- [ ] Opening a page **never** grants mastery.
- [ ] No successful exploitation, finding, or completed lab is fabricated.
- [ ] Mastery and recommendation calculations are deterministic and explainable — the
      "why" text is computed from the same inputs as the score.
- [ ] Every flow above passes its E2E test.
- [ ] Progress survives a reload and is visible after signing in on a second browser.

### 6.4 Checks
`npm run test:unit` · `npm run test:integration` · `npm run test:e2e` ·
a diff of the engine output against the original app for a fixture state.

---

## 7. Phase F — External source integrations

### 7.1 Deliverables
`functions/lib/providers/{types,http,nvd,github,owasp,portswigger,platforms,index}.ts`
plus `migrations/0004_sources.sql` and the sync status UI.

### 7.2 Acceptance criteria
- [ ] Every provider has a unit test with a representative recorded response.
- [ ] Every provider has an integration test with a mocked `fetch`, covering
      pagination, retry, rate-limit and a partial failure.
- [ ] A missing CVSS score is stored as `NULL`, never invented.
- [ ] A missing description is stored as `NULL`.
- [ ] A provider outage does not break the app — the previous data is served and the
      last successful sync time is shown.
- [ ] Sync is incremental and idempotent.
- [ ] The GitHub token is never present in the production bundle, an API response, or
      a log line.
- [ ] The sync status is visible in the UI with the last successful sync time per
      provider.

### 7.3 Checks
`npm run test:unit -- --grep providers` · `npm run test:integration -- --grep sync` ·
a bundle scan for the secret name and a known token prefix.

---

## 8. Phase G — Security, regression, deployment

### 8.1 Security matrix

| Check | Method | Pass condition |
|---|---|---|
| SQL injection | Payload strings in every parameter | No query executes unparameterised SQL; no error leaks SQL text |
| IDOR | Swap resource ids between two accounts | `404`/`403`, never the other user's data |
| XSS | `<script>`, `"><img onerror>`, `javascript:` in notes/writeups/bookmarks | Stored as text; rendered escaped; CSP blocks inline script |
| CSRF | Mutating request without `X-CSRF-Token` | `403` |
| Secret exposure | Scan the production bundle + API responses + logs | No token, no secret, no `VITE_*` secret |
| Unsafe external URL | `javascript:`, `data:`, `file:`, `blob:` in bookmarks | `400` from the server |
| Missing authorisation | Call every private endpoint unauthenticated | `401` |
| Unsafe import | Malformed / oversized / wrong-version payloads | `400`/`413`, no partial write |
| CORS | Cross-origin `OPTIONS` + `POST` | No `Access-Control-Allow-Origin` for another origin |
| Cookie config | Inspect `Set-Cookie` | `HttpOnly; Secure; SameSite=Lax` on the session; `Secure` on CSRF |
| Headers | Inspect response headers | CSP, `nosniff`, `Referrer-Policy`, `X-Frame-Options` present |
| Blind leakage | Fetch a blind lab payload | No vulnerability metadata before reveal |
| Rate limiting | Burst the login endpoint | `429` after the threshold |

### 8.2 UI regression
Playwright screenshots of the workbench at `1440×900` and `390×844`, compared to
`docs/originals/ui-concept-workbench.html`. Checks: command bar height (52 px), the
four-column grid, rail width (66 px), facet width (246 px), context width (330 px),
status strip (26 px), token colours, font family, and information density.

### 8.3 Deployment
- `wrangler.jsonc` with a placeholder `database_id`.
- `docs/DEPLOYMENT.md` — the exact steps, with placeholders.
- A deployment checklist and a rollback procedure.
- **No claim of deployment until a deployment has actually succeeded and been
  verified.**

### 8.4 Final gate
`npm run lint` · `npm run typecheck` · `npm run test:unit` ·
`npm run test:integration` · `npm run build` · `npm run test:e2e` ·
`npm run audit:bundle` — all run, all reported with **actual** output.

---

## 9. Test plan (consolidated)

### 9.1 Unit (`tests/unit/`)

| File | Covers |
|---|---|
| `legacy-state.spec.ts` | `migrateState` repairs; `fromLegacy` mapping; `practiceMode` back-fill |
| `db-mapping.spec.ts` | Legacy → D1 column mapping for every collection |
| `scoring.spec.ts` | `scoringEngine.compute` for the 7 parts + verdict bands; `notesEvidenceScore` |
| `mastery.spec.ts` | 6 bars, gating rules, `hintHeavy`, `missing[]` |
| `weakness.spec.ts` | 9 categories, trigger conditions, sorting |
| `review.spec.ts` | +3/+7/+14/+30 scheduling, types, completion |
| `recommendation.spec.ts` | The 6-step priority cascade; `fitDifficulty`; reason strings |
| `session-duration.spec.ts` | Pause/resume accumulates correctly; a duplicate pause cannot inflate time |
| `progression.spec.ts` | The stage machine for every state combination |
| `validation.spec.ts` | zod schemas for every endpoint payload |
| `import-export.spec.ts` | Export shape; import validation; round-trip |
| `providers-normalize.spec.ts` | NVD/GitHub/OWASP normalisation, including the "missing ⇒ NULL" rules |
| `dates.spec.ts` | `todayStr`, `addDays`, `daysUntil`, DST and leap-year behaviour |

### 9.2 Integration (`tests/integration/`, miniflare + real D1)

| File | Covers |
|---|---|
| `auth.spec.ts` | Register, login, logout, session, cookie flags, rate limiting, CSRF |
| `ownership.spec.ts` | Every private endpoint, cross-user access attempts |
| `labs-api.spec.ts` | Search, filter, sort, paginate, invalid input |
| `sessions-api.spec.ts` | Create, pause, resume, complete, idempotent completion |
| `attempts-api.spec.ts` | Attempt recording, duplicate `clientAttemptId`, hint events |
| `reviews-api.spec.ts` | Due, complete, skip, reschedule |
| `notes-writeups.spec.ts` | CRUD, ownership, XSS payload storage |
| `import-api.spec.ts` | Dry run, apply, idempotency, replace guard, backup/restore, reconciliation |
| `sync-api.spec.ts` | Manual sync, provider failure isolation, pagination, rate-limit handling |
| `db-failure.spec.ts` | Simulated DB error → `500` with no stack trace or SQL text |

### 9.3 E2E (`tests/e2e/`, Playwright)

| # | Test |
|---|---|
| 1 | First run — register, empty states |
| 2 | Sign in / sign out |
| 3 | Open the workbench |
| 4 | Search and filter labs |
| 5 | Start a practice session, use a hint, complete it |
| 6 | Progress persists |
| 7 | Reload → progress recovered |
| 8 | Create and edit notes |
| 9 | Mastery and review schedule update |
| 10 | Export → import → verify |
| 11 | Sign out → sign in → progress still there |
| 12 | User A cannot read or modify User B's private records |
| 13 | Mobile navigation and responsive layout |
| 14 | Command palette (`Ctrl+K`) search + execute |
| 15 | Keyboard-only navigation through the workbench |

### 9.4 UI regression (`tests/e2e/visual.spec.ts`)
Desktop `1440×900` and mobile `390×844` screenshots against File A.

---

## 10. Definition of done

- [ ] The deployed application retains the File A workbench design.
- [ ] Existing functionality is preserved or explicitly accounted for
      (`docs/FEATURE_INVENTORY.md` §11).
- [ ] The core application operates through the backend API and D1.
- [ ] Authenticated progress persists across sessions and devices.
- [ ] User records are isolated correctly (proven by test, not by inspection).
- [ ] Legacy data imports and reconciles safely.
- [ ] Catalog records carry traceable sources.
- [ ] External integrations degrade gracefully.
- [ ] Dashboard statistics are derived from actual data.
- [ ] Core flows pass automated tests.
- [ ] The production build succeeds.
- [ ] Cloudflare setup and deployment are documented.
- [ ] No secrets are committed.
- [ ] No critical known security issue is concealed.
- [ ] Every incomplete feature is disclosed.

---

## 11. Risks carried forward

See `docs/ARCHITECTURE.md` §11 (R1–R10). The two highest-impact ones:

- **R2 — blind-lab metadata leakage.** The server must strip vulnerability metadata
  from blind-lab responses until the reveal step. Mitigated by a dedicated
  serialiser + a dedicated test.
- **R3 — client/server engine drift.** Mitigated by a single shared engine module and
  a parity test.

---

## 12. Explicitly out of scope

| Item | Reason |
|---|---|
| AI tutor / runtime LLM | The brief forbids it; the app must work without an AI provider |
| Automated web scraping of lab content | Legal/ethical boundary; see `docs/EXTERNAL_SOURCES.md` §10 |
| Cloudflare Access / Zero Trust | Enterprise product; needs an org and a paid plan; incompatible with personal use |
| A second UI framework | Would fight the File A design |
| KV / R2 | No justified use case at launch |
| Automatic background cron | Pages cannot run scheduled tasks; a separate Worker is documented instead |
