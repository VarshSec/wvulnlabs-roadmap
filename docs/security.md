# Security model

This document explains how the application protects data. The reporting process for a
vulnerability is in [SECURITY.md](../SECURITY.md).

## Trust boundaries

```mermaid
flowchart TB
  U["Browser<br/>untrusted"] -->|HTTPS, same origin| F["Pages Functions<br/>trusted boundary"]
  F -->|prepared statements| D[("D1")]
  F -->|rate limits, sessions| D
```

The browser is untrusted. Every request that touches private data passes through the
worker, which resolves the user from the session cookie and filters by that id.

## Authentication

| Control | Implementation |
| --- | --- |
| Password storage | PBKDF2-HMAC-SHA-256, 210,000 iterations, 16-byte random salt, versioned hash string |
| Session token | 32 random bytes from `crypto.getRandomValues`, opaque to the client |
| Session storage | Only `SHA-256(token)` is stored, so a database dump yields no usable token |
| Cookie flags | `HttpOnly; Secure; SameSite=Lax; Path=/`. `Secure` is omitted only for `localhost` |
| CSRF | Double-submit cookie: a random value must echo in `X-CSRF-Token` on mutations, compared in constant time |
| Origin check | Mutations verify the request origin, falling back to the request URL host |
| Rate limiting | Per-IP and per-account counters in D1 for login, register and password routes |
| Session pepper | Optional `AUTH_SESSION_PEPPER` binds stored hashes to one deployment |

Why self-hosted instead of an identity provider: Pages Functions is not a documented
integration target for the mainstream auth libraries, and adding a SaaS identity provider
would make the tool depend on an external service and extra secrets. The whole
authentication surface is one module with its own tests.

## Authorisation

- Identity is derived on the server for every protected request.
- A `userId` supplied in a request body is ignored; write fields come from an explicit
  allow-list per endpoint.
- Every private table has `user_id NOT NULL REFERENCES users(id) ON DELETE CASCADE` and a
  leading index on `user_id`.
- Integration tests prove that one user cannot read or modify another user's notes,
  writeups, preferences, sessions, reviews, bookmarks or progress.

## Data handling

| Threat | Control |
| --- | --- |
| SQL injection | Prepared statements with bound parameters only; no SQL built by concatenation |
| Cross-site scripting | React escapes by default; no `dangerouslySetInnerHTML` outside audited code |
| Unsafe URLs | Bookmarks and embedded resources accept `http` and `https` only; `javascript:`, `data:`, `file:` and `blob:` are rejected |
| Request floods | JSON body cap (`MAX_BODY_BYTES`, default 256 KB), auth rate limits |
| Blind-lab leakage | The worker removes the vulnerability class from blind payloads until reveal |
| Source maps | Disabled in production builds |
| Secrets in the bundle | Only `VITE_API_BASE` is exposed, and it is public by design |

## Headers

The worker sets `Content-Security-Policy`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy` and
`Cross-Origin-Opener-Policy`. No `Access-Control-Allow-Origin` is emitted: the app is
same-origin only.

## Data you should know about

- The catalogue is public: practice targets, links and descriptions from public sources.
- Account data is whatever you enter: notes, writeups, session times and preferences.
- Nothing is sent to a third party at runtime. Source sync is a manual, authenticated
  action that only reads public advisories.

## Operational guidance

1. Set `AUTH_SESSION_PEPPER` before the first user registers on a production deployment.
2. Keep `wrangler.jsonc` free of real identifiers if the repository is public.
3. Rotate the pepper only with a plan: it invalidates existing sessions.
4. Back up D1 before a destructive import. The import endpoint writes a pre-import
   backup row for `mode: replace`.
5. Watch the Security workflow. A high or critical advisory in a production dependency is
   a release blocker.

## Third-party material

The MIT licence covers this repository's source code. The catalogue links to labs,
articles and tools owned by others and does not copy their content. Product names and
trademarks belong to their owners. If a link or a short description is a problem, open an
issue and it will be corrected or removed.

Fonts are loaded from Google Fonts at runtime. If you deploy for a private audience that
must not contact third parties, self-host the font and update `index.html`.
