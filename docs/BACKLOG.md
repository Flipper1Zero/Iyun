# Backlog

Earlier dated findings and checks are retained in [the historical backlog](archive/BACKLOG.md). Current feature requirements and dependencies are in the [master tracker](implementation/MASTER-TRACKER.md).

- **Repository cleanup (2026-12-14)**: removed two identical screenshot copies and organized earlier reports, keeping the evidence. 59 changed-document relative links checked before the latest documentation changes. No service worker change for documentation. Not done: full repository and history audit.
- **Build and rights checks (2026-12-14)**: ordinary book records are read once for the rights decision; the library build command is shared; production release checksums are recorded before upload. The release fixture suite was reported as 14 checks passed locally; complete CI remains pending. Not done: atomic R2 activation and a full production build on the final commit.
- **Review cards (2026-12-14)**: deleted legacy cards stay deleted and new cards can still be imported; the book and daf readers no longer initialize the full review scheduler. Both old-store paths reproduced in a focused test; browser regression added. Service worker v215-rules. Not done: complete browser and real-device checks.
- **Offline copies (2026-12-14)**: the removal button can be retried after a storage failure. Browser regression added, not yet verified on the final commit. Service worker v215-rules. Not done: real-device checks.
- **Browser tooling (2026-12-14)**: pin the existing CI browser dependency, without a separate floating install in each shard. Not done: final npm and browser checks, and measured CI savings.

All entries above describe draft-branch work, not merged or live changes. Human decisions belong in [NEEDS-REVIEW.md](NEEDS-REVIEW.md).

- **Release upload and batch 3 deploy (2026-12-16, live)**: the upload client now waits out short 404s while a new upload key spreads, retries dropped connections, 429 and 5xx a limited number of times, and fails at once on a wrong key or a 400. It uploads four files at a time with a 60 minute limit, because the first deploy attempts stopped at a 30 minute limit with 7,800 of 8,675 files sent. The deploy removes the temporary key even when the upload fails, then checks that the key is gone from the Worker secrets and that the route refuses it five times in a row. Deploy run 49874699490 on `f3eaa8c` uploaded 8,675 files in 20 minutes (one HTTP 500 retried), activated release `66123d38…`, and its host check passed 15,004 paths with 0 failed. Checked live afterwards: `sw.js` is `v270-v3-storage-safe`, the same as main; `/api/status` shows classrooms on and sheet questions, co-teachers and grades off; `/__upload` and `/__release` answer 404; the Mishneh Torah folder lists 15 groups and 88 volumes and does not overflow at 390 px; the home page, the Berakhot 2a reader and the Notes page open. The library check in the deploy passed (533 entries, 2,079 built books). Console on those pages: the Cloudflare analytics script is blocked by the page policy, and `annotations/berakhot.json` answers 404 (the reader handles that, the draft markup is not published). Not done: shelves opening the right book and the sheet writer's typed reference were not checked on the live site; no real-phone or screen-reader check; about 7,800 files staged by the stopped run are still in R2, not served and not removed; `upload-site.mjs` below its release path is the old `/__upload` path, which production now refuses, and only `test:upload-stale` uses it.


- **Deployment guard (2026-12-14)**: only the main ref starts the deploy job; an upload that never ran cannot cause secret cleanup. Cleanup still runs after an attempted upload fails or is cancelled. Eight structural checks passed. No service worker change. Not done: CI on the new revision, no production deploy.


- **AI usage accounting (2026-12-14)**: an invalid token count returned by the provider no longer reduces the monthly reservation, and an out-of-range cap turns the helper off. 18 focused helper checks passed, 5 checks added to `test:ai-budget`. No service worker change (server code only). Not done: full SQLite and Worker CI on this branch; AI remains off, no provider calls made.


- **Test layout, first batch (2026-12-14)**: moved six standalone suites into `tests/unit/`, with their existing npm commands and CI syntax checks intact. All 145 assertions produced identical passing output before and after the move in a JS harness with module-path adapters. No public files or service worker changed. Not done: full Node and CI run on this revision, remaining suites, browser assets and build-script layout.

- **Test layout, second batch (2026-12-14)**: moved nine more unit suites and sixteen browser suites in the same draft PR. All 403 additional unit assertions gave identical passing output before and after in a JS harness; all 16 browser file changes reverse exactly to the old source (paths and run-command comments only). All npm command names preserved and CI syntax check includes both test directories. No public or service worker change. Not done: full Node/Chromium CI, remaining tests and browser source layout.

- **Complete test directory layout (2026-12-14)**: moved the remaining 70 suites into tests/unit, tests/browser and tests/integration; all 101 suites now have their own test tree. All 98 npm test/smoke command names and file references preserved. Reversible source comparison for the 70 additional moves passed (path and command-comment changes only). Full CI pending. No public assets or service worker change. Not done: build helpers and frontend layout, full Node/Chromium verification.


- **Device-only state stays off the sync API (2026-12-14)**: both servers refuse browser-private keys, cloud ownership keys and saved-aside data; old rows stay available to the account owner through export but are no longer pulled into live storage. 107 focused fixture checks passed. Five checks added to test:api. No service worker change (server code only). Not done: full CI, quota transition fix and real-device checks.

- **Build script layout (2026-12-14)**: moved 17 text-generation, metadata and data-fetch helpers into `scripts/build/`. Npm entry points unchanged; updated relative imports, CI, deployment references and current guides. No public files or service worker changed. Source comparisons and committed paths checked; full CI pending.

- **Frontend stylesheet layout (2026-12-14)**: moved all 24 root CSS files into `src/styles/`, with identical bytes and flat public URLs. Source server, site build, offline-pack manifests, precache guard and browser fixtures share a source-path mapping. Added a source-path regression suite; bumped SW to v216-style-layout with the same public fingerprints. Full CI pending. Not done: remaining HTML/JS layout and runtime verification.

- **Frontend page layout (2026-12-14)**: moved 36 HTML pages into `src/pages/` with identical bytes; metadata generation, public build, offline pack, duplicate ID test and precache checks use the same URL mapping. SW v217-page-layout. Full CI pending. JavaScript layout not changed.

- **Frontend JavaScript layout (2026-12-14)**: moved 106 browser modules into `src/js/`; server and service worker remain at the root. Scanned 151 development/test scripts, migrated direct module and filesystem paths and fixed the two dynamic reader/reference lookups. Updated Worker/server imports and CI syntax/cache paths. Existing public URL keys and all 175 precache fingerprints preserved, SW v218-js-layout. Full CI pending. Not done: remaining script categories and whole-repository semantic dead-code review.

- **Complete development tool layout (2026-12-14)**: the remaining 34 executable scripts were moved to build, editorial, lib, maintenance and release folders. Npm commands, direct module references, CI, deployment, CODEOWNERS and primary guides updated. The five configuration JSON files and two shared fixtures remain under scripts. Full CI pending; no application feature or text changed.


- **Review count follows signed approvals (2026-12-14)**: a recorded sign-off that the publication gate rejects still counts as a draft in the review queue. Nine generator fixture checks passed with a test double and four checks added to `test:publish-policy`. No service worker change (build script only). Not done: full CI and verification of release metadata after filtering. No new approvals.

- **Maintenance baseline (2026-12-14)**: maintenance PRs merged; main `8da6b54` passed all nine CI jobs. No production release. Historical refs, raw-object secret scan, semantic dead-code audit and performance measurements remain open.
- **Account sync (2026-12-14)**: guard in-flight state responses against account changes; six new regression checks. SW v219-sync-owner. Full CI pending; storage quota transitions still need a separate fix.

- **Account storage (2026-12-14)**: reject explicit session changes when private data or declined guest data cannot be safely set aside. Keep the original account until retry where possible. SW v220-account-storage. Synthetic checks passed; real browser regression added. Session expiry, external sign-in and offline recovery still need a stronger state boundary.
