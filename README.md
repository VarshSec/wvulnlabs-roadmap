<div align="center">

<a href="https://5c10b972.wvulnlabs-full.pages.dev/roadmap"><img src="public/banner.svg" alt="WvulnLabs — web vulnerability practice, measured" width="100%" /></a>

### Practice web vulnerabilities. Measure what you actually learned.

An open-source cybersecurity workbench that turns scattered lab practice into a
database-backed record of time, attempts, hints, mastery and spaced reviews.

[Docs](docs/getting-started.md) · [Features](#what-it-does) · [Architecture](#architecture) · [Roadmap](#roadmap) · [Contributing](#contributing)

[![CI](https://github.com/VarshSec/wvulnlabs-roadmap/actions/workflows/ci.yml/badge.svg)](https://github.com/VarshSec/wvulnlabs-roadmap/actions/workflows/ci.yml)
[![Security](https://github.com/VarshSec/wvulnlabs-roadmap/actions/workflows/security.yml/badge.svg)](https://github.com/VarshSec/wvulnlabs-roadmap/actions/workflows/security.yml)
[![Release](https://img.shields.io/github/v/release/VarshSec/wvulnlabs-roadmap?color=4ee08a&label=release)](https://github.com/VarshSec/wvulnlabs-roadmap/releases)
[![License](https://img.shields.io/badge/license-MIT-4ee08a)](LICENSE)
[![Stars](https://img.shields.io/github/stars/VarshSec/wvulnlabs-roadmap?color=4ee08a&label=stars)](https://github.com/VarshSec/wvulnlabs-roadmap/stargazers)
[![Forks](https://img.shields.io/github/forks/VarshSec/wvulnlabs-roadmap?color=4ee08a&label=forks)](https://github.com/VarshSec/wvulnlabs-roadmap/forks)
[![Issues](https://img.shields.io/github/issues/VarshSec/wvulnlabs-roadmap?color=4ee08a&label=issues)](https://github.com/VarshSec/wvulnlabs-roadmap/issues)
[![Last commit](https://img.shields.io/github/last-commit/VarshSec/wvulnlabs-roadmap?color=4ee08a)](https://github.com/VarshSec/wvulnlabs-roadmap/commits/main)

[![React](https://img.shields.io/badge/React-19.3-61dafb?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Pages%20%2B%20D1-f38020?logo=cloudflare&logoColor=white)](https://pages.cloudflare.com)
![Tests](https://img.shields.io/badge/tests-187%20unit%20%2B%20integration-4ee08a)

</div>

---

## Navigate

| Start here                            | Learn the system                      | Work on it                               |
| ------------------------------------- | ------------------------------------- | ---------------------------------------- |
| [Quick start](#quick-start)           | [Architecture](#architecture)         | [Contributing](#contributing)            |
| [Documentation index](docs/README.md) | [Security model](docs/security.md)    | [Changelog](CHANGELOG.md)                |
| [What it does](#what-it-does)         | [Data model](docs/DATABASE_SCHEMA.md) | [Development guide](docs/development.md) |
| [Why it exists](#why-it-exists)       | [API surface](#api-surface)           | [Test suite](#testing)                   |
| [Screenshots](#screenshots)           | [Security model](docs/security.md)    | [Roadmap](#roadmap)                      |

## Overview

Most security learners practise across many platforms: PortSwigger Web Security
Academy, OWASP Juice Shop, HackTheBox, TryHackMe, and their own local labs. The
learning is real. The record of it is usually a spreadsheet, a notes file, or
nothing at all.

That record is where practice stops being measurable:

- **Time is invisible.** You cannot tell whether a topic took an hour or a week.
- **Hints are forgotten.** You solved it — but with three hints and a write-up open.
- **Review never happens.** A lab solved in March is gone by June.
- **Data is trapped.** A cleared browser or a new laptop erases the history.

WvulnLabs replaces the spreadsheet with a small, self-hosted application:

|                     |                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Catalogue**       | 712 practice targets, 642 labs, 19 platforms and 32 vulnerability classes, validated against a source audit |
| **Practice engine** | Timed sessions, attempts, hints and outcomes, stored per user and recomputed on the server                  |
| **Mastery model**   | Per-vulnerability gates and weakness detection from real attempts, not from checkboxes                      |
| **Spaced reviews**  | A +3 / +7 / +14 / +30 day schedule with due, upcoming and completed queues                                  |
| **Ownership**       | Your Cloudflare D1 database is the source of truth. Export everything as JSON at any time                   |

Built with React 19, TypeScript, Cloudflare Pages Functions and D1. No AI provider,
no paid SaaS and no third-party identity provider at runtime.

> **WvulnLabs is a study workbench, not an attack tool.** It does not scan, proxy or
> send traffic to any target. It records work that you did in environments you are
> already allowed to use.

## Why it exists

Security practice has a measurement problem, not a content problem. There is more
free lab material than anyone can finish. What is missing is a truthful answer to
three questions:

1. **What have I actually learned?** Not "opened", not "watched" — solved, with the
   help level recorded.
2. **What is decaying?** Which solved topics need a review before they fade.
3. **Where am I weak?** Which vulnerability class has a low score despite many
   attempts.

WvulnLabs answers those three questions from stored rows. A new account shows `0`
and `—` on purpose. The application never shows sample data or invented progress.

## Screenshots

<div align="center">

**Workbench — today, queue, session timer and status strip**

<a href="screenshots/workbench.png"><img src="screenshots/workbench.png" alt="WvulnLabs workbench with the practice queue and mastery panel" width="100%" /></a>

**Search — facets, platforms and vulnerability classes**

<a href="screenshots/search.png"><img src="screenshots/search.png" alt="WvulnLabs lab search with facet filters" width="100%" /></a>

</div>

> Captured from the local build with a throwaway account. Regenerate them with
> `npm run screenshots` (see [docs/development.md](docs/development.md)).

## What it does

<details open>
<summary><b>Catalogue and search</b> — 712 targets, 17 views, one keyboard-first shell</summary>

<br/>

- 712 practice targets, 642 individual labs, 589 with an explicit source, 19
  platforms, 32 vulnerability classes, 51 canonical ids, 18 techniques and 7 attack
  chains.
- A desktop-first shell with an icon rail, facet sidebar, content column and context
  panel, plus tablet and mobile layouts.
- 17 views: Today, Queue, Search, Attack Chains, Vulnerabilities, Reviews, Knowledge
  Base, Mastery, Weaknesses, Blind Assessment, Bug Hunter, Platforms, Methodology,
  Hunter Skills, Blind Practice, History, Web Workbench and Data.
- A command palette for navigation and search across labs.

</details>

<details>
<summary><b>Practice sessions</b> — honest timing, attempts and hints</summary>

<br/>

- Start, pause, resume and complete a session. Elapsed time is computed on the server
  from an absolute accumulator, so a duplicated request cannot inflate it.
- Attempts and hint events are stored per user. A client-supplied score is ignored and
  recomputed on the server.
- Six structured note fields per lab, plus a personal writeup knowledge base.
- Blind practice: the API removes the vulnerability class from a blind lab until the
  user reveals it.

</details>

<details>
<summary><b>Mastery and reviews</b> — a model that says "not yet"</summary>

<br/>

- Per-vulnerability mastery gates and weakness detection, implemented once in
  `shared/engine/` and imported by both the client and the worker, so the two cannot
  disagree about a score.
- A +3 / +7 / +14 / +30 day review schedule with due, upcoming and completed queues.
- Recommendations and statistics computed from stored attempts only.

</details>

<details>
<summary><b>Data ownership</b> — export, import, migrate</summary>

<br/>

- Full JSON export of every private row.
- Import with a dry run and an explicit confirm, executed in one atomic batch, and
  idempotent on a second import.
- A one-time migration path for the earlier `localStorage` version of the tool.
- No account data leaves your deployment.

</details>

<details>
<summary><b>External sources</b> — NVD, GitHub, OWASP, PortSwigger</summary>

<br/>

- Four providers behind one interface for advisory and lab metadata.
- Sync is manual and incremental, with results stored per provider.
- A live sync has **not** been run from this repository (see
  [known limitations](#known-limitations)). The providers and their tests exist; the
  claims stop there.

</details>

## Why WvulnLabs

|                                  | Spreadsheet or notes file | Video course platform | **WvulnLabs**             |
| -------------------------------- | ------------------------- | --------------------- | ------------------------- |
| Tracks real third-party labs     | Manual                    | No                    | Yes, 712 curated targets  |
| Measures time on task            | If you remember           | Video minutes only    | Server-timed sessions     |
| Records hint usage               | No                        | No                    | Hint events per attempt   |
| Recomputes mastery from attempts | No                        | No                    | Yes, one shared engine    |
| Spaced review of solved topics   | No                        | No                    | +3 / +7 / +14 / +30 days  |
| Your data, exportable            | Yes                       | Rarely                | JSON export of every row  |
| Runs without a paid service      | Yes                       | No                    | Yes, Cloudflare free tier |
| Open source                      | No                        | No                    | MIT                       |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["React SPA<br/>17 views · command palette"]
  end

  subgraph "Cloudflare Pages"
    Assets["Static assets<br/>dist/"]
    API["Pages Functions<br/>/api/v1/*"]
  end

  D1[("Cloudflare D1<br/>catalogue + per-user rows")]
  Src["External sources<br/>NVD · GitHub · OWASP · PortSwigger"]

  SPA -->|fetch, same origin| API
  SPA -->|first load| Assets
  API -->|prepared statements| D1
  API -.->|manual sync| Src
```

The practice loop that the schema and the engine encode:

```mermaid
flowchart LR
  Q["Queue a lab"] --> S["Timed session"]
  S --> A["Attempt + hints"]
  A --> M["Mastery gate"]
  M -->|not yet| Q
  M -->|passed| R["Review at +3 / +7 / +14 / +30"]
  R --> S
```

Four rules the code keeps:

1. **D1 is authoritative.** `localStorage` holds UI state and an offline time queue
   only.
2. **The server owns identity.** A `userId` in a request body is ignored; identity
   comes from the session cookie.
3. **One engine module.** `shared/engine/` is imported by both `src/` and `functions/`.
4. **No invented data.** A missing value is stored as `NULL` and rendered as `—`.

Full design, data model and API contract:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) ·
[docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) ·
[docs/DATA_MIGRATION.md](docs/DATA_MIGRATION.md).

### API surface

24 routes under `/api/v1`: `auth` (register, login, logout, session), `labs`,
`vulnerabilities`, `platforms`, `queue`, `sessions`, `attempts`, `hints`, `reviews`,
`notes`, `writeups`, `bookmarks`, `preferences`, `me` (progress, stats, export,
import, validate) and `sync`. Every response is JSON; every failure uses one error
shape and never includes a stack trace or SQL text.

## Technology stack

| Layer              | Choice                                                              |
| ------------------ | ------------------------------------------------------------------- |
| UI                 | React 19.3, TypeScript 5.9, CSS Modules and a single token sheet    |
| Routing            | react-router-dom 7                                                  |
| Validation         | zod 4, shared by client and worker                                  |
| Build              | Vite 8 (Rolldown)                                                   |
| Hosting            | Cloudflare Pages                                                    |
| API                | Cloudflare Pages Functions (`functions/api/v1/**`)                  |
| Database           | Cloudflare D1 (SQLite) with five versioned SQL migrations           |
| Auth               | Self-hosted sessions on WebCrypto, PBKDF2-SHA-256 and hashed tokens |
| Unit and API tests | Vitest 4 (jsdom and the Workers runtime via Miniflare)              |
| End-to-end tests   | Playwright 1.64                                                     |
| Lint and format    | ESLint 10 with typescript-eslint, Prettier 3                        |

## Quick start

```bash
git clone https://github.com/VarshSec/wvulnlabs-roadmap.git
cd wvulnlabs-roadmap
npm ci

npx wrangler d1 migrations apply wvlabos --local
npm run db:seed

npm run cf:dev     # terminal 1 — API and D1 on 127.0.0.1:8788
npm run dev        # terminal 2 — app on http://localhost:5173
```

Open <http://localhost:5173>. The first screen creates the first local account.
Nothing leaves your machine.

**Requirements:** Node.js 22.12 or newer, npm 10 or newer. No Cloudflare account is
needed for local development; Wrangler runs D1 as a local SQLite file.

<details>
<summary><b>Step-by-step first run</b> (with troubleshooting)</summary>

<br/>

1. **Install.** `npm ci` installs the exact versions in `package-lock.json`. Use it
   instead of `npm install` so the lockfile cannot drift.
2. **Create the database.** `npx wrangler d1 migrations apply wvlabos --local`
   applies the five migrations. `npm run db:seed` loads the catalogue.
3. **Validate the seed.** `npm run db:validate` compares the database against the
   audit in `catalog/` and prints `CATALOG VALIDATION PASSED`.
4. **Run two processes.** The API is an HTTP server, so it cannot live inside the Vite
   process. Keep `npm run cf:dev` and `npm run dev` in separate terminals.
5. **Create an account.** The password is hashed locally with PBKDF2 and stored in
   your local D1 file.
6. **Add a lab.** Search for `xss` or `sql`, open a lab, choose **Add to queue**, then
   start the session from **Queue**.
7. **Reset.** Delete `.wrangler/`, re-apply the migrations and seed again.

| Symptom                  | Cause and fix                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `no such table`          | The API points at a different local database. Do not pass `--d1=DB` to `wrangler pages dev`; use `npm run cf:dev`. |
| `/api` returns 404       | Terminal 1 is not running, or it uses another port. Set `WVLABOS_API_TARGET`.                                      |
| Sign-in does nothing     | `Secure` cookies are dropped on plain HTTP. Use `localhost` or `127.0.0.1`.                                        |
| Type errors in the build | Run `npm run typecheck` to see the exact project and file.                                                         |

More: [docs/getting-started.md](docs/getting-started.md).

</details>

<details>
<summary><b>Configuration</b> — every variable is optional</summary>

<br/>

Copy `.env.example` to `.env` only to override a local default. Secrets for a
deployment belong in Cloudflare: `npx wrangler pages secret put <NAME>`.

| Variable                                   | Where      | Required | Purpose                                                  |
| ------------------------------------------ | ---------- | -------- | -------------------------------------------------------- |
| `DB`                                       | D1 binding | yes      | Primary database, configured in `wrangler.jsonc`         |
| `AUTH_SESSION_PEPPER`                      | secret     | no       | Binds stored session hashes to one deployment            |
| `NVD_API_KEY`                              | secret     | no       | Higher NVD rate limit for source sync                    |
| `GITHUB_TOKEN`                             | secret     | no       | Higher GitHub rate limit for advisory sync               |
| `AUTH_LOGIN_LIMIT` / `AUTH_REGISTER_LIMIT` | var        | no       | Rate-limit ceilings                                      |
| `MAX_BODY_BYTES`                           | var        | no       | Maximum JSON body size, default 262144                   |
| `VITE_API_BASE`                            | build      | no       | API base path, default `/api/v1`. Public, never a secret |

No secret is ever placed in a `VITE_*` variable, and production builds carry no
source maps.

</details>

<details>
<summary><b>Deployment to Cloudflare Pages</b></summary>

<br/>

```bash
npx wrangler login
npx wrangler d1 create wvlabos          # paste the real database_id into wrangler.jsonc
npx wrangler d1 migrations apply wvlabos --remote
npm run db:seed:prod
npm run db:validate:prod
npm run build
npx wrangler pages deploy dist
```

`wrangler.jsonc` in this repository still contains a placeholder `database_id`, so a
deploy needs your own D1 database first. The full path, including preview
deployments, custom domains and rollback, is in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and
[docs/cloudflare-pages.md](docs/cloudflare-pages.md).

</details>

## Project structure

```text
wvulnlabs-roadmap/
├── .github/            CI, CodeQL, dependency review, Dependabot, issue templates
├── catalog/            extracted catalogue snapshot and audit report
├── docs/               architecture, schema, deployment, security, FAQ
├── functions/          Pages Functions: /api/v1/*, auth, repositories, providers
├── migrations/         five versioned D1 SQL migrations
├── public/             static assets: logo, banner, routes, catalogue fallback
├── screenshots/        README images, captured from the local build
├── scripts/            seed, validate, catalogue build, packaging, screenshots
├── shared/             engine and validation modules used by client and worker
├── src/                React application: app shell, components, features, views
├── tests/              unit, integration and Playwright suites
└── tools/              read-only audit harnesses for the original application
```

## Testing

```bash
npm run lint             # ESLint, zero warnings allowed
npm run typecheck        # app, functions and node config projects
npm run test             # 187 unit and integration tests in 14 files
npm run test:e2e         # Playwright: first run, auth, sessions, notes, export/import, mobile
npm run build            # typecheck, copy legacy export tool, Vite build
```

Unit tests cover the engines, validation, dates and legacy conversion. Integration
tests run against a real D1 instance in the Workers runtime and include cross-user
ownership checks for every private table. End-to-end tests need a browser and a
running app; they are skipped automatically when no API URL is set. CI runs lint,
typecheck, tests and build on every push and pull request.

## Roadmap

Status is what is in this repository today, not what is planned.

| Area                                                   | Status  | Notes                                   |
| ------------------------------------------------------ | ------- | --------------------------------------- |
| Catalogue, 17 views, practice engine, mastery, reviews | Shipped | Validated by `npm run db:validate`      |
| D1 schema, migrations, seed and integrity checks       | Shipped | Five migrations                         |
| Self-hosted auth with ownership enforcement            | Shipped | Integration tests per private table     |
| Import, export and legacy migration                    | Shipped | Dry run, confirm and idempotent replay  |
| CI, CodeQL, dependency review, Dependabot              | Shipped | Workflows in `.github/`                 |
| Blind-mode reveal control in the UI                    | Next    | API enforced; no button yet             |
| First live external-source sync                        | Next    | Providers and tests exist; not run here |
| Scheduled sync Worker for NVD and GitHub               | Planned | Pages has no cron triggers              |
| Smaller first-load catalogue payload                   | Planned | Catalogue is about 952 KB today         |
| Coverage report published from CI                      | Planned | —                                       |
| Self-service account deletion                          | Planned | Export exists; delete button does not   |

Planned work is tracked in [issues](https://github.com/VarshSec/wvulnlabs-roadmap/issues)
and recorded in [CHANGELOG.md](CHANGELOG.md). Nothing on this list is claimed as done.

## Known limitations

1. **Live external-source sync has not been run** from this repository's environment.
2. **The scheduled sync Worker is documented, not deployed.** Cloudflare Pages has no
   cron triggers.
3. **The catalogue is fetched whole** (about 952 KB) on first load, then cached per
   browser.
4. **Blind-mode reveal is enforced by the API but has no button yet** in the UI.
5. **TypeScript is pinned to 5.9.3** and **Vitest to 4.1.12** because the surrounding
   tools declare those ranges.
6. **The command palette is a search palette**, not a full shell.
7. **Playwright may fall back to an already installed Chromium** when the pinned
   browser revision cannot be downloaded.
8. **There is no team or shared-workspace concept.** The schema is multi-user, but
   each account is separate.

## FAQ

<details>
<summary>Is this a hacking tool?</summary>

<br/>

No. It is a study workbench. It records which legal practice labs you worked on, for
how long, with which hints, and what you learned. It never sends traffic to a target.

</details>

<details>
<summary>Do I need a Cloudflare account?</summary>

<br/>

Not for local development. Wrangler runs D1 as a local SQLite file. A Cloudflare
account is needed only to deploy.

</details>

<details>
<summary>Why is my dashboard empty?</summary>

<br/>

Because you have not practised yet. Every number is computed from real rows, and a
new account shows `0` and `—` on purpose.

</details>

<details>
<summary>Where is my data stored?</summary>

<br/>

In a D1 (SQLite) database: a file under `.wrangler/` locally, your Cloudflare D1
database in production. The Data view exports everything as JSON.

</details>

<details>
<summary>Can other users see my notes?</summary>

<br/>

No. Every private row carries a user id, and the server filters by the identity from
the session cookie. The integration suite includes cross-user tests for every private
table.

</details>

<details>
<summary>Does it work on mobile?</summary>

<br/>

Yes. The layout adapts below 1280 px, 1024 px and 768 px, and Playwright checks the
app at 1440×900 and 390×844. The design is desktop-first, so the mobile layout is
additive.

</details>

<details>
<summary>Why is TypeScript not on the newest version?</summary>

<br/>

`typescript-eslint@8.72.0` declares `typescript <6.1.0`. Upgrading TypeScript before
the lint toolchain supports it would break `npm run lint`.

</details>

More questions: [docs/faq.md](docs/faq.md).

## Contributing

Contributions are welcome, including documentation fixes, test coverage and small
usability improvements.

- Read [CONTRIBUTING.md](CONTRIBUTING.md) and
  [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- Open an issue before a large change. Use the bug report or feature request template.
- Run `npm run lint && npm run typecheck && npm run test && npm run build` and say
  what you actually ran.
- Keep security rules intact: prepared statements, ownership filters, no secrets in
  the client bundle.
- Report security problems privately, never in a public issue.

| I want to…             | Go to                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| Report a bug           | [Bug report](https://github.com/VarshSec/wvulnlabs-roadmap/issues/new?template=bug_report.yml)           |
| Request a feature      | [Feature request](https://github.com/VarshSec/wvulnlabs-roadmap/issues/new?template=feature_request.yml) |
| Ask a question         | [SUPPORT.md](SUPPORT.md)                                                                                 |
| Report a vulnerability | [Private advisory](https://github.com/VarshSec/wvulnlabs-roadmap/security/advisories/new)                |
| Star the project       | [Stargazers](https://github.com/VarshSec/wvulnlabs-roadmap/stargazers)                                   |

## Security

- Prepared statements only; no SQL string concatenation.
- Ownership checks on every private row, bound to the server-side identity.
- PBKDF2-SHA-256 with 210,000 iterations; session tokens stored only as SHA-256 hashes.
- `HttpOnly; Secure; SameSite=Lax` cookies, double-submit CSRF, origin check on
  mutations, and rate limiting on authentication routes.
- No secret in any `VITE_*` variable; no source maps in production.
- A strict URL scheme allow-list for bookmarks and embedded resources.

Read [SECURITY.md](SECURITY.md) before you report an issue. Do not open a public
issue for a security problem.

## License

MIT © 2026 VarshSec / WvulnLabs. See [LICENSE](LICENSE).

The catalogue links to labs, articles and tools owned by other parties and does not
redistribute their content. Names and trademarks belong to their owners. See
[the third-party policy](docs/security.md#third-party-material).

## Acknowledgements

- [React](https://react.dev), [Vite](https://vite.dev),
  [TypeScript](https://www.typescriptlang.org) and [zod](https://zod.dev) for the
  application layer.
- [Cloudflare Pages and D1](https://developers.cloudflare.com/d1/) for hosting and
  storage.
- [Vitest](https://vitest.dev), [Playwright](https://playwright.dev) and
  [ESLint](https://eslint.org) for the checks.
- [PortSwigger Web Security Academy](https://portswigger.net/web-security),
  [OWASP](https://owasp.org), [NVD](https://nvd.nist.gov) and the other public
  platforms whose labs this catalogue points to.
- [Keep a Changelog](https://keepachangelog.com) and
  [Semantic Versioning](https://semver.org) for the release format.

<div align="center">

**If WvulnLabs is useful to you, a star helps other learners find it.**

[![Star](https://img.shields.io/badge/★%20Star%20this%20repository-4ee08a?style=for-the-badge)](https://github.com/VarshSec/wvulnlabs-roadmap/stargazers)

</div>
