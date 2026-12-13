# Test results (actual runs only)

Environment: Linux container, Node v22.23.5, no `texts/` build, 2026-12-13. "Fixture" = synthetic data; nothing here is production or human verified.

| Date | Command | Result | Notes |
|---|---|---|---|
| 2026-12-13 | `npm run test:isolation` | 14/14 pass | fixture: cloud.js in a vm with fake browser. Same test on pre-fix `cloud.js`: 7 fail |
| 2026-12-13 | `npm run test:ai-budget` | 12/12 pass | real SQLite (`node:sqlite`) as D1 stand-in, 40 concurrent requests admit exactly the limit. Not real D1 |
| 2026-12-13 | `npm run test:publish-policy` | 14/14 pass | pure function |
| 2026-12-13 | `npm run test:api` | 158/158 pass | regression after Worker/server edits (Node server only; Worker not run under wrangler) |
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

Not run yet: full `npm run build` (needs Sefaria export), `smoke`, `test:a11y`, the other ~40 suites, wrangler dev.
