<div align="center">

<img src="public/logo.svg" alt="WvulnLabs logo" width="96" height="96" />

# WvulnLabs

**An open-source cybersecurity workbench for web vulnerability practice, research and learning.**

Track real training labs, run timed practice sessions, schedule spaced reviews and measure mastery — with your own Cloudflare D1 database as the source of truth.

[Live demo](https://5c10b972.wvulnlabs-full.pages.dev/roadmap) · [Documentation](docs/getting-started.md) · [Report a bug](https://github.com/VarshSec/wvulnlabs-roadmap/issues/new?template=bug_report.yml) · [Security policy](SECURITY.md)

[![CI](https://github.com/VarshSec/wvulnlabs-roadmap/actions/workflows/ci.yml/badge.svg)](https://github.com/VarshSec/wvulnlabs-roadmap/actions/workflows/ci.yml)
[![Security](https://github.com/VarshSec/wvulnlabs-roadmap/actions/workflows/security.yml/badge.svg)](https://github.com/VarshSec/wvulnlabs-roadmap/actions/workflows/security.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-4ee08a.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.12-339933.svg)](https://nodejs.org)
[![React](https://img.shields.io/badge/react-19.3-61dafb.svg)](https://react.dev)
[![Cloudflare Pages](https://img.shields.io/badge/Cloudflare-Pages%20%2B%20D1-f38020.svg)](https://pages.cloudflare.com)

</div>

---

## Table of contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Core features](#core-features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Requirements](#requirements)
- [Installation](#installation)
- [Local development](#local-development)
- [Environment configuration](#environment-configuration)
- [Build](#build)
- [Testing](#testing)
- [Deployment](#deployment)
- [Security](#security)
- [Project structure](#project-structure)
- [Contributing](#contributing)
- [Roadmap](#roadmap)
- [Known limitations](#known-limitations)
- [License](#license)
- [Maintainer](#maintainer)

---

## Overview

WvulnLabs (internally `wvlabos`, "Web Vulnerability Lab OS") is a **database-backed
workbench for practising web vulnerabilities against real, legal training targets**.

Most practice trackers live in a spreadsheet or in browser `localStorage`. That means
lost data, no history, no multi-device view and no way to measure learning. WvulnLabs
replaces the spreadsheet with a small, self-hosted web application:

- a curated catalogue of real practice targets on public platforms;
- a practice engine that tracks time, attempts, hints and outcomes;
- a mastery model that scores understanding, not just checkbox progress;
- a spaced-review scheduler for concepts you have already touched.

Everything runs on Cloudflare Pages with Pages Functions and a D1 (SQLite) database.
There is no vendor lock-in beyond Cloudflare, no AI provider requirement and no paid
SaaS dependency at runtime.

**This is a study and research tool.** It does not scan, attack or proxy any target.
It records what you did in environments that you are already allowed to use.

## Screenshots

| Workbench | Lab search |
| --- | --- |
| ![Workbench](screenshots/workbench.png) | ![Search](screenshots/search.png) |

> Screenshots are captured from the local build. Run `npm run screenshots` after
> `npm ci` to regenerate them (see [docs/development.md](docs/development.md)).

## Core features

Every item below exists in this repository today.

| Area | What it does |
| --- | --- |
| **Catalogue** | 712 practice targets, 642 individual labs, 589 with an explicit source, 19 platforms, 32 vulnerability classes, 51 canonical ids, 18 techniques and 7 attack chains |
| **17 views** | Today, Queue, Search, Attack Chains, Vulnerabilities, Reviews, Knowledge Base, Mastery, Weaknesses, Blind Assessment, Bug Hunter, Platforms, Methodology, Hunter Skills, Blind Practice, History, Web Workbench, Data |
| **Practice sessions** | Start, pause, resume and complete a session; elapsed time is computed server-side from an absolute accumulator, so a duplicated request cannot inflate it |
| **Attempts and hints** | Attempt records and hint events are stored per user; a client-supplied score is ignored and recomputed on the server |
| **Spaced reviews** | A +3 / +7 / +14 / +30 day schedule with due, upcoming and completed queues |
| **Mastery model** | Per-vulnerability mastery gates and weakness detection, implemented once in `shared/engine/` and used by both client and worker |
| **Blind practice** | The server removes the vulnerability class from a blind lab until the user reveals it |
| **Notes and writeups** | Six structured note fields per lab plus a personal writeup knowledge base |
| **Import and export** | Full JSON export, a dry-run/confirm import with an atomic batch, and an idempotent second import |
| **Self-hosted auth** | PBKDF2-SHA-256 password hashing, hashed opaque sessions, double-submit CSRF and rate limiting, with no third-party identity provider |
| **External sources** | NVD, GitHub, OWASP and PortSwigger providers behind one interface (see [limitations](#known-limitations)) |
| **Responsive layout** | Desktop grid from the reference design, plus tablet and mobile layouts (5 Playwright checks at 1440×900 and 390×844) |

## Technology stack

| Layer | Choice |
| --- | --- |
| UI | React 19.3, TypeScript 5.9, CSS Modules and a single token sheet |
| Routing | react-router-dom 7 |
| Validation | zod 4, shared by client and worker |
| Build | Vite 8 (Rolldown) |
| Hosting | Cloudflare Pages |
| API | Cloudflare Pages Functions (`functions/api/v1/**`) |
| Database | Cloudflare D1 (SQLite), versioned SQL migrations |
| Auth | Self-hosted sessions on WebCrypto (`crypto.subtle`) |
| Unit and API tests | Vitest 4 (unit in jsdom, integration in the Workers runtime via Miniflare) |
| End-to-end tests | Playwright 1.64 |
| Linting and formatting | ESLint 10 plus typescript-eslint, Prettier 3 |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    SPA["React SPA<br/>17 views, command palette"]
  end

  subgraph "Cloudflare Pages"
    Assets["Static assets<br/>dist/"]
    API["Pages Functions<br/>/api/v1/*"]
  end

  D1[("Cloudflare D1<br/>catalogue + per-user data")]
  Src["External sources<br/>NVD, GitHub, OWASP, PortSwigger"]

  SPA -->|fetch, same origin| API
  SPA -->|first load| Assets
  API --> D1
  API -.->|manual sync| Src
```

Design rules that the code keeps:

1. **D1 is authoritative.** `localStorage` only holds UI state and an offline time queue.
2. **The server owns identity.** A `userId` in a request body is ignored; identity comes
   from the session cookie.
3. **One engine module.** `shared/engine/` is imported by both `src/` and `functions/`,
   so client and server cannot disagree about a score.
4. **No invented data.** A missing value is stored as `NULL` and rendered as `—`.

A longer description, the API table and the data model are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

## Requirements

- Node.js **22.12 or newer** (Vite 8 and Wrangler 4 both require a modern Node).
- npm **10** (the repository ships `package-lock.json`; use `npm ci` for a clean install).
- Optional: a Cloudflare account for deployment, and Chromium for end-to-end tests.

## Installation

```bash
git clone https://github.com/VarshSec/wvulnlabs-roadmap.git
cd wvulnlabs-roadmap
npm ci
```

Local database, then the app:

```bash
npx wrangler d1 migrations apply wvlabos --local
npm run db:seed
npm run cf:dev     # terminal 1 — API and Pages Functions on 127.0.0.1:8788
npm run dev        # terminal 2 — Vite on 127.0.0.1:5173
```

Open <http://127.0.0.1:5173>. The first screen creates the first account.

## Local development

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server with a `/api` proxy to `wrangler pages dev` |
| `npm run cf:dev` | Cloudflare Pages runtime with D1 on port 8788 |
| `npm run lint` | ESLint, zero warnings allowed |
| `npm run typecheck` | Three TypeScript projects: app, functions, node config |
| `npm run test` | Vitest unit and integration suites |
| `npm run test:e2e` | Playwright end-to-end suite |
| `npm run build` | Typecheck, copy the legacy export tool, Vite production build |
| `npm run format` / `format:check` | Prettier write / check |

Full instructions, including how to reset the local database: [docs/development.md](docs/development.md).

## Environment configuration

All runtime configuration is optional. Copy `.env.example` to `.env` only when you need
to override something locally. Secrets for a deployment belong in Cloudflare, not in a
file: `npx wrangler pages secret put <NAME>`.

| Variable | Where | Required | Purpose |
| --- | --- | --- | --- |
| `DB` | D1 binding | yes | Primary database (configured in `wrangler.jsonc`) |
| `AUTH_SESSION_PEPPER` | secret | no | Binds stored session hashes to one deployment |
| `NVD_API_KEY` | secret | no | Higher NVD rate limit for source sync |
| `GITHUB_TOKEN` | secret | no | Higher GitHub API rate limit for advisory sync |
| `AUTH_LOGIN_LIMIT` / `AUTH_REGISTER_LIMIT` | var | no | Rate-limit ceilings |
| `MAX_BODY_BYTES` | var | no | Maximum JSON body size, default 262144 |
| `VITE_API_BASE` | build | no | API base path, default `/api/v1`. Public, never a secret |
| `WVLABOS_API_TARGET` | dev only | no | Vite proxy target when the API is not on port 8788 |

## Build

```bash
npm run build     # writes dist/
npm run preview   # serves dist/ locally
```

The build fails on any TypeScript error. Source maps are disabled in production
(`vite.config.ts`), so the deployed bundle does not expose original sources.

## Testing

```bash
npm run test            # unit + integration
npm run test:unit       # engines, validation, dates, migration logic
npm run test:integration# API and D1 inside the Workers runtime
npm run test:e2e        # Playwright, needs a browser and a running app
```

The suites are documented in [docs/development.md](docs/development.md). Tests that need
a running API are skipped automatically when the API URL is not set, so a local
`npm run test` never fails because of missing infrastructure.

## Deployment

Cloudflare Pages with Pages Functions and D1. The short version:

```bash
npx wrangler login
npx wrangler d1 create wvlabos            # paste the real database_id into wrangler.jsonc
npx wrangler d1 migrations apply wvlabos --remote
npm run db:seed:prod
npm run db:validate:prod
npm run build
npx wrangler pages deploy dist
```

Step-by-step instructions are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). The Pages
integration, preview deployments, custom domains and rollback are in
[docs/cloudflare-pages.md](docs/cloudflare-pages.md).

## Security

- Prepared statements only; no SQL string concatenation.
- Ownership checks on every private row, bound to the server-side identity.
- PBKDF2-SHA-256 with 210,000 iterations; session tokens stored only as SHA-256 hashes.
- `HttpOnly; Secure; SameSite=Lax` cookies, double-submit CSRF, origin check on mutations.
- Rate limiting for authentication endpoints.
- No secret in any `VITE_*` variable; no source maps in production.
- A strict URL scheme allow-list for bookmarks and embedded resources.

The full policy and how to report a vulnerability privately are in
[SECURITY.md](SECURITY.md). Please do not open a public issue for a security problem.

## Project structure

```text
wvulnlabs-roadmap/
├── .github/             CI, CodeQL, dependency review, Dependabot, issue templates
├── catalog/             extracted catalogue snapshot and audit report
├── docs/                architecture, schema, deployment, migration, external sources
├── functions/           Cloudflare Pages Functions: /api/v1/* and shared lib code
├── migrations/          versioned D1 SQL migrations
├── public/              static assets: logo, routes, catalogue fallback
├── screenshots/         documentation images
├── scripts/             seed, validate, catalogue build, packaging
├── shared/              engine and validation modules used by client and worker
├── src/                 React application
├── tests/               unit, integration and end-to-end suites
└── tools/               read-only audit harnesses for the original application
```

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) first. In short: open an issue, keep changes
focused, run `npm run lint && npm run typecheck && npm run test && npm run build`, and
describe what you actually tested.

## Roadmap

- [x] Catalogue, 17 views, practice engine, mastery and reviews
- [x] D1 schema, migrations, seed and integrity validation
- [x] Self-hosted authentication with ownership enforcement
- [x] Import, export and legacy migration
- [ ] Wire the blind-mode reveal action to a UI control
- [ ] Run a live external-source sync and store the results
- [ ] Deploy the scheduled sync Worker (Pages cannot run cron triggers)
- [ ] Lighter first-load catalogue bootstrap (the whole catalogue is currently 952 KB)
- [ ] Coverage report published from CI

## Known limitations

These are honest, current limits — not placeholders:

1. **Live external-source sync has not been run** from this repository's environment.
   The providers, normalisation and tests exist; the NVD and GitHub calls were not made.
2. **The scheduled sync Worker is documented, not deployed.** Cloudflare Pages has no
   cron triggers.
3. **The catalogue is fetched whole** (about 952 KB) on first load and then cached per
   browser.
4. **Blind-mode reveal is enforced by the API but has no button yet** in the UI.
5. **TypeScript is pinned to 5.9.3** and **Vitest to 4.1.12** because the surrounding
   tools declare those ranges.
6. **The command palette is a search palette**, not a full shell. The original scripted
   `vuln next` style sub-commands are not ported.
7. **Playwright may fall back to an already installed Chromium** when the pinned browser
   revision cannot be downloaded.

## License

MIT © 2026 VarshSec / WvulnLabs. See [LICENSE](LICENSE).

The catalogue references third-party labs, articles and tools that belong to their own
owners. This repository links to them and does not redistribute their content. See
[NOTICE](docs/security.md#third-party-material) for the policy.

## Maintainer

**VarshSec** — [github.com/VarshSec](https://github.com/VarshSec)

Questions that are not security issues: open a discussion or an issue, or read
[SUPPORT.md](SUPPORT.md).
