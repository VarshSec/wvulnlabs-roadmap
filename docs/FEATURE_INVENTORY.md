# Feature Inventory — Web Vulnerability Lab OS

**Phase A deliverable.** Produced by static audit of the two supplied files plus a
runtime harness that boots the original application in a DOM stub.

| Artifact | Path | Size | Status |
|---|---|---|---|
| File A — UI reference | `docs/originals/ui-concept-workbench.html` | 19,595 B | read-only backup |
| File B — existing app | `docs/originals/web-vuln-lab-os-SOLO(9).html` | 1,235,863 B | read-only backup |

> **Neither original file was modified.** Byte-identical copies live in `docs/originals/`.
> The originals in `C:\Users\varsh\Downloads\` remain untouched.

Audit tooling (all read-only against the originals):

- `tools/extract-catalog.mjs` — parses the embedded catalog out of File B with `acorn`,
  evaluates it in an isolated Node `vm` sandbox (no DOM, no network) and re-applies the
  application's own boot-time `normalizeDB()`.
- `tools/audit-app.mjs` — boots **the whole application** inside a minimal DOM stub,
  then calls the application's own validators. Output: `catalog/app-audit.json`.

**Both harnesses report 0 load errors and 0 validation errors.** The source application is
internally consistent; nothing below is a hypothetical.

---

## 1. Application anatomy

File B is a single self-contained HTML file: 8,299 lines / ~1.24 MB.

| Region | Lines | Contents |
|---|---|---|
| `<style>` blocks | 7–1409 | 4 design-token / component stylesheets |
| `<body>` shell | 1411–1452 | sidebar, topbar, content host, 4 overlays (lab, workbench, command palette, CLI), toast |
| `<script>` | 1453–8297 | ~6,845 lines of application logic |

The body shell contains a **left sidebar** navigation (not the File A rail), a topbar
with a CLI button and a "START PRACTICE" button, and four overlay hosts:
`#labOverlay`, `#wbOverlay`, `#cliPalette`, `#cliOverlay`.

---

## 2. Navigation inventory

`NAV` (source line 5612) defines 7 sections / 17 views:

| Section | View id | Label | Icon | Badge |
|---|---|---|---|---|
| TODAY | `today` | Today | ◉ | — |
| PRACTICE | `queue` | Lab Queue | ▣ | `queue` |
| PRACTICE | `search` | Search Labs | ⌕ | — |
| PRACTICE | `chains` | Attack Chains | ⚓ | — |
| KNOWLEDGE | `vulnerabilities` | Vulnerabilities | ◆ | — |
| KNOWLEDGE | `reviews` | Reviews | ↺ | `reviews` |
| KNOWLEDGE | `kb` | Knowledge Base | ✎ | — |
| HUNTING | `methodology` | Methodology | ⌗ | — |
| HUNTING | `hunter` | Hunter Skills | ◈ | — |
| PROGRESS | `mastery` | Mastery | ✔ | — |
| PROGRESS | `weaknesses` | Weaknesses | ⚠ | `weak` |
| PROGRESS | `history` | History | ⌗ | — |
| ASSESSMENT | `blindpractice` | Blind Practice | ◎ | — |
| ASSESSMENT | `assessment` | Blind Assessment | ⚑ | — |
| ASSESSMENT | `bughunter` | Bug Hunter Mode | ⚙ | — |
| SOURCES | `platforms` | Lab Platforms | ⊕ | — |
| TOOLS | `workbench` | Web Workbench | ⌗ | — |

`VIEW_TITLE` (line 5684) supplies the topbar title per view.

### 2.1 File A rail → File B view mapping

File A's icon rail (12 buttons) must map onto File B's 17 views without losing any of
them. Proposed mapping (to be validated in Phase B):

| File A rail | Icon | Target |
|---|---|---|
| TODAY | ● | `today` |
| QUEUE | ▣ | `queue` |
| SEARCH | ⌕ | `search` |
| CHAIN | ⚓ | `chains` |
| BRIEF | ▤ | `vulnerabilities` (briefing view) |
| REVIEW | ↺ | `reviews` |
| NOTES | ✎ | `kb` |
| MASTERY | ✔ | `mastery` |
| WEAK | ⚠ (badge) | `weaknesses` |
| ASSESS | ⚑ | `assessment` |
| BUGHUNT | ⚙ | `bughunter` |
| SRC | ⊕ | `platforms` |

File B views with **no File A rail slot** — `methodology`, `hunter`, `blindpractice` —
must still be reachable. Decision: they are exposed as secondary entries inside the
`CHAIN`/`ASSESS`/`SRC` panels and in the command palette, so **no view is dropped**.

---

## 3. Catalog inventory (measured, not assumed)

Produced by booting File B and reading its live in-memory catalog.

### 3.1 Headline counts

| Metric | Value | Source |
|---|---|---|
| Total lab records | **712** | `LAB_DB.length` after `normalizeDB()` |
| Individual lab records (`resourceType='LAB'`) | **642** | `validateDatabase().labs` |
| Vulnerabilities (lab-backed) | **32** | `validateDatabase().vulnerabilities` |
| Canonical vulnerabilities incl. taxonomy-only | **51** | `validateDatabase().canonicalTotal` |
| Canonical families / categories | **15** | `CATEGORIES.length` |
| Platform directory entries | **112** | `PLATFORMS.length` |
| Platforms actually referenced by labs | **19** | `dbCounts().platforms` |
| Platform metadata map (`PLAT`) | **25** | `Object.keys(PLAT).length` |
| Attack chains | **7** | `ATTACK_CHAINS.length` |
| Hunting methodology stages | **12** | `HUNT_STAGES.length` |
| Hunting engagements | **9** | `HUNTS.length` |
| Blind-hunting targets | **7** | `BUG_HUNTER_TARGETS.length` |
| Assessments | **3** | `ASSESSMENTS.length` |
| Attack variants | **23** | `VARIANTS.length` |
| Techniques | **18** | `TECHNIQUES.length` |
| Workbench resources | **18** | `validateWorkbench().resources` |
| Curated non-lab resource overrides | **28** | `CURATED_RESOURCE` keys |
| Vulnerability briefings | **30** | `VULN_BRIEF` keys |

### 3.2 Record type distribution (`resourceType`)

| resourceType | Count | Meaning |
|---|---|---|
| `LAB` | 642 | A single, individually-attemptable challenge |
| `POOL` | 36 | A topic/landing page — the user picks one lab from it |
| `PROJECT` | 15 | A whole application (DVWA module, Juice Shop challenge set) |
| `HUNT` | 9 | An open-ended hunting engagement (no label) |
| `WARGAME` | 4 | OverTheWire Natas level range / Google XSS Game levels |
| `MISSION` | 2 | A single scoped walkthrough (TryHackMe room, Juice Shop chain) |
| `BOX` | 2 | A full VulnHub virtual machine |
| `ASSESSMENT` | 2 | PortSwigger Mystery Lab / full blind engagement |

The app deliberately never counts `POOL`/`PROJECT`/`BOX` as "labs" — see
`dbCounts()` and the honesty note at source line 8207.

### 3.3 Practice-mode distribution (`type`)

| type | Count | Notes |
|---|---|---|
| `intermediate` | 394 | Main practical tier |
| `guided` | 254 | Guided tier |
| `blind` | 40 | Native blind labs (label hidden) |
| `second` | 20 | Same bug, different platform |
| `ctf` | 4 | CTF challenges |

`blindEligible()` further widens the blind pool to **579** labs whose verification
metadata proves the URL, title and individual-challenge status.

### 3.4 Lab record schema (post-`normalizeDB()`)

Stable, canonical fields:

`id`, `title`, `url`, `v` / `vulnerabilityId`, `plat` / `platformId`, `category` /
`familyId`, `subtype`, `technology` / `tech`, `difficulty` / `diff`, `type`,
`acc` (access requirement), `est` / `estimatedMinutes`, `environment`, `local`,
`resourceType`, `individualChallenge`, `objective` / `obj`, `attackSurface` / `as`,
`blind` (blind brief), `tier`, `tags`, `variantId`, `techniqueIds`, `linked`,
`verified`, `verifiedSource`, `verificationDate`, `verification{...}`, `platformUrl`,
`topicUrl`, `cmd` (local run command).

Two distinct lab-authoring styles coexist in the source:

- **Hand-authored curriculum** (source lines 1921–2250) — 123 records with short keys
  (`http-1`, `sqli-2`) and the fields `obj`, `as`, `blind`, `day`.
- **Machine-generated corpus** (source line 2257, a 580-record JSON payload) — long keys
  (`juiceshop-001`) with `verification{...}` provenance blocks.

Both are preserved. The `day` field only exists on the hand-authored tier and is used
for the original 30-day curriculum ordering.

### 3.5 Vulnerability record schema

`WEB_VULNS` entries: `day`, `key`, `name`, `tag`, `kg` (knowledge-graph prerequisites),
`summary`, `points[]` (bullet curriculum), `quiz[]` (3 questions × 4 options + answer
index). Two extra vulnerabilities — `ldap` and `xpath` — are appended at **runtime** by
`WEB_VULNS.push(...)` at source line 6941, which is why a naive source scan sees 30 and
the running app sees **32**.

`CANON_EXTRA` adds 19 taxonomy-only canonical ids (no lab backing) → 51 total.

---

## 4. Persistent state inventory

`STATE_VERSION = 7`. Storage keys: **`wvlabos_state_v1`** (current), **`cmc_labos_v1`**
(legacy, read once then migrated).

`defaultState()` (source line 2839) defines 13 top-level fields:

| Field | Shape | Purpose |
|---|---|---|
| `version` | `number` | Schema version (currently 7) |
| `createdAt` | `number` (epoch ms) | Account creation timestamp |
| `labs` | `{ [labId]: LabRecord }` | Per-lab progress |
| `vulnerabilities` | `{ [vulnKey]: VulnRecord }` | Per-vulnerability progress |
| `mastery` | `{ [vulnKey]: MasterySnapshot }` | Cached mastery snapshots |
| `attempts` | `Attempt[]` | Append-only attempt log (capped 500) |
| `reviews` | `Review[]` | Spaced-repetition schedule |
| `weaknesses` | `Weakness[]` | Cached weakness snapshots |
| `writeups` | `Writeup[]` | Personal knowledge base |
| `history` | `HistoryEvent[]` | Meaningful event log (capped 600) |
| `preferences` | `Preferences` | Goals, timers, hidden gems, daily goal |
| `currentSession` | `Session \| null` | The one live practice session |
| `heat` | `{ [isoDate]: minutes }` | Practice heatmap |
| `blind` | `{ attempts[], recent[], lastTargetId }` | Blind practice mode state |
| `workbench` | `{ bookmarks[], tabs[], lastUrl, lastResourceId, activeTabId }` | Web workbench |
| `cli` | `{ history[], open }` | CLI control layer |

### 4.1 `LabRecord` (`blankLabRec()`, source line 2863)

`status` (`available` | `in_progress` | `solved` | `failed`), `attempts`, `hints`,
`hintLog[]`, `time` (seconds), `score`, `bestScore`, `startedAt`, `solvedAt`,
`blindRevealed`, `reviewDone`, `notes{hypothesis, observations, requests, payloads,
endpoints, evidence}`, `log[]` (`{t: "HH:MM", m: "message"}`).

### 4.2 `VulnRecord`

`conceptRead`, `checks[]` (`{at, score, passed}`), `mastered`, `masteredAt`,
`writeupIds[]`.

### 4.3 `Attempt`

Carries `vk`, `time`, `hints`, `notes`, `reflect{ found, rootcause, surface, method,
payload, impact, why }`, `practiceMode` (`guided` | `intermediate` | `blind`), plus
lab/mode identifiers and timestamps.

### 4.4 `Review`

`id` (`rv_<vk>_<due>`), `vk`, `due` (ISO date), `type`
(`knowledge_check` | `blind_lab` | `mini_challenge` | `attack_decision` |
`vuln_identification`), `labId`, `status` (`scheduled` | `completed` | `skipped`),
`createdAt`, `completedAt`.

### 4.5 `Preferences`

`goals[]` (vuln keys), `hiddenGems`, `dailyGoalMinutes`, `autoStartTimer`,
`showHints`, `lastPlatform`, `seeded`.

### 4.6 `Writeup`

Personal knowledge-base entry: title, vulnerability, body fields
(`WU_FIELDS`, source line 4506), tags, timestamps, markdown rendering.

### 4.7 Legacy `cmc_labos_v1` shape (from `fromLegacy()`, source line 2907)

| Legacy path | Maps to |
|---|---|
| `hiddenGems` | `preferences.hiddenGems` |
| `lastPlatform` | `preferences.lastPlatform` |
| `heat` | `heat` |
| `labs[id].status/attempts/hints/time/score/startedAt/solvedAt/blindRevealed/log` | same-named `LabRecord` fields |
| `labs[id].note` (string) | `labs[id].notes.observations` |
| `vuln[vk].learnRead` | `vulnerabilities[vk].conceptRead` |
| `vuln[vk].knowScore` | `vulnerabilities[vk].checks[0].score` |
| `vuln[vk].knowPassed` | `vulnerabilities[vk].checks[0].passed` |
| `vuln[vk].mastered` / `masteredAt` | `vulnerabilities[vk].mastered` / `masteredAt` |
| `reviews[]` (`vk`, `due`, `labId`) | `reviews[]` with generated `rv_<vk>_<due>` id |

`migrateState()` (source line 2873) additionally repairs, in place:
`labs[id].note → labs[id].notes.observations`; missing `notes`/`hintLog`/`log` arrays;
non-array `attempts`/`reviews`/`history`; non-object `labs`/`vulnerabilities`/`mastery`/
`weaknesses`/`writeups`; non-array `blind.*`, `workbench.*`, `cli.history`;
`attempts[].practiceMode` back-filled from `blind`/`practiceType`.

---

## 5. Engine inventory (the learning brain)

All engines are pure functions over `STATE` + the static catalog. They are the highest
-value reusable asset in File B and are migrated **unchanged in logic**, with the state
access replaced by repository calls.

| Engine | Source | Responsibility | Reuse plan |
|---|---|---|---|
| `scoringEngine` | 3023 | 7-part weighted score (time .14, hints .16, independence .24, discovery .18, technique .14, evidence .08, explanation .06) + verdict bands | **Reuse verbatim** |
| `notesEvidenceScore` | 3057 | 10-point evidence rubric from note lengths | **Reuse verbatim** |
| `masteryEngine` | 3076 | 6 weighted bars (concept 15, guided 15, practical 30, blind 25, explanation 10, retention 5) + gating requirements | **Reuse verbatim** |
| `weaknessEngine` | 3188 | 9 weakness categories with evidence-backed `why` + `actions` | **Reuse verbatim** |
| `reviewEngine` | 3270 | +3/+7/+14/+30 day schedule, 5 review types | **Reuse verbatim** |
| `progressionEngine` | 3324 | LEARN→GUIDED→PRACTICAL→BLIND→2ND→EXPLAIN→RETENTION→DONE stage machine | **Reuse verbatim** |
| `recommendationEngine` | 3347 | `rankFor`, `fitDifficulty`, `getNextPractice` (6-step priority cascade) | **Reuse verbatim** |
| `blindEngine` | 6778 | Blind candidate scoring, per-family identification accuracy, stats | **Reuse verbatim** |
| `hunterEngine` | 6417 | Skills profile derived from attempts/reflections/hunts/chains | **Reuse verbatim** |
| `huntRecommendation` | 6538 | Methodology-stage recommendation | **Reuse verbatim** |

### 5.1 `getNextPractice()` priority cascade (source line 3416)

0. Resume an `in_progress` session (wins only if started < 3 days ago).
1. **Due reviews first** — scheduled obligations outrank everything.
2. **Weakness-driven** — high-severity weakness whose next lab is blind.
3. **Explicit focus goals** (`preferences.goals`).
3.5 **Hunting methodology gap** (`huntRecommendation()`).
4. **Weakest vulnerability** by `pick.score + (100 − mastery) × 0.55`.
5. **Attack chains / assessments** when every lab is solved.

Every branch returns a human-readable `reason` — this is what the File A hero panel's
"WHY" line must display. The reason strings are computed, not templated.

### 5.2 Mastery gating rules (source line 3122)

A vulnerability is `mastered` only when **all** hold:
`concept ≥ 100`, `guided ≥ 100`, `practical ≥ 100`,
`blind ≥ 100` (only if the vulnerability has blind labs),
`explanation ≥ 60`, `retention ≥ 30`, `!hintHeavy`, **and** `score ≥ 80`.

`hintHeavy` = mean hints per solved lab ≥ 2.

---

## 6. Interaction inventory — 100 action handlers

`onAction()` (source line 5736) dispatches 100+ `data-act` handlers. Grouped:

**Navigation** — `nav`, `go`, `more-results`, `reset-search`, `clear-search`, `noop`
**Filters** — `sfilter`, `svuln`, `splat`, `sdiff`, `senv`, `toggle-cat`, `mastery-filter`, `hist-filter`, `plat-filter`, `plat-web`
**Session** — `start-lab`, `session-close`, `timer`, `restart`, `note-tab`, `hint-use`, `hint-toggle`, `meth-toggle`, `solution`, `reveal-class`, `solve`, `fail`, `reset`, `next`
**Review** — `review-save`, `review-redo`, `review-writeup`, `start-review`, `skip-review`
**Knowledge** — `knowledge`, `read-concept`, `kc-opt`, `kc-submit`, `kc-retry`, `kc-done`, `kc-close`
**Writeups** — `writeup`, `copy`, `new-writeup`, `save-wu`, `copy-wu`, `delete-wu`, `toggle-wu`
**Blind practice** — `blind-start`, `blind-hint`, `blind-exploited`, `blind-submit`, `blind-giveup`, `blind-next`, `blind-exit`, `blind-writeup`
**Chains** — `start-chain`, `chain-review`, `chain-solve`, `chain-fail`, `chain-redo`, `chain-writeup`
**Assessments / bug hunt** — `assess-start`, `assess-close`, `assess-step`, `assess-report`, `bh-start`, `find-add`, `find-del`, `confirm-all`, `mark-fp`, `mode-solve`, `mode-giveup`, `mode-reset`, `mode-writeup`
**Workbench** — `wb-open`, `wb-go`, `wb-reload`, `wb-bookmark`, `wb-pin`, `wb-unpin`, `wb-tab`, `wb-tabclose`, `wb-fullscreen`, `wb-tryembed`, `wb-openext`, `wb-close`, `workbench-open`
**CLI / palette** — `cli-open`, `cli-close`, `cli-clear`, `pal-close`
**Data** — `export-data`, `import-data`, `reset-all`, `validate-db`, `toggle-goal`, `search-vuln`

---

## 7. CLI & command palette inventory

### 7.1 WVULN CLI — `CLI_COMMANDS` (source line 7509) + `CLI_TOP` (7689)

Per-vulnerability namespace: `next`, `start`, `stop`, `submit`, `skip`, `hint`,
`mastery`, `weakness`, `queue`, `review`, `search`, `inspect`, `history`.
Hunting namespace: `start`, `recon`, `surface`, `discovery`, `auth`, `api`,
`logic`, `chain`, `report`.
Top-level: `status`, `help`, `clear`, `validate`.
Aliases (source line 7771) collapse e.g. `next` → `vuln next`.

Notable safety properties, asserted by the app's own `validateCLI()`:
`noEval` — no `eval`/`Function` construction; `blindSafe` — no command leaks a blind
lab's vulnerability class.

### 7.2 Command palette — `PALETTE_COMMANDS` / `PALETTE_ACTIONS` (source line 8061)

`Ctrl+K` opens it. Keyboard model: `↑`/`↓` navigate, `TAB` autocomplete, `ENTER`
execute, `ESC` close. It searches labs, vulnerabilities and actions in one list.

### 7.3 Evidence store

`EVIDENCE_TYPES` (source line 7895): `endpoint, parameter, request, response, payload,
source, sink, authorization, impact, screenshot, note`. CLI `submit` collects structured
evidence per session.

---

## 8. Workbench inventory

`WORKBENCH_RESOURCES` (source line 7137) — 18 curated resources across 5 categories
(`LEARNING`, `REFERENCE`, `TOOLS`, `API`, `RESEARCH`):

PortSwigger Academy, PortSwigger Research, OWASP, OWASP WSTG, HackTricks,
PayloadsAllTheThings, MDN, MDN HTTP reference, CWE, RFC Editor, CyberChef, Regex101,
JWT.io, Swagger Petstore, GraphQL Learn, Postman, CTFtime (+1).

Each carries: `id`, `title`, `url`, `category`, `iframeAllowed`
(`true` | `false` | `'unknown'`), `neutral` (safe to show in Blind Mode),
optional `vulns[]` (contextual relevance).

Measured: **0 frameable, 9 external-only (XFO/CSP blocks frames), 9 unknown.**

`wbSafeUrl()` (source line 7159) is the URL allowlist:
- rejects any scheme other than `http:` / `https:` → blocks `javascript:`, `data:`,
  `file:`, `blob:`, `vbscript:`
- scheme-less input that looks like a host is upgraded to `https://`
- anything else returns `null`

`validateWorkbenchEmbedding()` classifies each resource as `allowed` / `auto` /
`blocked`; the app never frames a resource it has not classified.

---

## 9. Data-management features

| Feature | Source | Behaviour |
|---|---|---|
| Export | `exportData()` 6235 | Serialises the whole `STATE` to `solo-web-vuln-os-<date>.json` |
| Import | `handleImportFile()` 6245 | Validates JSON, requires `labs` or `vulnerabilities` key, **confirms before replacing**, runs `migrateState()` on the payload |
| Reset | `resetProgress()` 6257 | Two-step `confirm()`, removes `wvlabos_state_v1` only |
| Autosave | `saveState()` 2954 | 60 ms debounce, `beforeunload` → `commitTimer()` + `saveStateNow()` |
| Storage-full guard | 2959 | Shows *"Storage full - export or clear writeups."* |
| DB validation | `validateDatabase()` 6859 | 0 errors / 0 warnings today |
| Canonical validation | `validateCanonicalRelations()` 7368 | 0 errors / 0 warnings today |
| Blind leakage scan | `validateBlindLeakage()` 7404 | 579 scanned, 0 leaks |
| Practice-mode validation | `validatePracticeModes()` 7352 | 0 errors |
| Workbench embed validation | `validateWorkbenchEmbedding()` 7411 | 0 errors |
| Hardcoded-count validation | `validateNoHardcodedCounts()` 7405 | 0 errors |
| CLI validation | `validateCLI()` 8150 | commands ok, parser ok, no eval, blind-safe |

---

## 10. File A (UI reference) inventory

A single-file static mock, 329 lines, no JS. Its values are **illustrative placeholders**
and must be replaced with computed data.

| Region | Selector | Geometry | Content |
|---|---|---|---|
| Command bar | `.cmd` | 52 px | Logo + dot, palette input (620 px max), 5 KPI tiles |
| Icon rail | `.rail` | 66 px | 12 buttons, 46×46, glyph + 7.5 px caption, badge |
| Filter sidebar | `.facets` | 246 px | 4 facet groups with counts + coverage bars |
| Main | `.main` | fluid | Hero card + 7 queue rows |
| Right context | `.ctx` | 330 px | Mastery panel, Active session panel, Weakness cards |
| Status strip | `.strip` | 26 px | 6 readouts |

### 10.1 Design tokens (File A — the target)

```
--bg0:#080b0a  --bg1:#0e1211  --bg2:#141918  --bg3:#1b2321  --bg4:#232c29
--line:#28322e --line2:#1d2422
--tx0:#e8f0ea  --tx1:#9fb0a7  --tx2:#65756c
--sig:#4ee08a  --sigd:#205c3b  --sigw:rgba(78,224,138,.12)
--amb:#e0a84e  --ambd:#6b552c  --red:#e0594e  --blu:#5ea8e0
--f:'JetBrains Mono',ui-monospace,Menlo,Consolas,monospace
```

Body background: two radial gradients (green at 78 %/-12 %, blue at 4 %/106 %).
Body font-size 13 px, `overflow:hidden`, 100 vh grid `52px 1fr 26px`.

### 10.2 Placeholder values in File A that MUST become computed

| Placeholder | File A value | Must become |
|---|---|---|
| "search 520 targets" | 520 | real searchable-record count |
| SOLVED / BLIND / NO-HINT / AVG / MASTERED tiles | 8 / 2 / 8 / 88 % / 0-30 | real user statistics |
| Facet counts (520, 31, 160, 118, 92, 60 …) | fixed | counts from the catalog + progress |
| "Coverage by platform" bars | 100 %/62 %/44 %/31 %/26 % | real per-platform coverage |
| Hero: Reflected XSS / 33 % blind success / 4 of 6 hints | illustrative | output of `recommendationEngine.getNextPractice()` + `weaknessEngine` |
| Mastery panel 34 % / 6 bars | illustrative | `masteryEngine.compute(vk)` for the recommended lab's vulnerability |
| 12-day streak / 3 platforms this week | illustrative | computed from `heat` |
| Queue rows 01–07 | illustrative | real queue |
| Status strip 520 / 460 / 397 / 18 / "state saved locally — v3" | illustrative | real counts + real persistence state |

File A's own `#e8f0ea`/`#9fb0a7`/`#65756c` text ramp differs slightly from File B's
`#eaf2ec`/`#aebab2`/`#6f7d75`. **File A's tokens win** — the brief names File A as the
visual reference and target interface.

### 10.3 File A components with no File B equivalent

| File A component | Implementation requirement |
|---|---|
| Command bar palette (`CTRL K`) | File B's palette exists → port, but restyle to the 32 px `.pal` bar |
| Coverage-by-platform bars | New: per-platform progress bars in the facet rail |
| Right-column "Active session" timer panel | File B has a full-screen session overlay → **add a compact live timer panel** to the right column |
| Bottom status strip | New: real persistence + sync status readouts |

---

## 11. Reuse / adapt / rewrite decision

| Area | Decision | Reason |
|---|---|---|
| Catalog data (712 labs, 32 vulns, 112 platforms, chains, hunts, briefs, variants, techniques, workbench) | **Reuse unchanged** | Already validated with 0 errors; canonical ids preserved |
| Scoring / mastery / weakness / review / progression / recommendation / blind / hunter engines | **Reuse unchanged (logic)** | Pure, deterministic, testable; only `STATE` access changes |
| State schema v7 | **Reuse shape** | Mapped into relational tables; JSON retained for genuinely flexible note bodies |
| 17 views | **Reuse, re-laid-out** | File A shell, File B content |
| 100+ action handlers | **Reuse behaviour** | Re-expressed as React event handlers + API calls |
| CLI + palette | **Reuse behaviour** | Ported to the File A command bar |
| Workbench iframe logic | **Reuse, harden** | Keep the allowlist; add server-side URL validation on bookmark writes |
| `normalizeDB()` | **Reuse** | Runs at catalog-seed time in D1, not per request |
| Storage layer (`localStorage`) | **Rewrite** | Replaced by D1 via the API; localStorage retained only as an offline write-queue |
| `migrateState()` | **Rewrite** | Becomes a server-side importer with the same semantics |
| Export/Import | **Rewrite (server-backed)** | Export must include catalog-independent user data; import must be idempotent + validated |
| Blind-mode sanitisation | **Reuse** | Server must never send blind metadata to the client pre-reveal |

---

## 12. Known inconsistencies found in the source (preserved, not deleted)

Per the brief, these are recorded rather than silently removed.

| # | Finding | Evidence | Handling |
|---|---|---|---|
| 1 | `VULN_BRIEF` has **30** entries but there are **32** lab-backed vulnerabilities | `ldap` and `xpath` are pushed at runtime (source 6941) *after* the briefs were authored | Migrate both; briefs for `ldap`/`xpath` fall back to `VULN_METHOD` |
| 2 | `CANON_EXTRA` adds 19 taxonomy-only vulnerability ids with no lab backing | `validateDatabase().canonicalTotal = 51` vs `vulnerabilities = 32` | Migrate as canonical taxonomy rows with `has_labs = 0`; never counted as progress |
| 3 | `TOPIC_URL` has **31** keys for 32 vulnerabilities | `xpath` has no topic URL | Migrate with a nullable `topic_url`; no invented URL |
| 4 | `PLAT` (25 platform metadata entries) is smaller than `PLATFORMS` (112 directory entries) | Two different registries | Migrate both: `platforms` (112) and `platform_meta` (25 colour/tier entries) |
| 5 | 112 directory platforms vs **19** platforms referenced by labs | `dbCounts().platforms = 19` | Directory keeps all 112; UI counts reflect referenced platforms only |
| 6 | 17 labs share a URL with another lab | extractor report `duplicate_lab_url` (17 rows) | Not deduped — several are legitimately the same platform landing page for different modules. `individualChallenge` already distinguishes them |
| 7 | `validateWorkbench()` reports 18 resources but `WORKBENCH_RESOURCES` has 17 | The validator also counts a curated entry | Migrate all with a stable `id`; the count is derived, not hardcoded |
| 8 | 9 workbench resources have `iframeAllowed:'unknown'` | Measured, not a bug | Persist the flag; UI keeps them external-only until verified |
| 9 | 580 catalog records carry `verification{...}` provenance; 162 do not | `dbCounts().verified = 579` | Migrate `verification` faithfully; `verified` is never asserted for unproven records |
| 10 | `PLATFORMS` contains 112 entries but only 19 platforms appear in labs | Deliberate "discovery pool" design | Keep the pool — it powers the Lab Platforms view |
| 11 | `day` exists on 123 hand-authored labs only | Two authoring styles | `curriculum_day` nullable |
| 12 | `attempts[].practiceMode` is back-filled during migration from `blind`/`practiceType` | `migrateState()` source 2887 | Same back-fill rule in the D1 importer |

The extractor report (`catalog/catalog-report.json`) holds the machine-readable form of
items 1–12.
