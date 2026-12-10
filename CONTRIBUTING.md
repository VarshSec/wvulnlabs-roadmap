# Contributing to WvulnLabs

Thanks for your interest. This document says how to make a change that is easy to
review and easy to merge.

## Before you start

- **Security issues:** do not open a public issue. Read [SECURITY.md](SECURITY.md).
- **Bugs and features:** open an issue first for anything larger than a typo.
  Use the provided templates.
- **Questions:** see [SUPPORT.md](SUPPORT.md).

## Development setup

```bash
git clone https://github.com/VarshSec/wvulnlabs-roadmap.git
cd wvulnlabs-roadmap
npm ci
npx wrangler d1 migrations apply wvlabos --local
npm run db:seed
npm run cf:dev     # terminal 1
npm run dev        # terminal 2
```

Full detail is in [docs/development.md](docs/development.md).

## Good places to start

- **Documentation.** A wrong command, a missing step or an unclear sentence in
  `docs/` is a real fix.
- **Tests.** The engine and validation suites in `tests/unit/` have gaps you can see.
- **Small usability fixes.** Empty states, keyboard focus, error text.
- **Catalogue data.** A broken link or a wrong platform in `catalog/`, fixed through
  `npm run catalog:build` and `npm run db:validate`.

Open an issue first for anything that changes behaviour, so two people do not build
the same fix.

## What a good change looks like

1. **Focused.** One topic per pull request. Do not reformat unrelated files.
2. **Checked.** `npm run lint`, `npm run typecheck`, `npm run test` and `npm run build`
   pass locally.
3. **Honest.** Do not claim a behaviour you did not run. Say what you tested and what
   you could not test.
4. **Tested where it matters.** New engine, validation, authorisation or SQL behaviour
   needs a test. Pure documentation changes do not.
5. **Typed.** No `any` and no `@ts-ignore` unless a comment explains why it is needed.
6. **Documented.** A user-visible change updates `README.md`, `docs/` or `CHANGELOG.md`.

## Code style

- TypeScript everywhere. App code in `src/`, worker code in `functions/`, code used by
  both in `shared/`.
- ESLint with zero warnings (`npm run lint`) and Prettier (`npm run format`).
- Prefer the existing module boundaries. Do not add a dependency when the standard
  library covers the need. Any new dependency needs a sentence in the pull request that
  explains why it is worth its weight and its licence.
- Keep the security rules intact: prepared statements, ownership filters, no secrets in
  the client bundle, no `dangerouslySetInnerHTML` without a sanitiser.

## Commit messages

Use a clear subject in the imperative mood, for example:

```
fix(auth): keep Set-Cookie headers separate in the Workers runtime
docs(setup): explain the local database reset
```

## Pull requests

1. Branch from `main`.
2. Fill in the pull request template.
3. Link the issue the change closes.
4. Wait for CI. Green CI is required before review.
5. Respond to review comments with changes or with a reason, not with silence.

## Reporting bugs that are not security issues

Use the bug report template and include:

- what you expected, what happened, and the steps to repeat it;
- your Node version, OS and whether you ran the app locally or on Cloudflare;
- the exact error text or the console output.

## Code of conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md). Report unacceptable
behaviour to the maintainer through the contact route in that document.

## Licence

By contributing, you agree that your contribution is licensed under the MIT licence of
this repository, and you confirm that you have the right to submit it. Do not paste code
from projects with an incompatible licence.
