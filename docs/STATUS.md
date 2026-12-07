# Iyun status, backlog and blockers

Single place to resume from. Updated with each stage. Status words are used strictly:

- **Implemented** = code merged. **Auto-tested** = an `npm run test:*` check covers it. **Browser-tested** = driven in real Chromium (Playwright) and looked at in screenshots. **Human verified** = a person used it on a real device. **Production deployed** = live on orbitdodge.com.
- Nothing here is "Human verified" or "Production deployed" unless it says so.

## Deployment state (read this first)

| Item | State |
| --- | --- |
| Live site service worker | `v7` (checked 2026-12-07) |
| `main` service worker | `v14` |
| What that means | The live site is about seven releases behind `main`. It does not have the Daf Yomi page (404), the phone single-column reader, phrase notes, shiur rooms, the dictionary card, or compare. |
| Why it is not deployed | **Blocked.** This environment has no Cloudflare credentials (`wrangler whoami`: not authenticated), and the proxy refuses `gh api` calls under `actions/` (secrets, dispatch), so the Deploy workflow cannot be started from here. |
| What unblocks it | Someone with the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` runs Actions, Deploy, Run workflow. The workflow applies D1 migrations (including `0003_shiur_assignments.sql`, new tables only) and rebuilds the library. The dictionary is built by `scripts/fetch-jastrow.mjs` + `scripts/build-lexicon.mjs` and is not in `deploy.yml` yet (see backlog). |
| Rollback | R2 objects are overwritten in place. Before a deploy, note the current `sw.js` version and the Worker version (`wrangler deployments list`). The Worker can be rolled back with `wrangler rollback`. The D1 migration only adds tables. |

## Findings from the two persona runs (simulated, real browser)

Both personas were run against the live site, which is the stale `v7` build. Several complaints were therefore about the old build:

| Complaint | Real status on `main` |
| --- | --- |
| Phone daf shows three tiny columns | Fixed on `main` already (one column at a time, 358 px wide at 390 px). Not live. |
| Daf Yomi page 404 | Page exists on `main`. Not live. |
| Dictionary does not appear on phone | Works on `main` (verified). Live site has no dictionary. One real gap: a tap on an inflected word showed nothing at all. Fixed (see below). |
| Apps menu panels do nothing | All eight panels open and render on `main` (browser-tested, phone size). |
| "RASHI:" label over a Gemara phrase | Real bug. Fixed. |
| Golem text garbled | Copy was operator jargon ("server API key"). Rewritten. |

## Stage 0 changes

- Dictionary: a tapped word with no entry now says so instead of staying silent; inflected words fall back to the stem (prefix or plural ending dropped) and are labeled a guess; the close button no longer sits on the headword. Auto-tested (`test:lexicon`, 25 checks).
- Phone header: the wordmark was centered over the search icon at 390 px. It now sits in the flow, and is hidden under 360 px. Browser-tested at 320, 360, 390, 430 and 600 px (no sibling overlap, no horizontal scroll).
- Translation strip label now follows the range being shown (GEMARA or MISHNAH), not the selected Rashi segment.
- Golem panel copy and search placeholder.

## Backlog (not started unless marked)

1. Add the dictionary build to `deploy.yml` so a deploy includes it.
2. Stage 1: audit the phone reader further (toolbar density, reading-position keeping, landscape, tablet).
3. Stage 2: persistent review-status indicator.
4. Stage 3: search result categories, Daf Yomi in the nav, labels on icon-only controls, empty/error/offline states.
5. Stage 4: classroom privacy defaults, policies drafts (need professional review).
6. Stage 5: features chosen from the comparison in `docs/COMPARISON.md`.
