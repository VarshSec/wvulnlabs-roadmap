# FAQ

### Is this a hacking tool?

No. It is a study workbench. It records which legal practice labs you worked on, for how
long, with which hints, and what you learned. It never sends traffic to a target.

### Do I need a Cloudflare account?

No, for local development. Wrangler runs D1 as a local SQLite file and Pages Functions on
your machine. A Cloudflare account is needed only to deploy.

### Do I need an AI provider or an API key?

No. There is no AI feature at runtime. `NVD_API_KEY` and `GITHUB_TOKEN` are optional and
only raise rate limits for the external-source sync.

### Why is my dashboard empty?

Because you have not practised yet. Every number is computed from real rows. A new
account shows `0` and `—` on purpose; the app does not ship sample data.

### Where is my data stored?

In a D1 (SQLite) database. Locally that is a file under `.wrangler/`. In production it is
your Cloudflare D1 database. You can export all of your data as JSON from the Data view.

### Can other users see my notes?

No. Every private row carries a user id, and the server filters by the identity from your
session cookie. The integration suite includes cross-user tests for every private table.

### Why does sign-in fail on plain HTTP?

The session cookie is `Secure`. Browsers drop it over plain HTTP, so use `localhost` or
`127.0.0.1`, which are treated as secure contexts. A LAN IP over HTTP will not work.

### The API says "no such table". What is wrong?

The worker is reading a different local database than the one you seeded. Do not pass
`--d1=DB` to `wrangler pages dev`; it creates a second empty database. Use
`npm run cf:dev`.

### How do I change the catalogue?

Edit the source in `catalog/`, then run `npm run catalog:build`, reseed and run
`npm run db:validate`. The validation step compares the database against the audit
report and fails on a mismatch.

### Why is TypeScript not on the newest version?

`typescript-eslint@8.72.0` declares `typescript <6.1.0`. Upgrading TypeScript before the
lint toolchain supports it would break `npm run lint`.

### Does this work on mobile?

Yes. The layout adapts below 1280 px, below 1024 px and below 768 px, and five Playwright
checks cover 1440×900 and 390×844. The design is desktop-first, so the mobile layout is
additive.

### Can I use it for a team?

The schema is already multi-user, and every private query is scoped to one user id. There
is no team or shared-workspace concept yet.

### How do I delete my account data?

Export first if you want a copy, then delete the rows for your user. A self-service
"delete account" button does not exist yet; this is a known gap.

### Is the demo a different codebase?

No. The demo is this repository built and deployed to Cloudflare Pages. The live URL is in
the README.
