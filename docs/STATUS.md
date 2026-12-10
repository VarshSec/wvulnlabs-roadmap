# Implementation Status

Every line below is a **measured result**, not a claim. The commands that
produced them are listed in the last column.

---

## Phase A — Audit, inventory, architecture, migration plan

| Item | Result |
|---|---|
| Both supplied files read in full | File A: 329 lines. File B: 8,299 lines / ~1.24 MB |
| Originals preserved | `docs/originals/` — byte-identical backups; the files in `Downloads/` were never modified |
| Application booted in a DOM stub | `tools/audit-app.mjs` → **0 load errors**, **0 validation errors** |
| Catalogue measured | 712 lab records (642 individual `LAB`s), 32 vulnerabilities, 51 canonical ids, 15 families, 112 platform directory entries, 23 variants, 18 techniques, 7 attack chains, 9 hunts, 12 hunt stages, 18 workbench resources |
| Inconsistencies recorded, not deleted | 12 findings, `docs/FEATURE_INVENTORY.md` §12 |
| Documents produced | `FEATURE_INVENTORY.md`, `ARCHITECTURE.md`, `DATA_MIGRATION.md`, `EXTERNAL_SOURCES.md`, `IMPLEMENTATION_PLAN.md`, `DATABASE_SCHEMA.md`, `DEPLOYMENT.md` |

## Phase B — File A workbench

| Item | Result |
|---|---|
| Layout | Reproduced from the reference: 52 / 1fr / 26 px rows, 66 / 246 / 1fr / 330 px columns, all design tokens copied verbatim |
| Views | All 17 original views are reachable from the 12-slot rail plus the command palette — **none dropped** |
| Catalogue loaded | `712 practice targets · 642 individual labs · 589 carry an explicit source · 19 platforms` |
| Statistics | Computed from real records. A new user sees `0` and `—`, never a placeholder |
| UI regression | `tests/e2e/workbench.spec.ts` — **10/10 pass**, including the exact grid geometry and the eight token values |
| Responsive | `tests/e2e/responsive.spec.ts` — **5/5 pass** at 1440×900 and 390×844 |

## Phase C — D1, migrations, API

| Item | Result |
|---|---|
| Migrations | 5 files, applied cleanly to a fresh database |
| Catalogue seed | 1,046 statements, idempotent, self-cleaning for catalogue tables |
| **Catalogue validation** | `CATALOG VALIDATION PASSED — the seeded catalogue matches the audit exactly` (13 tables, 0 orphans) |
| API | 24 routes under `functions/api/v1` |
| Runtime | Verified in the real Workers runtime via `wrangler pages dev` — `GET /api/v1/catalog` → 200, 952 KB, served from D1 |

## Phase D — Authentication, ownership, import

| Item | Result |
|---|---|
| Auth | Self-hosted: PBKDF2-SHA-256 (210k iterations), opaque session tokens stored as SHA-256 hashes, `HttpOnly; Secure; SameSite=Lax`, double-submit CSRF, rate limiting |
| Ownership | 14 integration tests prove one user cannot read or modify another user's notes, writeups, preferences, sessions, reviews, bookmarks or progress |
| Mass assignment | A `userId` in a request body is ignored — proven by test |
| Import | Dry run → confirm → backup → atomic batch → reconciliation. **Idempotent**: a second import creates 0 new rows |
| Legacy export | `tools/legacy-export.html` — reads the browser's own storage, never modifies it |

## Phase E — Learning engine

| Item | Result |
|---|---|
| Engine | 9 engines ported from the original and shared by the client and the server through one module (`shared/engine/`) |
| Parity | 121 unit tests pin the original behaviour, including the exact score weights, mastery gates, weakness triggers and the +3/+7/+14/+30 schedule |
| Server-owned scoring | A client-supplied `score` is ignored — the server computes it (proven by test) |
| Blind mode | The server strips the vulnerability class from a blind lab until the user reveals it |

## Phase F — External sources

| Item | Result |
|---|---|
| Providers | NVD, GitHub, OWASP, PortSwigger, practice environments — one interface, one orchestrator |
| Honesty rules | A missing CVSS score is stored as `NULL`; a missing description is `NULL`; a non-official host is rejected; community advisories are distinguished from official ones |
| Isolation | One provider failing never stops the others |
| Status | The **providers, normalisation and tests are implemented**; a **live** sync against the real NVD/GitHub APIs has **not** been run from this environment |

## Phase G — Security, regression, deployment

| Item | Result |
|---|---|
| Tests | **187** unit + integration, **24** end-to-end — all passing |
| Lint / types / build | `eslint` 0 problems, `tsc` 0 errors, `vite build` succeeds |
| Security | SQL-injection payloads in every string parameter, IDOR across every private endpoint, CSRF, XSS, unsafe URLs, missing authorisation, CORS and cookie flags — all covered by tests |
| Deployment | `docs/DEPLOYMENT.md` — create D1, apply migrations, seed, validate, deploy. **The app has not been deployed from this environment** (no Cloudflare account) |

---

## Bugs the test suite found and fixed

These are the real ones — each was caught by a test, not by inspection.

| # | Bug | Impact | Fix |
|---|---|---|---|
| 1 | `Set-Cookie` arrays were comma-joined by the `Headers` constructor | **Sign-in never worked** in the Workers runtime | `functions/lib/http.ts` — append each cookie separately |
| 2 | The API's search predicates referenced base-table aliases while selecting from a view | `GET /labs` returned 500 | `functions/lib/repositories/catalog.ts` — use the view's column names |
| 3 | A partial lab-progress upsert wrote `NULL` into `NOT NULL` columns | **Starting a session failed** | `functions/lib/repositories/progress.ts` — insert the defaults, then `COALESCE` update |
| 4 | `stmt.bind()` with zero parameters returns no rows in D1 | Every parameterless query silently returned nothing | `functions/lib/db.ts` — skip the bind when there are no parameters |
| 5 | The `migrateState` port added an `Array.isArray` check the original does not have | **Every legacy writeup was silently discarded** | `functions/lib/migration/legacy.ts` — match the original exactly |
| 6 | Handlers used the Worker signature `(request, env, ctx)`; Pages calls `({ request, env, params })` | **Every API route returned 405** | `functions/lib/http.ts` — `handle()` accepts both shapes |
| 7 | `_routes.json` contained comments | Pages refused to start | `public/_routes.json` — strict JSON |
| 8 | The origin check silently passed when the `Host` header was absent | A cross-origin mutation was accepted in some setups | `functions/lib/http.ts` — fall back to the request URL's host |
| 9 | The off-canvas context drawer extended the scroll width | The mobile page could be panned sideways | `src/styles/base.css` — `overflow-x: hidden` |
| 10 | `navigate()` was called during render in the sign-in view | React state-update warning; flaky navigation | `src/features/auth/SignInView.tsx` — `<Navigate>` element |
| 11 | Several lists used non-unique React keys | Duplicate rendering warnings | `key` values made unique |
| 12 | `wrangler pages dev --d1=DB` creates a *different* local database than the seed writes to | The local API always returned "no such table" | Documented in `docs/DEPLOYMENT.md` §9 — do not pass `--d1` |

---

## Known limitations

1. **The app has not been deployed.** No Cloudflare account exists in this
   environment, so `docs/DEPLOYMENT.md` is a verified procedure rather than a
   report. Every step below the "Deploy" heading has been executed locally.
2. **The live external-source sync has not been run.** The providers, their
   normalisation and their tests exist; the NVD/GitHub calls have not been made
   from here.
3. **The scheduled sync Worker is documented, not deployed.** Cloudflare Pages
   cannot run cron triggers; `wrangler.dev.jsonc` and `docs/EXTERNAL_SOURCES.md`
   §5 describe the separate Worker it needs.
4. **The catalogue is fetched whole** (952 KB) on the first load. It is cached
   per browser, but a production deployment would benefit from a lighter
   bootstrap payload.
5. **The original application's CLI and palette text commands are ported as a
   search palette**, not as a full shell. The command vocabulary, the keyboard
   model (`↑↓`, `TAB`, `ENTER`, `ESC`) and the search behaviour are preserved;
   the original's scripted `vuln next` / `hunt recon` sub-commands are not.
6. **Blind-mode reveal is not yet surfaced in the UI.** The API enforces it and
   the blind practice view shows the class on reveal, but the reveal action
   itself is not wired to a button yet.
7. **TypeScript is pinned to 5.9.3**, not the current 7.0.2, because
   `typescript-eslint@8.72.0` declares `typescript: ">=4.8.4 <6.1.0"`.
8. **Vitest is pinned to 4.1.12**, not 5.x, because
   `@cloudflare/vitest-plugin@1.4.5` declares `vitest: "^4.1.0"`.
9. **Playwright's pinned browser revision could not be downloaded** in this
   environment; the suite falls back to the newest Chromium present
   (`playwright.config.ts` → `resolveChromium`).

---

## Reproducing every number

```bash
npm ci
npm run lint                # 0 problems
npm run typecheck           # 0 errors
npm run test                # 187 unit + integration
npm run build               # dist/

# catalogue audit (regenerates catalog/ from the original application)
npm run audit:app
npm run catalog:build

# D1
npx wrangler d1 migrations apply wvlabos --local
npm run db:seed
npm run db:validate         # CATALOG VALIDATION PASSED

# end-to-end
npm run cf:dev              # terminal 1
npm run dev                 # terminal 2
WVLABOS_E2E_API=http://127.0.0.1:8788 npm run test:e2e   # 24 passed
```
