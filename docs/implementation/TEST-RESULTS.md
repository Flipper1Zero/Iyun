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

Not run yet: full `npm run build` (needs Sefaria export), `smoke`, `test:a11y`, the other ~40 suites, wrangler dev.
