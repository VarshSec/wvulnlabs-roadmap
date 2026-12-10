# Changelog

All notable changes to this project are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Rebuilt the repository README for the public launch: banner, navigation, comparison
  table, collapsible sections, Mermaid diagrams, roadmap and FAQ.
- Added `public/banner.svg` and a documentation index at `docs/README.md`.
- Expanded the repository description and topics, and enabled GitHub Discussions.

### Planned

- Blind-mode reveal control in the practice view.
- First live external-source sync run, with stored results.
- Scheduled sync Worker for NVD and GitHub advisories.
- Smaller first-load catalogue payload.
- Coverage report published from CI.

## [1.0.0] - 2026-12-10

First public release.

### Added

- React 19 single-page workbench with 17 views and a command palette.
- Catalogue of 712 practice targets, 642 labs, 19 platforms, 32 vulnerability classes,
  51 canonical ids, 18 techniques and 7 attack chains, validated against the source audit.
- Cloudflare D1 schema with five versioned migrations, a seeding script and an integrity
  validation script.
- 24 API routes under `/api/v1` for catalogue, sessions, attempts, hints, reviews, notes,
  writeups, bookmarks, preferences, progress, statistics, export, import and source sync.
- Self-hosted authentication: PBKDF2-SHA-256 password hashing, hashed opaque session
  tokens, `HttpOnly; Secure; SameSite=Lax` cookies, double-submit CSRF and rate limiting.
- Per-user ownership enforcement on every private table, proven by integration tests.
- Shared learning engine used by both the client and the worker: scoring, mastery,
  weakness detection, review scheduling, recommendations and statistics.
- Blind practice mode with server-side removal of the vulnerability class.
- Import and export of user data, including an idempotent legacy state migration.
- External source providers for NVD, GitHub, OWASP and PortSwigger behind one interface.
- Unit, integration and end-to-end test suites.
- Repository engineering files: licence, security policy, contribution guide, code of
  conduct, support notes, CI, CodeQL, dependency review and Dependabot.

### Security

- No secrets in the client bundle; production builds have no source maps.
- Strict URL scheme allow-list for bookmarks and embedded resources.
- Request body size limit and an origin check on mutations.

### Known limitations

See [README.md § Known limitations](README.md#known-limitations).

[Unreleased]: https://github.com/VarshSec/wvulnlabs-roadmap/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/VarshSec/wvulnlabs-roadmap/releases/tag/v1.0.0
