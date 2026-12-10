# Deployment — Cloudflare Pages + D1

Everything below is a **documented procedure**. No deployment is claimed to have
happened: the Cloudflare account in this environment does not exist, and the
`database_id` in `wrangler.jsonc` is a placeholder.

---

## 0. Prerequisites

| Requirement | Version used | Check |
|---|---|---|
| Node | ≥ 22.12 (local: 22.18.0) | `node --version` |
| npm | ≥ 10 (local: 10.9.3) | `npm --version` |
| Cloudflare account | — | <https://dash.cloudflare.com> |
| Wrangler | 4.151.2 | `npx wrangler --version` |

```bash
npm install
npx wrangler login
```

---

## 1. Create the D1 database

```bash
npx wrangler d1 create wvlabos
```

Wrangler prints something like:

```
🌀 Creating D1 database wvlabos with binding "DB"...
✅ Success! Added binding DB with database_id "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Copy that **real** id into `wrangler.jsonc`, replacing the placeholder:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "wvlabos",
    "database_id": "<PASTE THE REAL ID HERE>",
    "migrations_dir": "migrations"
  }
]
```

> The placeholder in `wrangler.jsonc` is the all-zero UUID
> `00000000-0000-0000-0000-000000000000`. It exists so that every **local**
> command resolves to the same local SQLite file. It is not a real Cloudflare
> resource and must never be used in production.
>
> The free plan includes one D1 database, so this is the only one you need.

---

## 2. Apply the migrations

```bash
# Local (safe, disposable)
npx wrangler d1 migrations apply wvlabos --local

# Production
npx wrangler d1 migrations apply wvlabos --remote
```

Expected output — every migration must report `✅`:

```
┌────────────────────────────┬────────┐
│ name                       │ status │
├────────────────────────────┼────────┤
│ 0001_core_schema.sql       │ ✅     │
│ 0002_catalog.sql           │ ✅     │
│ 0003_progress.sql          │ ✅     │
│ 0004_sources.sql           │ ✅     │
│ 0005_indexes_and_views.sql│ ✅     │
└────────────────────────────┴────────┘
```

**Migrations are version-controlled and applied in order.** Never edit an
already-applied migration; add a new numbered file.

---

## 3. Seed the catalogue

The catalogue is generated from the Phase 0 audit of the original application
(`tools/audit-app.mjs` → `catalog/app-audit.json` → `public/catalog.json`).

```bash
# Regenerate the catalogue from the original application
npm run audit:app
npm run catalog:build

# Write the seed SQL and apply it
node scripts/seed-catalog.mjs --file=.tmp/seed-catalog.sql
npx wrangler d1 execute wvlabos --file=.tmp/seed-catalog.sql --remote
```
The seed is **idempotent** — every insert is an UPSERT on the canonical
primary key, and rows that are no longer in the catalogue are removed. The
catalogue tables are the only ones touched; **user data is never modified by
the seed**.

### Verify the seed

```bash
node scripts/validate-catalog.mjs --db=wvlabos --remote
```

This is the integrity gate. It compares the seeded database against the Phase 0
audit and **must** print:

```
CATALOG VALIDATION
-------------------
ok   labs                   expected  712  actual  712
ok   vulnerabilities        expected   32  actual   32
ok   categories             expected   15  actual   15
ok   platforms              expected  117  actual  117
ok   variants               expected   23  actual   23
ok   techniques             expected   18  actual   18
ok   attack_chains          expected    7  actual    7
ok   hunt_stages            expected   12  actual   12
ok   hunts                  expected    9  actual    9
ok   assessments            expected    3  actual    3
ok   bug_hunter_targets     expected    7  actual    7
ok   workbench_resources    expected   18  actual   18
ok   vuln_techniques        expected   52  actual   52

individual LAB records:        642
orphan lab -> vulnerability:    0
orphan lab -> platform:         0

CATALOG VALIDATION PASSED — the seeded catalogue matches the audit exactly.
```

If any line says `FAIL`, **do not deploy**. Re-run the seed and investigate.

> **Why 117 platforms and not 112?** The source catalogue holds two registries:
> a 112-entry discovery directory and a 25-entry platform-metadata map. The
> seed merges them by display name, so the union is 117 rows. 19 of them are
> referenced by labs. This is finding #4 in `docs/FEATURE_INVENTORY.md`, and it
> is deliberate — both registries are preserved.

---

## 4. Configure secrets

Secrets are **never** committed and **never** placed in a `VITE_*` variable.

```bash
npx wrangler secret put AUTH_SESSION_PEPPER   # optional, recommended
npx wrangler secret put GITHUB_TOKEN           # optional: raises the GitHub rate limit
npx wrangler secret put NVD_API_KEY            # optional: raises the NVD rate limit
```

| Secret | Required | Purpose |
|---|---|---|
| `AUTH_SESSION_PEPPER` | no (recommended) | Binds stored session/CSRF hashes to this deployment. Without it the app still works; with it, a hash copied from another deployment is rejected. |
| `GITHUB_TOKEN` | no | Raises the GitHub API rate limit for advisory sync (60/h → 5 000/h). |
| `NVD_API_KEY` | no | Raises the NVD API rate limit (5/30 s → 50/30 s). |

The only public build-time variable is `VITE_API_BASE` (default `/api/v1`).
It is not a secret.

---

## 5. Connect the repository and deploy

### 5.1 Build settings

| Setting | Value |
|---|---|
| Framework preset | None (or "Vite") |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | *(repository root)* |
| Node version | `22.18.0` (or `22` with a `.node-version` / `NODE_VERSION` env var) |

### 5.2 Deploy

```bash
npx wrangler pages deploy dist --project-name=wvlabos
```

Or let Cloudflare build from the connected repository.

### 5.3 Verify the deployment

```bash
# The catalogue must be served from the API
curl -s https://<your-domain>/api/v1/catalog | head -c 120

# The API must not be rewritten to the HTML page
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" https://<your-domain>/api/v1/labs

# A client-side route must fall back to the SPA
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" https://<your-domain>/mastery
```

Expected:

| Request | Expected |
|---|---|
| `/api/v1/catalog` | `200`, `application/json`, a JSON body |
| `/api/v1/labs` | `200`, `application/json` |
| `/mastery` | `200`, `text/html` (the SPA) |
| `/api/v1/me/progress` (no cookie) | `401`, `application/json` with `{"error":{"code":"unauthenticated"}}` |

### 5.4 The SPA fallback and the API

`public/_routes.json` routes **only** `/api/*` to Pages Functions:

```json
{ "version": 1, "include": ["/api/*"], "exclude": [] }
```

`public/_redirects` provides the client-side fallback:

```
/*    /index.html   200
```

Together these guarantee an API request is never rewritten to the HTML page.
This is asserted by `tests/e2e/workbench.spec.ts` and by the curl checks above.

---

## 6. First run

1. Open the deployed URL.
2. The catalogue is public — the workbench renders immediately.
3. **Create the first account** from the sign-in page (`/login` → "No account
   yet? Create one →"). The account owns the progress in the database.
4. Import any legacy progress:
   - open `tools/legacy-export.html` in the browser that ran the old app,
   - download the backup,
   - in the new app, run **Data → Import** from the command palette,
   - read the dry-run report, then confirm.
5. Run `POST /api/v1/me/validate` (or the Data → Validate action) to check
   the imported data.

---

## 7. Synchronisation

### 7.1 Manual (the primary, supported path)

```bash
curl -X POST https://<your-domain>/api/v1/sync/nvd \
  -H 'Content-Type: application/json' \
  -b 'wv_session=…; csrf=…' \
  -H 'X-CSRF-Token: …' \
  -d '{"mode":"incremental"}'
```

One run per provider per five minutes. The status is visible at
`GET /api/v1/sync/status`, and the UI's status strip shows the last successful
sync time per provider.

### 7.2 Scheduled (optional, a separate Worker)

**Cloudflare Pages does not run scheduled tasks.** A cron trigger needs a
separate Worker project:

```bash
npx wrangler deploy --config wrangler.sync.jsonc
```

`wrangler.sync.jsonc` binds the **same** D1 database and uses the same
provider code path (`functions/lib/providers/index.ts`), so there is exactly one
implementation. See `docs/EXTERNAL_SOURCES.md` §5.

---

## 8. Development vs production

| | Development | Production |
|---|---|---|
| Config | `wrangler.jsonc` (same file) | `wrangler.jsonc` (same file) |
| Database | `wvlabos`, **local** SQLite | `wvlabos`, **remote** D1 |
| Command | `... --local` | `... --remote` |
| Data | disposable | real |

The separation is enforced by wrangler's `--local` / `--remote` flags and by
the `database_id`: the local placeholder id and the production id resolve to
**different** databases, so a development command can never touch production
data. `wrangler.dev.jsonc` holds a second, differently-identified database for
the optional scheduled sync Worker.

**Never point development at the production database.**

---

## 9. Local development

```bash
# 1. Migrate the local database
npx wrangler d1 migrations apply wvlabos --local

# 2. Seed it
node scripts/seed-catalog.mjs --execute --local --db=wvlabos
node scripts/validate-catalog.mjs --local --db=wvlabos

# 3. Run the API and the frontend together
npm run cf:dev        # terminal 1 — the API on http://127.0.0.1:8788
npm run dev           # terminal 2 — the UI on http://127.0.0.1:5173
```

> **Do not pass `--d1` to `wrangler pages dev`.** The `--d1` flag creates a
> *separate* local database (`local-<name>`) that is not the one the seed
> writes to. Without the flag, Pages uses the `DB` binding from
> `wrangler.jsonc`, which is the same database the seed and the migrations
> write to.

The Vite dev server proxies `/api/*` to `http://127.0.0.1:8788`. Point it
somewhere else with `WVLABOS_API_TARGET`.

### 9.1 Running the end-to-end suite against the live API

```bash
npm run cf:dev                                              # terminal 1
npm run dev                                                 # terminal 2
WVLABOS_E2E_API=http://127.0.0.1:8788 npx playwright test  # terminal 3
```

Without `WVLABOS_E2E_API`, the live-API tests are skipped and the rest of the
suite still runs.

The dev server raises the registration rate limit
(`--binding AUTH_REGISTER_LIMIT=100`) so the suite can create accounts. The
production default is **5 registrations per hour per IP**.

---

## 10. Deployment checklist

| # | Step | Command / action | Pass condition |
|---|---|---|---|
| 1 | Dependencies installed | `npm ci` | no errors |
| 2 | Lint clean | `npm run lint` | 0 problems |
| 3 | Type check clean | `npm run typecheck` | 0 errors |
| 4 | Unit tests | `npm run test:unit` | all pass |
| 5 | Integration tests | `npm run test:integration` | all pass |
| 6 | E2E tests | `npm run test:e2e` | all pass |
| 7 | Production build | `npm run build` | `dist/` produced |
| 8 | Bundle secret scan | see §11 | no secrets found |
| 9 | D1 database created | `npx wrangler d1 create wvlabos` | real id in `wrangler.jsonc` |
| 10 | Migrations applied | `npm run db:migrate:prod` | all `✅` |
| 11 | Catalogue seeded | `node scripts/seed-catalog.mjs --execute` | — |
| 12 | Catalogue validated | `node scripts/validate-catalog.mjs --db=wvlabos --remote` | `VALIDATION PASSED` |
| 13 | Secrets set | `npx wrangler secret put …` | — |
| 14 | Deployed | `npx wrangler pages deploy dist --project-name=wvlabos` | URL returned |
| 15 | API verified | curl checks in §5.3 | JSON, not HTML |
| 16 | First account created | browser | account exists |
| 17 | Legacy data imported | UI | reconciliation counts match |
| 18 | Data validated | `POST /api/v1/me/validate` | `"ok": true` |

---

## 11. Rollback

| Situation | Action |
|---|---|
| Bad frontend build | Redeploy the previous commit: `git revert <sha> && npx wrangler pages deploy dist` |
| Bad migration | D1 has no automatic down-migrations. Restore from a backup: `npx wrangler d1 export wvlabos --remote --output backup.sql`, apply the corrective SQL, re-import. |
| Bad data import | Every import writes a `user_backups` row first. Restore with `POST /api/v1/me/import` `{ "mode": "restore", "backupId": "…" }` (the backup id is returned in the import report). |
| Suspected compromise | `npx wrangler secret put AUTH_SESSION_PEPPER` with a new value invalidates nothing by itself — revoke sessions explicitly: `DELETE FROM sessions;` in the D1 console, then users sign in again. |

**Before any production migration, take a backup:**

```bash
npx wrangler d1 export wvlabos --remote --output backups/wvlabos-$(date +%Y%m%d-%H%M).sql
```

---

## 12. Secret scanning

The production bundle must not contain a secret. A quick check:

```bash
npm run build
grep -rEi "ghp_[A-Za-z0-9]{20,}|github_pat_|nvdcake|-----BEGIN [A-Z ]*PRIVATE KEY-----" dist/ && echo "SECRET FOUND" || echo "clean"
```

The application has no `VITE_*` secret: `VITE_API_BASE` is the only
build-time variable, and it holds a path, not a credential.

---

## 13. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `Could not find a D1 DB with the name or binding 'wvlabos-dev'` | The dev binding is missing from the active config | Use `--config wrangler.dev.jsonc`, or add the `DB_DEV` binding (it is in `wrangler.jsonc` already) |
| `incomplete input: SQLITE_ERROR` from `d1 execute --file` | A statement was split incorrectly | Split the seed per statement, or use `--command` for one statement |
| The catalogue loads but the API 404s | `_routes.json` not deployed | Confirm `dist/_routes.json` exists after the build |
| `/api/v1/...` returns the HTML page | `_redirects` shadowing the API | Confirm `dist/_routes.json` has `"include": ["/api/*"]` |
| Sign-in succeeds but every request is 401 | The session cookie was not stored | Check that the response carries **two** `Set-Cookie` headers and that the app is served over HTTPS |
| The seed reports an unknown platform id | The catalogue and the platform registry disagree | The seed refuses to run; the audit harness must be re-run (`npm run audit:app`) |
