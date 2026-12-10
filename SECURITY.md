# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.0.x (current `main`) | Yes |
| Earlier commits, forks and self-modified deployments | No |

Only the latest commit on `main` and the latest tagged release receive security fixes.

## Reporting a vulnerability

**Do not open a public issue, discussion or pull request for a security problem.**

Use GitHub's private reporting form:

<https://github.com/VarshSec/wvulnlabs-roadmap/security/advisories/new>

Please include:

- the affected version or commit id;
- the affected route, file or dependency;
- clear reproduction steps or a proof of concept;
- the impact you believe it has;
- any suggested fix.

If you cannot use GitHub, open a minimal public issue that says only "I want to report a
security issue, please give me a private channel" and no technical detail.

## What to expect

| Stage | Target |
| --- | --- |
| Acknowledgement of the report | within 7 days |
| Initial assessment and severity triage | within 14 days |
| Fix or mitigation plan for a confirmed issue | within 30 days, or a clear statement why it takes longer |
| Public advisory after a fix is released | coordinated with the reporter |

This is a single-maintainer project, so these are targets, not contractual promises. You
will always get a real answer about the status of your report.

## Scope

In scope:

- authentication, session handling and CSRF in `functions/lib/auth.ts`;
- authorisation and ownership checks in `functions/lib/repositories/`;
- SQL handling in `functions/`;
- input validation in `shared/validation/`;
- the client data layer in `src/lib/`;
- deployment configuration in `wrangler.jsonc` and `public/_routes.json`.

Out of scope:

- findings that need a modified local build or a stolen session cookie;
- missing security headers on a host you configured yourself;
- rate-limit or resource-exhaustion reports from your own load test;
- third-party sites that the catalogue links to. Report those to their owners;
- the practice targets themselves. Never test a system you are not authorised to test.

## Safe harbour

Good-faith research on your own deployment of this project is welcome. Do not test the
public demo with real user data, do not attempt to access another user's account, and do
not run denial-of-service tests against it. If you are unsure whether a test is
acceptable, ask first through the private channel above.

## What this project does to stay secure

- Every SQL statement is a prepared statement with bound parameters.
- Every private read and write is filtered by the server-derived user id.
- Passwords use PBKDF2-HMAC-SHA-256 with 210,000 iterations and a 16-byte random salt.
- Session tokens are random 32-byte values; only their SHA-256 hash is stored.
- Cookies are `HttpOnly; Secure; SameSite=Lax`; `Secure` is dropped only on `localhost`.
- Mutations require a double-submit CSRF token and a matching origin.
- Authentication endpoints are rate limited per IP and per account.
- No secret is exposed to the client bundle; only `VITE_API_BASE` is public.
- Production builds contain no source maps.
- Bookmarks and embedded resources are limited to `http` and `https`.

## Dependency security

Dependabot watches npm and GitHub Actions. The `security` workflow runs CodeQL and an
`npm audit` check on pushes and pull requests. A known vulnerability with a available
fix is treated as a release blocker.

## Third-party material

The MIT licence in `LICENSE` covers the source code of this project only. The catalogue
links to labs, articles and tools owned by other parties; it does not redistribute their
content. Names and trademarks belong to their owners.
