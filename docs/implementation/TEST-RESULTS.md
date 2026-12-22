# Test results (actual runs only)

Environment: Linux container, Node v22.23.5, no `texts/` build, 2026-12-13. "Fixture" = synthetic data; nothing here is production or human verified.

| Date | Command | Result | Notes |
|---|---|---|---|
| 2026-12-13 | `npm run test:isolation` | 14/14 pass | fixture: cloud.js in a vm with fake browser. Same test on pre-fix `cloud.js`: 7 fail |
| 2026-12-13 | `npm run test:ai-budget` | 12/12 pass | SQLite stand-in for the limiter logic; superseded for the Worker by `test:worker-ai` (real Worker, local D1) below |
| 2026-12-13 | `npm run test:publish-policy` | 14/14 pass | pure function |
| 2026-12-13 | `npm run test:api` | 158/158 pass | regression after Worker/server edits (Node server; the Worker itself is covered by `test:worker-ai`) |
| 2026-12-13 | `npm run test:account` | 37/37 pass | Playwright, regression after `cloud.js` edit |
| 2026-12-13 | `npm run build:site` | ok | "5349 draft dapim withheld", 3 annotation metadata files |

| 2026-12-13 | CI run for commit 464801a (PR #153, GitHub Actions) | all green | jobs `library`, `unit`, `browser-1`..`browser-5`, `build` completed success. First attempt (46172b3) failed `check:precache` because `cloud.js` changed without a service-worker version bump; fixed in 464801a (sw `v169-isolation`) |
| 2026-12-13 | `npm run test:isolation` (after batch 2) | 26/26 pass | Golem, merge on restore, deletion, stale tab, interrupted sign-out added |
| 2026-12-13 | `npm run test:ai-budget` (after batch 2) | 25/25 pass | zero = off, defaults 10/200, money cap, settle, refund |
| 2026-12-13 | `npm run test:worker-ai` | 16/16 pass | REAL Worker under `wrangler dev --local` 4.158.0 with local D1 migrations 0001-0011 and a stub provider counting calls (not production, not real OpenAI) |
| 2026-12-13 | `npm run test:rights` | 28/28 pass | pure functions |
| 2026-12-13 | `npm run test:publish-policy` (after checksum/ledger) | 27/27 pass | |
| 2026-12-13 | `npm run test:review` | pass | regression after signoff/revoke edits |
| 2026-12-13 | `test:ref-resolver` / `test:search-normalize` / `test:chazarah` (engine + page, Playwright 375px) / packs integrity block / `test:isolation` | 20/20, 32/32, 46/46 + 12 page checks, 12/12, 27/27 | pure + browser; `overflow-test` and `a11y` fail only on steps needing the full text library (partial local `texts/`), not run clean yet |
| 2026-12-13 | CI run for commit 20a1332 (PR #153) | all green | library, unit, browser-1..5, build; after the rights-gate `transition` default and moving the Chazarah page test to a browser job. Earlier runs on f84b2d2/fbbebc2/dbde304/4c0e427 failed for those two reasons (fixed) |

Full library built locally 2026-12-13 (36 dafs, 2073 books): `test:packs` 51/51, `test:search` 79/79, `smoke` 110/110, `test:ux` 152/152, `test:layout` 84/84, `test:home` 30/30, `test:jump`, `test:cite`. The 37-tractate pack check failed earlier only because `build:dapim` had not been run (names.dafs empty, 1 tractate); confirmed by rebuilding. CI runs the full set on every push.


## 2026-12-13 batch 3 (local)
test:build-integrity 15, publish-policy 41, rights 39, isolation 38, punctuation 15/15 (earlier 14/15 failure was the corrupted source tree, see SECURITY-REVIEW.md), account 37, progress 94, layout 84, review ok, precache ok.


| 2026-12-14 | CI run 540 (4c70861, PR 154) | all 9 jobs passed | Changes, library, unit, all five browser shards, build. Superseded by deployment guard correction, which needs its own CI. |
| 2026-12-14 | Deployment guard structural checks | 8/8 pass | Job-level main restriction and cleanup only after attempted upload; no production action or workflow dispatch. |


| 2026-12-14 | FND-02 focused shared budget helper fixtures | 18/18 pass | Ran the proposed repository helper directly with synthetic values; previous code accepted negative, null, string and fractional counts and an infinite configured cap. SQLite and full Worker tests pending. No provider calls. |


| 2026-12-14 | Unit test layout first batch | 145/145 passed before and after | Exact six test bodies and corresponding first-party modules evaluated in JS isolate with module-resolution, console and exit adapters. No full Node checkout or integration run. |

| 2026-12-14 | Unit test layout second batch | 403/403 passed before and after | Exact first-party test bodies and modules with module-resolution and process/console adapters; includes calendar, glossary, words, zmanim and verb drill. 16 browser moves checked by reversible source comparison, not browser execution. |

| 2026-12-14 | Remaining test relocation | 70/70 reversible source comparisons | All 101 suites in tests/, 98 npm test/smoke command paths verified in Git tree. Not executed in Node or Chromium locally; CI pending. Prior 548 harness assertions retained. |


| 2026-12-14 | FND-01 shared key validator and state handler fixtures | 107/107 passed | Evaluated the actual Node and Worker state handler source with synthetic database adapters. Previous handlers accepted reserved owner keys. No real database, production request or full integration suite used. |

| 2026-12-14 | Build script relocation | 17 reversible comparisons | Root resolution and internal module/command references updated. Full library, Node and browser CI pending. |

| 2026-12-14 | Stylesheet source layout | 24 byte-identical renames | Git blob hashes match every recorded public stylesheet fingerprint; regression suite added for source and dist path resolution. Full Node/Chromium CI pending. |

| 2026-12-14 | Page source layout | 36 byte-identical renames | Public page URL and mapped fingerprints preserved; existing metadata and duplicate-ID checks use new paths. Full CI pending. |

| 2026-12-14 | Browser source directory migration | 106 byte-identical JS renames; 151 source-reference scans | Module paths, dynamic lookups, and URL mapping changed; full Node/Worker/browser CI not run locally. |

| 2026-12-14 | Development tool directories | 34 additional moves, 160 source/config files scanned | Verified source paths and npm references; full syntax, build and Chromium CI pending. |


| 2026-12-14 | Review index generator fixtures | 9/9 pass | Executed old and proposed generator with synthetic records and an explicit signed-gate test double. Old counted three recorded sign-offs; new counted one accepted fixture and kept two in the queue. Four real-signature assertions added to test:publish-policy; not run locally. |

## 2026-12-21 test assertions (no built texts/ library)

| Command | Result | Notes |
|---|---|---|
| `node tests/browser/classroom-test.mjs` | 19/19 pass | Chromium; changed co-teacher member-list assertion reached and passed |
| `node tests/browser/account-test.mjs` | 37/37 pass | Chromium; 3 changed assertions reached and passed |
| `node tests/integration/notes-migration-test.mjs` | 46/46 pass | sqlite and wrangler local D1; changed old-state worker assertion passed |
| `node tests/integration/worker-ai-test.mjs` | 18/18 pass | wrangler local D1 with stub provider; migration check now requires status 0 and 0011_ai_spend |
| `node tests/browser/build-integrity-test.mjs` | skipped | exits with SKIP because `texts/` is not built; strict-build filter check changed to strictBooks < srcFiles |
| `node tests/browser/tools-test.mjs` | 65/69 pass | Chromium; all 5 changed assertions reached and passed; 4 pre-existing failures need built text data |
| `node tests/browser/punctuation-test.mjs` | changed checks pass, then blocked | Chromium; both changed assertions passed; later Shabbat step timed out on missing `#colMain .w` (no library) |
| `node tests/browser/shiur-test.mjs` | not run | exits because `texts/names.json` is missing |
| `node tests/browser/home-test.mjs` | blocked | Chromium; changed daf assertion not reached because waiting for `.daf-gem p` timed out without library |
| `node tests/browser/packs-test.mjs` | blocked | exits at built pack list because `texts/packs.json` is missing |
| `node tests/browser/packs-ui-test.mjs` | blocked | throws ENOENT for `texts/packs.json` |
| `node tests/browser/verbs-test.mjs` | blocked | data-mode fixture step needs built library text; changed missing-data assertion not reached |
