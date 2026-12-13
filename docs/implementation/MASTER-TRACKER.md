# Master tracker: the 54 specifications of the Master Plan v2.1 (Appendix G) plus Appendix I

Source of truth for requirements, acceptance criteria and tests: the Master Plan (Appendix G for each ID, H for order and gates, I for text enhancement). This file records only status and evidence. Existing project-wide status words live in [../STATUS.md](../STATUS.md); do not duplicate that system.

**Statuses:** Not started · Investigating · In progress · Implemented, untested · Partially verified · Verified · Awaiting editorial approval · Blocked · Deferred (with reason).
**"Existing"** means code is in the repo and was NOT yet re-checked against the spec's acceptance criteria. It is not a claim that the spec is met.
**Evidence** names a test command and its result in [TEST-RESULTS.md](TEST-RESULTS.md). Last updated: 2026-12-13.

## Foundations (P0/P1)

| ID | Requirement | Pri | Deps | Existing in repo | Status | Evidence / files | Blocker or limit |
|---|---|---|---|---|---|---|---|
| FND-01 | Private state isolation across accounts | P0 | none | `cloud.js` already clears synced keys on account change and sign-out; `iyun.words.v1` and `iyun.verbs.score.v1` were left behind | **Partially verified** | Fixed: those two keys are now set aside per account id and restored for the same account; stash keys never sync. `scripts/account-isolation-test.mjs` 14/14 (7 fail on old code). Files: `cloud.js` | Not yet done: full key inventory table with retention/deletion semantics, multi-tab, interrupted sync, storage-failure cases, device-only Golem log decision (currently deleted on account change, not stashed) |
| FND-02 | AI gateway: atomic limits, global budget, timeout, fail-closed | P0 | none | Worker limiter was check-then-insert (racy); no site budget; no upstream timeout | **Partially verified** | New `worker/limits.js` (one-statement atomic reserve, per-user hourly + site daily budget, slot refund, fail closed on DB error). Node server gets the same numbers + 20 s timeout. `scripts/ai-budget-test.mjs` 12/12 on a real SQLite table. Files: `worker/limits.js`, `worker/index.js`, `server.js` | Real D1 concurrency untested (SQLite stand-in). Limits (20/h per user, 300/day site) are placeholders: **owner must approve numbers** (`AI_USER_PER_HOUR`, `AI_SITE_PER_DAY`). Still to do: versioned gateway, source-scope validation, structured errors, provider adapter (needed for AI-02) |
| FND-03 | Annotation review allowlist, edition rights manifest | P0 | none | Public build dropped only `status==='draft'` (denylist); review ledger/signoff/revoke exist; per-book license report exists (`scripts/license-report.mjs`) | **Partially verified** | Positive allowlist in `scripts/publish-policy.mjs` (reviewed + named reviewer; punctuation strictly `reviewed===true`), used by `build-site.mjs`. `scripts/publish-policy-test.mjs` 14/14; site build withholds 5,349 draft dapim | Not done: checksum/version in published records, per-edition rights manifest that blocks unknown-rights Hebrew from dist, mixed-source Hebrew reporting |
| FND-04 | Stable reference resolver | P1 | none | `daf-jump.js`, `book-cite.js`, `scripts/name-resolution.json`, `cite-test`, `test:jump` (268 checks per docs) | Investigating | Need to map existing resolvers to spec (work IDs, exact/section/ambiguous/unavailable result contract, ranges, saved-ref label retention) | |
| FND-05 | Homepage / reading state | P1 | FND-01 | Blue redesign, Continue Learning, sefer stack, `home-test` | Existing, unverified vs spec | | Keyboard tour, reduced-motion, first-run guide to check |

## Reader

| ID | Requirement | Pri | Deps | Existing | Status | Notes |
|---|---|---|---|---|---|---|
| RDR-01 | Responsive reader | P1 | | Vilna daf, phone single pane, panes/layout/overflow/print tests | Existing, unverified vs spec | Exact-line resume, edition memory to check |
| RDR-02 | Markup / punctuation / flowcharts | P1 | FND-03 | `markup.html`, `argument-cues.js`, reviewed-only gating, suggested-punctuation switch (#152) | Existing, unverified vs spec | See Appendix I block below |
| RDR-03 | Nikud / edition toggle (Dicta) | P1 | FND-03, rights | none | Not started | Needs CC BY-SA attribution plan and alignment (95.03% token match from plan, not re-run) |
| RDR-04 | Source search (NFKC, punctuation, index version) | P1 | FND-04 | `daf-search.js`, `search-list.js`, MiniSearch shards, `search-test` | Investigating | First check NFKC/presentation-form/maqaf handling with a test |
| RDR-05 | Notes / collections / ink foundation | P1 | FND-01 | `notes.js`, `phrase-notes.js`, `sheet.js`, `write.js` | Existing, unverified vs spec | Unified access layer + versioned schema not present |

## Learning

| ID | Pri | Deps | Existing | Status |
|---|---|---|---|---|
| LRN-01 Unified Chazarah (ts-fsrs adapter) | P1 | FND-01 | Gemara quiz boxes 1/2/4/8/16, book-reader card flip, `iyun.daf.quiz.v1`, glossary quiz | Not started (design in plan F5) |
| LRN-02 Word Lab | P1 | FND-01, LRN-01 | `words.js` (My Words, device-local), lexicon shards, `lexicon-roots.js` | Existing, limited |
| LRN-03 Dikduk / Aramaic / Rashi-script trainer | P2 | | `verb-drill.js`, OSHB morph, `letters.html` | Existing, limited (Tanach only) |
| LRN-04 Progressive learning / Test Yourself | P2 | RDR-01 | none | Not started |
| LRN-05 Build the Sugya / What Changed | P2 | reviewed markup | none | Blocked on reviewed argument maps (0 of 5,349 reviewed) |
| LRN-06 Kashyos & Terutzim / Chiddush Builder | P2 | RDR-05 | none | Not started |
| LRN-07 Test prep / practice bechina | P2 | LRN-01 | none | Not started |
| LRN-08 Learn How to Learn | P2 | educators | none | Awaiting editorial approval (needs educator-authored lesson) |
| LRN-09 Learning plans / seder / siyum | P2 | LRN-01 | `progress.js`, `learning-cycles.js` | Not started |
| LRN-10 Daily Learning Hub | P2 | | `learning-cycles.js`, `jewish-calendar.js`, calendar snapshot, `cycles-test`, `calendar-test` | Existing, unverified vs spec (Rambam 1/3 grouping, Chitas to check) |
| LRN-11 Journal / knowledge map | P3 | RDR-05 | none | Not started |

## Research

| ID | Pri | Deps | Existing | Status |
|---|---|---|---|---|
| RES-01 Related Sources / Mareh Mekomos | P1 | FND-04, rights | commentary index (`build-commentary-index`), reader-more-commentaries | Not started (typed links importer pending license check of Sefaria links release) |
| RES-02 Mishnah Map (Bekiut) | P2 | FND-04, license | none | Not started; derived-data license unverified |
| RES-03 Concordance / Phrase Explorer / abbreviations | P2 | RDR-04 | `glossary.js` | Existing, limited |
| RES-04 Tanna/Amora Explorer | P3 | rights | none | Not started |
| RES-05 Sugya / Machlokes / Follow the Halacha | P3 | RES-01 | none | Not started |
| RES-06 Manuscript comparison | P3 | rights | `compare.html` (two text panes) | Not started (images/IIIF) |
| RES-07 Torah Atlas / measurements | P3 | | none | Not started |
| RES-08 Visual Sugya Lab | P3 | educators | none | Not started |

## Teaching, collaboration

| ID | Pri | Deps | Existing | Status |
|---|---|---|---|---|
| TCH-01 Shiur Builder | P2 | | sheets, `shiur.js`/rooms | Existing, limited |
| TCH-02 Worksheet / test builder | P2 | LRN-07 | print CSS | Not started |
| TCH-03 Presentation / Teaching Board | P2 | | live pointer (`shiur-pointer.js`) | Existing, limited |
| TCH-04 Passage Questions | P2 | classrooms | shiur-room questions, closed classrooms behind flag | Existing, limited |
| TCH-05 Curriculum / dashboards | P3 | | classrooms, grades (flag off) | Existing, limited; lawyer review gate |
| COL-01 Human chavruta / chaburahs / live | P2 | | `chavruta.js`, `daf-live.js`, groups | Existing, unverified vs spec |
| COL-02 Collaborative notes / Studio | P3/P4 | RDR-05 | `sheet.js` block editor | Not started |
| COL-03 Chavruta matching | P4 | safety review | none | Blocked (not approved for release) |

## Media, offline, mobile

| ID | Pri | Existing | Status |
|---|---|---|---|
| MED-01 Audio Sync / Shiur Finder | P2 | `audio-sync.js`, `daf.media` | Existing, limited (cue keying by file fingerprint unverified) |
| MED-02 Tikkun / pronunciation | P3 | none | Not started |
| MED-03 Recording / transcript | P3/P4 | none | Not started |
| MED-04 Scan a Sefer | P3 | none | Not started |
| MED-05 Personal sefarim / PDF | P3 | none | Not started |
| MED-06 Offline packages | P1/P3 | `offline-packs.js`, `sw.js`, `packs-test`, `precache-check` | Existing, integrity (real checksums, repair) unverified |

## AI

| ID | Pri | Deps | Status |
|---|---|---|---|
| AI-01 Sources Only / Reference Checker | P2 | FND-04 | Not started (deterministic, no model) |
| AI-02 Golem Understand/Research | P2 | FND-02, FND-04, RES-01, retrieval benchmark | Not started; `/api/ai` exists (single OpenAI call, now budgeted) |
| AI-03 Socratic chavruta / tutors | P3 | AI-02 | Not started |
| AI-04 Draft cards/tests/shiurim | P3 | AI-02, LRN-07, TCH-01 | Not started |
| AI-05 Translation coach / oral | P3 | AI-02, MED-03 | Not started |
| AI-06 Notes organizer / audio overview | P3 | AI-02 | Not started |
| AI-07 Semantic search / local inference | P3/P4 | RDR-04 | Not started |

## Operations

| ID | Pri | Existing | Status |
|---|---|---|---|
| OPS-01 Release validation / support | P0/P1 | CI (`ci.yml`, ~40 test scripts), deploy workflow, rollback notes in STATUS.md | In progress: baseline recorded in TEST-RESULTS.md; new regressions added in CI |
| OPS-02 Localization / accessibility | P2/P3 | `i18n.js`, axe `test:a11y`, `test:wcag`, `test:themes`, `test:motion` | Existing, unverified vs spec |
| OPS-03 Institutional adoption | P3/P4 | classrooms | Blocked (owner + legal approval) |
| OPS-04 Contributors / partner content | P2/P3 | CONTRIBUTING.md, review scripts | Not started (templates, partner registry) |

## Appendix I sub-tasks (extend RDR-02/03/04; display layers only, never rewrite source text)

| Sub-task | Status |
|---|---|
| Punctuation as independent display layer with original-word IDs, toggle-off restores edition | Partially existing: suggested-punctuation switch + `punctuation/` + `punctuation-align.mjs`, public build ships only `reviewed===true` (now strict). Berakhot data withheld until reviewed. Not re-evaluated |
| Pilot evaluation of Waxman / Talmud Punctuator A, A-Q, D-Q, Dicta, Rabbinic Chunker | Not started (needs model/data license check, local batch run, 30-daf sample) |
| Yerushalmi / Rashi / Tosafot / Mishnah evaluated separately from Bavli | Not started |
| Sentence/paragraph boundaries, abbreviation expansion, speaker ID, Shakla V'Tarya highlight, linked refs | Not started |
| Editorial review queue (alignment errors, sign-off, no auto-approval) | Not started; reuse review ledger |
