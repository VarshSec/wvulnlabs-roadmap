# External Sources — vulnerability information integration

**Phase A deliverable.** Defines which external sources are used, how they are
retrieved, what is stored, and what is explicitly *not* done.

> **Nothing in this document is implemented yet.** It is a design contract for Phase F.
> No source is claimed to be connected until its integration test passes.

---

## 1. Principles

1. **Curated curriculum content is never silently replaced by external data.**
   The 712-record catalog in File B is the app's ground truth for *what to practise*.
   External sources add *context, provenance and references*.
2. **No proprietary content is copied.** PortSwigger lab instructions, solutions,
   answer keys and proprietary explanations are **never** ingested. Only
   title / URL / topic metadata that the site itself publishes.
3. **No indiscriminate scraping.** Every integration is a named provider with a
   documented endpoint, an allow-list, pagination, rate-limit handling and a sync
   timestamp.
4. **No fabricated metadata.** A missing CVSS score is stored as `NULL`, not `0.0`
   and not invented. A missing description is stored as `NULL`.
5. **Provider failure never breaks the app.** The application serves the last stored
   data and shows the last successful sync time.
6. **No secret reaches the frontend.** A GitHub token or an NVD key is a Workers
   secret, used only inside `functions/lib/providers/`.

---

## 2. Source map

| Source | Role | API | Auth | Rate limit | Used for |
|---|---|---|---|---|---|
| **PortSwigger Web Security Academy** | Canonical lab targets | No public JSON API | none | n/a | Topic/lab URLs already in the catalog; verified topic landing pages only |
| **OWASP** | Guidance & methodology | Static project pages + project JSON | none | n/a | Project URLs, WSTG / ASVS / Cheat Sheet references |
| **NVD / CVE** | CVE records | `https://services.nvd.nist.gov/rest/json/cves/2.0` | optional `apiKey` | 5 req/30 s without key, 50 req/30 s with key | CVE description, CVSS, references, published/modified dates |
| **GitHub** | Advisories + repository metadata | REST `GET /advisories`, `GET /repos/{o}/{r}` | optional `GITHUB_TOKEN` | 60 req/h unauth, 5 000 req/h with token | Security advisories, repo metadata, stars/licence |
| **OWASP Juice Shop / WebGoat / DVWA** | Practice environments | Project pages + release feeds | none | n/a | Canonical project URLs, local run commands, environment metadata |

---

## 3. Provider specifications

### 3.1 PortSwigger Web Security Academy

**What exists today.** The catalog already holds **verified canonical PortSwigger lab
URLs** (e.g. `https://portswigger.net/web-security/sql-injection/lab-login-bypass`) and
29 `TOPIC_URL` topic pages (`https://portswigger.net/web-security/...`). These are
**already correct** and are migrated as-is.

**What the provider does.** A `portswigger` provider that:
- takes the **existing catalog URLs** as input — it never discovers new URLs by
  crawling;
- performs a `HEAD` (then `GET` fallback) request to confirm the URL still resolves;
- records `status_code`, `final_url`, `checked_at`, `content_type`;
- records **only** the page's own `<title>` and, where the site publishes it, the
  topic heading — nothing else.

**Explicitly not done.**
- No scraping of lab instructions, solutions, or answer keys.
- No bypassing of access controls, rate limits, or robots restrictions.
- No assumption that a public API exists — PortSwigger publishes no public JSON API
  for the lab catalogue, so the provider is a **link checker**, not a catalogue crawler.

**Stored:** `lab_sources` rows (`source_id='portswigger'`, `source_url`, `source_type`,
`checked_at`, `http_status`, `notes`).

---

### 3.2 OWASP

**What exists today.** The catalog references OWASP projects (Juice Shop, WebGoat,
Mutillidae, crAPI, NodeGoat, Juice Shop MultiJuicer, Security Shepherd, WrongSecrets,
Security Ninjas, DVWA) with canonical `owasp.org` project URLs and local Docker run
commands.

**What the provider does.** A `owasp` provider that:
- resolves each OWASP project name to its canonical `owasp.org/www-project-*` URL;
- optionally reads the project's `project.json` / release feed **if the project
  publishes one at a stable, documented location**;
- records the project URL, the latest release tag, the release date and the
  `checked_at` timestamp.

**Link targets stored (authoritative, not scraped):**
- `https://owasp.org/www-project-web-security-testing-guide/` (WSTG)
- `https://owasp.org/www-project-application-security-verification-standard/` (ASVS)
- `https://owasp.org/www-project-top-ten/` (Top 10)
- `https://owasp.org/www-project-cheat-sheets/` (Cheat Sheets)

**Explicitly not done.** No bulk copying of OWASP prose into the app; OWASP content is
**linked and attributed**, not republished.

---

### 3.3 NVD / CVE

**Endpoint.** `GET https://services.nvd.nist.gov/rest/json/cves/2.0`

| Parameter | Use |
|---|---|
| `cveId` | Fetch one CVE |
| `lastModStartDate` / `lastModEndDate` | Incremental sync window |
| `resultsPerPage` / `startIndex` | Pagination (max 2 000 per page) |
| `apiKey` | Optional; raises the rate limit |

**Normalisation.** One NVD CVE record → one row in `cve_records` plus one or more
`cve_references`:

| NVD field | Column | Rule |
|---|---|---|
| `cve.id` | `cve_id` | PK |
| `cve.published` | `published_at` | ISO-8601 UTC |
| `cve.lastModified` | `last_modified_at` | ISO-8601 UTC |
| `cve.vulnStatus` | `status` | e.g. `Analyzed`, `Modified`, `Rejected` |
| `cve.descriptions[lang='en']` | `summary` | `NULL` if absent — never invented |
| `cve.metrics.cvssMetricV31/V30/V2[]` | `cvss_version`, `cvss_score`, `cvss_severity`, `cvss_vector` | Best available version wins; `NULL` if none published |
| `cve.configurations[].nodes[].cpeMatch[]` | `cve_affected_products` (JSON) | Stored as supplied |
| `cve.references[]` | `cve_references` rows | `url`, `source`, `tags` |
| `cve.weaknesses[].description[]` | `cwe_ids` (JSON) | — |

**Rate limits & caching.**
- Without a key: 5 requests / 30 s. With `NVD_API_KEY`: 50 requests / 30 s.
- The sync worker sleeps between pages and **reschedules itself** rather than
  hammering the API.
- Sync is **incremental**: it asks for records modified since the last successful
  `last_modified_at` watermark.
- `source_sync_runs` stores `started_at`, `finished_at`, `status`, `records_seen`,
  `records_written`, `next_cursor`, `error`.
- A failed run leaves the previous watermark intact — the next run re-fetches the
  same window.

**Not done.** No full-dataset download. No CVSS score invented when the NVD has none.
No re-distribution of the NVD dataset.

---

### 3.4 GitHub

**Endpoints.**
- `GET https://api.github.com/advisories?per_page=100&page=N` — repository security
  advisories.
- `GET https://api.github.com/repos/{owner}/{repo}` — repository metadata.
- `GET https://api.github.com/repos/{owner}/{repo}/releases/latest` — latest release.

**Normalisation.**

| GitHub field | Column | Rule |
|---|---|---|
| `ghsa_id` | `ghsa_id` | Unique |
| `cve_id` | `cve_id` | Nullable |
| `summary` | `summary` | — |
| `description` | `description` | — |
| `severity` | `severity` | `low|medium|high|critical` |
| `published_at` / `updated_at` | `published_at` / `updated_at` | ISO-8601 UTC |
| `html_url` | `url` | — |
| `type` | `advisory_type` | Distinguishes **official** repository advisories from community submissions |
| `cvss.score` / `cvss.vector_string` | `cvss_score` / `cvss_vector` | `NULL` when absent |
| `repository.full_name` | `repo_full_name` | — |

**Record distinction (required by the brief).** Three separate kinds are stored with
an explicit `record_kind` discriminator:

| `record_kind` | Meaning |
|---|---|
| `official_advisory` | Published by the repository owner / GitHub Security Advisory |
| `repository` | Repository metadata (stars, licence, pushed_at, default_branch) |
| `community` | Community-submitted, not owner-verified |

**Not done.** The private token is a Workers secret (`GITHUB_TOKEN`) and never appears
in the bundle, the API responses, or the logs. Advisory **descriptions** are stored as
reference metadata for the catalogue — they are not republished as the app's own
guidance.

---

### 3.5 Practice environments (Juice Shop, WebGoat, DVWA, …)

**What exists today.** The catalog's `platforms` table already holds 112 platform
records with canonical URLs, `type`, `access`, `web` flags and setup notes. The
`labs` table holds 456 `environment='local'` records with a `cmd` (Docker run command).

**What the provider does.** A `platforms` provider that:
- re-verifies each platform's canonical URL resolves;
- verifies each **project** URL still points at the official project (e.g. the OWASP
  project's own page, or the repository under the official organisation);
- records `checked_at`, `http_status`, `final_url`;
- for GitHub-hosted platforms, reads the repository's `default_branch` and
  `pushed_at` so "the project moved" is detectable.

**Explicitly not done.**
- The app **never** claims a local environment is "available" or "running". It records
  the documented `docker run` command and links to the project documentation. The
  status strip says *"not verified as running"*, never *"ready"*.
- No attempt to reach a user's `localhost`, to start containers, or to scan the
  user's network.

---

## 4. Provider architecture

Every provider implements one interface:

```ts
export interface SourceProvider {
  id: string;                    // 'nvd' | 'github' | 'owasp' | 'portswigger' | 'platforms'
  label: string;
  documentationUrl: string;
  rateLimitPerWindow: number;
  windowSeconds: number;
  requiresSecret?: string;       // 'GITHUB_TOKEN' | 'NVD_API_KEY'

  /** Normalise one raw provider record into the app's shape. Pure. */
  normalize(raw: unknown): NormalizedRecord[];

  /** Fetch a page of raw records. Handles pagination + retry + rate limiting. */
  fetchPage(ctx: ProviderContext, cursor?: string): Promise<{ records: unknown[]; nextCursor?: string }>;
}
```

Directory:

```
functions/lib/providers/
├─ index.ts        # registry, manual sync orchestration
├─ types.ts        # SourceProvider, ProviderContext, NormalizedRecord
├─ nvd.ts
├─ github.ts
├─ owasp.ts
├─ portswigger.ts
├─ platforms.ts
└─ http.ts         # shared fetch with timeout, retry/backoff, rate-limit budget
```

### 4.1 Rules every provider follows

| Rule | Implementation |
|---|---|
| Timeout | 10 s per request via `AbortSignal.timeout` |
| Retry | Max 3 attempts, exponential backoff `500ms → 1s → 2s`, **not** on 4xx |
| Rate limit | A per-provider token budget; `429` honours `Retry-After` and aborts the run cleanly |
| Pagination | Cursor-based; the cursor is persisted in `source_sync_runs.next_cursor` so a run can resume |
| Safe upsert | `INSERT … ON CONFLICT DO UPDATE` on a natural key |
| Sync timestamp | `last_success_at` per provider, shown in the UI |
| Provenance | Every stored row carries `source_id` and `source_url` |
| Idempotency | Re-running a sync never duplicates rows |
| Isolation | A provider failure is caught, recorded on the run row, and **does not** abort the other providers |

### 4.2 Sync status model

`source_sync_runs` columns:
`id, provider_id, started_at, finished_at, status (`running|success|partial|failed`),
records_seen, records_written, records_skipped, next_cursor, error_code, error_message`.

The UI's status strip reads `GET /api/v1/sync/status` and shows, per provider:
`last successful sync <time> · <n> records · <next attempt>` — or, on failure,
`last sync failed <time> — showing data from <last success>`.

---

## 5. Synchronisation trigger

**Primary (supported, documented, implemented):** an authenticated manual trigger.

```
POST /api/v1/sync/:provider      { "mode": "incremental" | "full" }
```

Requires an authenticated session. Rate limited to 1 run per provider per 5 minutes.
Returns the `source_sync_runs` row id; the client polls
`GET /api/v1/sync/status?provider=…`.

**Secondary (scheduled):** a **separate Cloudflare Worker** with a cron trigger,
because **Cloudflare Pages does not run scheduled tasks**.

```
wrangler.sync.jsonc
{
  "name": "wvlabos-sync",
  "main": "functions/sync/scheduled.ts",
  "compatibility_date": "2026-10-01",
  "triggers": { "crons": ["17 3 * * *"] },       // 03:17 UTC daily
  "d1_databases": [ { "binding": "DB", "database_name": "wvlabos", "database_id": "<PLACEHOLDER>" } ]
}
```

The scheduled worker performs the **same** provider code path as the manual trigger,
so there is exactly one implementation. It is optional: the app is fully functional
with manual sync only.

**Dev / prod separation.** `wrangler.dev.jsonc` and `wrangler.prod.jsonc` bind
different D1 databases. The sync worker has its own config file. The seed/import
scripts accept `--db=<name>` to target the right database.

---

## 6. URL allow-list

External URLs are validated on the server before they are stored.

| Rule | Value |
|---|---|
| Allowed schemes | `http:`, `https:` only |
| Blocked schemes | `javascript:`, `data:`, `file:`, `blob:`, `vbscript:`, `about:`, `chrome:` |
| Scheme-less input | Upgraded to `https:` when it looks like a host (`^[\w-]+(\.[\w-]+)+`), else rejected |
| Host allow-list for **embedded** content | `portswigger.net`, `owasp.org`, `developer.mozilla.org`, `cwe.mitre.org`, `www.rfc-editor.org`, `gchq.github.io`, `regex101.com`, `jwt.io`, `petstore.swagger.io`, `graphql.org`, `www.postman.com`, `ctftime.org`, `book.hacktricks.xyz`, `github.com` |
| Everything else | **External only** — opens in a new tab with `rel="noopener noreferrer"`, never framed |

This mirrors the legacy `wbSafeUrl()` behaviour and extends it with a server-side
host allow-list for embeddable content.

---

## 7. What is stored, exactly

| Table | Contents | Source |
|---|---|---|
| `lab_sources` | Per-lab source attribution: `source_id`, `source_url`, `source_type`, `checked_at`, `http_status`, `notes` | PortSwigger / platforms |
| `platform_sources` | Per-platform URL + verification state | platforms |
| `cve_records` | Normalised CVE metadata | NVD |
| `cve_references` | CVE reference URLs | NVD |
| `cve_affected_products` (JSON column on `cve_records`) | CPE matches as supplied | NVD |
| `github_advisories` | Advisories with `record_kind` discriminator | GitHub |
| `github_repositories` | Repository metadata | GitHub |
| `owasp_projects` | Project URL, latest release, checked_at | OWASP |
| `source_sync_runs` | One row per sync attempt per provider | all |

**No table stores scraped article text.** Descriptions/summaries are stored only for
CVE and advisory records, where the provider's own terms permit it and where the
record is attributed with `source_id` + `source_url`.

---

## 8. Relationship to the local catalog

The catalog's `labs` table already has `verifiedSource`, `verificationDate` and a
`verification` JSON block. Those columns are **migrated verbatim**; the providers
**extend** that provenance (adding `checked_at`, `http_status`, `final_url`) rather
than replacing it.

The relationship between a lab and its vulnerability category is preserved exactly as
the catalog defines it: `labs.vulnerability_id → vulnerabilities.id`, plus
`labs.category_id → categories.id` and `labs.variant_id → variants.id`.

A provider sync **never** rewrites `labs.title`, `labs.objective`, `labs.subtype` or
any pedagogical field. Only provider-owned columns are written.

---

## 9. Provider test plan

Each provider has a unit test with a **recorded representative response** (a
trimmed, real-shaped fixture) and an integration test against a mocked `fetch`:

| Test | Assertion |
|---|---|
| `nvd.normalize` | A CVSS 3.1 record maps to the right score/severity/vector; a record with **no** CVSS maps to `NULL`, not `0` |
| `nvd.normalize` | A record with no English description maps to `summary = NULL` |
| `nvd.fetchPage` | `startIndex` advances; `totalResults` exhaustion ends the loop |
| `nvd.rateLimit` | A `429` with `Retry-After` aborts the run and records `status='partial'` |
| `github.normalize` | An advisory with `type='reviewed'` is classified `record_kind='official_advisory'` |
| `github.normalize` | A community-submitted advisory is classified `record_kind='community'` |
| `github.fetchPage` | The `Authorization: Bearer` header is only added when the secret exists |
| `owasp.normalize` | A project resolves to its canonical `owasp.org` URL; a redirect to a non-project host is rejected |
| `portswigger.normalize` | A 404 marks the lab source as stale but **does not delete the lab** |
| `platforms.normalize` | `http://localhost` is not treated as a valid public platform URL |
| `http.retry` | 5xx retries with backoff; 4xx does not retry |
| `sync.isolation` | One provider failing does not prevent the others from syncing |
| `sync.idempotency` | Running a provider twice produces no duplicate rows |

---

## 10. Legal / ethical boundary

| Do | Do not |
|---|---|
| Link to PortSwigger lab pages | Copy PortSwigger instructions, solutions or answers |
| Link to OWASP pages and store project metadata | Republish OWASP prose as the app's own content |
| Store NVD CVE metadata with attribution | Re-distribute the NVD dataset; invent CVSS scores |
| Store GitHub advisory metadata with attribution | Present community advisories as official; expose the token |
| Store canonical project URLs and Docker commands | Claim a local environment is running or reachable |
| Use the NVD and GitHub APIs per their terms | Bypass rate limits, robots rules or access controls |
