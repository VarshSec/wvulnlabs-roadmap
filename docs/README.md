# Documentation

Guides for using, understanding and changing WvulnLabs. Start with the three links in
the first table; the rest are reference material.

## Start here

| Document                                 | What it covers                                     |
| ---------------------------------------- | -------------------------------------------------- |
| [getting-started.md](getting-started.md) | Clone, local database, first run, first lab, reset |
| [development.md](development.md)         | Commands, project layout, tests, debugging         |
| [faq.md](faq.md)                         | Short answers to the questions people ask first    |

## Understand the system

| Document                                         | What it covers                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------ |
| [ARCHITECTURE.md](ARCHITECTURE.md)               | Stack decisions, system shape, API contract, security rules, risks |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)         | Tables, columns, indexes and ownership rules                       |
| [DATA_MIGRATION.md](DATA_MIGRATION.md)           | Legacy `localStorage` state to relational rows                     |
| [EXTERNAL_SOURCES.md](EXTERNAL_SOURCES.md)       | NVD, GitHub, OWASP and PortSwigger sync                            |
| [FEATURE_INVENTORY.md](FEATURE_INVENTORY.md)     | Every view and control, mapped to its source                       |
| [STATUS.md](STATUS.md)                           | What is implemented, what is partial, what is not started          |
| [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) | The phased plan used to build the application                      |

## Operate and secure it

| Document                                   | What it covers                                         |
| ------------------------------------------ | ------------------------------------------------------ |
| [DEPLOYMENT.md](DEPLOYMENT.md)             | Cloudflare Pages, D1 and secrets, step by step         |
| [cloudflare-pages.md](cloudflare-pages.md) | Repository integration, previews, domains, rollback    |
| [security.md](security.md)                 | Threat model, controls and third-party material policy |

## Project-level files

| File                                  | Purpose                                     |
| ------------------------------------- | ------------------------------------------- |
| [README.md](../README.md)             | Project overview, quick start, roadmap      |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | How to make a change that is easy to review |
| [SECURITY.md](../SECURITY.md)         | Private vulnerability reporting             |
| [SUPPORT.md](../SUPPORT.md)           | Where to ask which question                 |
| [CHANGELOG.md](../CHANGELOG.md)       | Released changes                            |

`ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `DATA_MIGRATION.md`, `EXTERNAL_SOURCES.md`,
`FEATURE_INVENTORY.md`, `STATUS.md` and `IMPLEMENTATION_PLAN.md` are the original
phase deliverables. They describe the design as built, including the known deviations.
