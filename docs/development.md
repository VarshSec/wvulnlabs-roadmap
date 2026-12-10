# Development guide

## Project layout

```text
src/          React app: app shell, components, features, styles, api client
functions/    Pages Functions: /api/v1 routes plus lib (auth, db, http, repositories, providers)
shared/       Pure modules imported by both src/ and functions/: engine, types, validation
migrations/   D1 SQL, applied in order
scripts/      Seed, validate, catalogue build, packaging, screenshots
tests/        unit/ (jsdom), integration/ (Workers runtime), e2e/ (Playwright)
tools/        Read-only audit harnesses for the original application
docs/         Design, schema, deployment and migration documentation
catalog/      Extracted catalogue snapshot and integrity report
public/       Static assets, SPA routes, catalogue fallback
```

Import aliases: `@` points to `src/`, `@shared` points to `shared/`. The worker imports
`@shared` through `tsconfig.functions.json`.

## Daily commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server, port 5173, proxies `/api` to the Pages runtime |
| `npm run cf:dev` | `wrangler pages dev dist` with the D1 binding, port 8788 |
| `npm run lint` | ESLint, zero warnings allowed |
| `npm run typecheck` | App, functions and node TypeScript projects |
| `npm run test` | Vitest: unit and integration |
| `npm run test:unit` | Only the pure unit tests |
| `npm run test:integration` | Only the API and D1 tests in the Workers runtime |
| `npm run test:e2e` | Playwright end-to-end suite |
| `npm run build` | Typecheck, copy the legacy export tool, Vite build |
| `npm run format` | Prettier write |
| `npm run format:check` | Prettier check, used by reviewers |

## Testing in detail

### Unit tests (`tests/unit`)

Pure functions from `shared/engine/` and `shared/validation/`: scoring, mastery gates,
weakness triggers, the +3/+7/+14/+30 review schedule, recommendations, statistics, date
handling, legacy state conversion and provider normalisation. They run in jsdom and need
no database.

### Integration tests (`tests/integration`)

Route handlers against a real D1 database inside the Workers runtime, through
`@cloudflare/vitest-plugin`. `vitest.config.ts` reads `migrations/*.sql` at config time
and writes `tests/integration/generated-schema.ts`; that file is generated, so do not
edit it by hand.

They cover authentication, ownership isolation between two users, validation failures,
pagination, idempotent attempts and the import endpoint.

### End-to-end tests (`tests/e2e`)

Playwright at 1440×900 and 390×844, plus a mobile project for the responsive spec. The
suite starts `vite` automatically unless `E2E_BASE_URL` is set. API-backed tests are
skipped when the API URL is absent, so the suite stays usable without the worker.

```bash
npx playwright install chromium   # once per machine
npm run test:e2e
```

### Screenshots

```bash
npm run screenshots
```

Writes `screenshots/workbench.png` and `screenshots/search.png` from the built app. It
needs the API running (`npm run cf:dev`) and a seeded database, because a screenshot of a
broken page is worse than no screenshot.

## Database work

```bash
npm run db:migrate         # apply local migrations
npm run db:seed            # load the catalogue into the local database
npm run db:validate        # verify the seeded catalogue against catalog/catalog-report.json
npm run db:migrate:prod    # apply to the remote database (needs Cloudflare credentials)
```

Rules for a schema change:

1. Add a new numbered migration. Never edit a migration that has already run.
2. Update `docs/DATABASE_SCHEMA.md`.
3. Keep every private table filtered by `user_id` in the repository layer.
4. Add an integration test for the new shape.

## Adding an API route

1. Create `functions/api/v1/<name>/index.ts` (or `<name>/[id].ts` for a parameter).
2. Use the shared helpers in `functions/lib/http.ts` for JSON, errors and status codes.
3. Validate the body with a zod schema from `shared/validation/`.
4. Take the user id from the session with the auth helper. Never from the request body.
5. Put database access in `functions/lib/repositories/`.
6. Add the route to the API table in `docs/ARCHITECTURE.md`.
7. Add an integration test.

## Debugging

- **Worker logs:** the `npm run cf:dev` terminal prints every request and error.
- **Client errors:** the browser console. A 4xx shows the API error contract
  `{ error: { code, message } }`.
- **SQL:** the repository layer prepares statements. Add a temporary `console.log` of the
  prepared SQL and its bindings in the local worker only; never log user data in a shared
  environment.
- **Type errors in the worker:** run `npx tsc --noEmit -p tsconfig.functions.json`.

## Version pins you should not undo casually

- **TypeScript 5.9.3** — `typescript-eslint@8.72.0` declares `<6.1.0`.
- **Vitest 4.1.12** — `@cloudflare/vitest-plugin@1.4.5` declares `^4.1.0`.
- **React 19.3** — the UI is written for the React 19 runtime.

## Commit and review

Run the four checks before you push:

```bash
npm run lint && npm run typecheck && npm run test && npm run build
```

Then follow [CONTRIBUTING.md](../CONTRIBUTING.md).
