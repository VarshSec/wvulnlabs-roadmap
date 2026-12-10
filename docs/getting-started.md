# Getting started

This guide takes you from a fresh clone to a running app with a local database, in about
five minutes.

## 1. Requirements

| Tool | Version | Check |
| --- | --- | --- |
| Node.js | 22.12 or newer | `node -v` |
| npm | 10 or newer | `npm -v` |

## 2. Clone and install

```bash
git clone https://github.com/VarshSec/wvulnlabs-roadmap.git
cd wvulnlabs-roadmap
npm ci
```

`npm ci` installs exactly the versions in `package-lock.json`. Do not use `npm install`
for a clean setup; it can change the lockfile.

## 3. Create the local database

Cloudflare D1 runs locally as a SQLite file through Wrangler. No Cloudflare account is
needed for this step.

```bash
npx wrangler d1 migrations apply wvlabos --local
npm run db:seed
```

`db:seed` loads the catalogue. `npm run db:validate` then checks that the seeded rows
match the audit in `catalog/`, and prints
`CATALOG VALIDATION PASSED` on success.

## 4. Start the app

Use two terminals. The API is an HTTP server, so it cannot run inside the Vite process.

```bash
# terminal 1 — Pages Functions and the local D1 database
npm run cf:dev

# terminal 2 — the React app with a proxy to the API
npm run dev
```

Open <http://127.0.0.1:5173>.

## 5. Create your account

The first screen asks you to register. This is a self-hosted account: the password is
hashed with PBKDF2 and stored in your local database. Nothing leaves your machine.

After sign-in you land on Today, and the queue, mastery and review views start empty.
That is correct — the app never shows invented numbers.

## 6. Add a lab to your queue

1. Open **Search** in the icon rail.
2. Type a term such as `xss` or `sql`.
3. Open a lab and choose **Add to queue**.
4. Start the session from **Queue**. The timer runs until you pause or complete it.

## 7. Reset the local database

The local D1 data lives in `.wrangler/`. To start again:

```bash
rm -rf .wrangler
npx wrangler d1 migrations apply wvlabos --local
npm run db:seed
```

## Next steps

- [docs/development.md](development.md) — tests, lint, project layout and debugging.
- [docs/ARCHITECTURE.md](ARCHITECTURE.md) — how the pieces fit together.
- [docs/DEPLOYMENT.md](DEPLOYMENT.md) — publish it to Cloudflare Pages.
- [docs/cloudflare-pages.md](cloudflare-pages.md) — previews, domains and rollback.
- [docs/faq.md](faq.md) — common questions.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `no such table` in the browser console | The API is not pointing at the seeded database. Do not pass `--d1=DB` to `wrangler pages dev`; it creates a second, empty local database. |
| `/api` requests return 404 | Terminal 1 is not running, or it is on another port. Set `WVLABOS_API_TARGET` to the real port. |
| Sign-in does nothing | `Secure` cookies are dropped on plain HTTP. Use `127.0.0.1` or `localhost`; both are handled. |
| `npm run build` fails on types | Run `npm run typecheck` to see the exact project and file. |
| Seed fails with a foreign-key error | Apply migrations before seeding, and seed in the documented order. |
