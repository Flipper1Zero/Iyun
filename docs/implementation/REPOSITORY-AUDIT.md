# Repository maintenance

Baseline: main at 9ca16b1 (548 tracked files, 47.2 MB uncompressed tracked content). Changes in this branch are proposed, not deployed.

## First batch

- Rights manifest no longer silently skips malformed books or dafs. Split book parts inherit the parent's edition decision; orphan parts and dafs fail validation. Commentary English is filtered independently of Gemara English.
- Local development server restricts static requests to browser assets. Public self-hosting uses a rights-filtered dist via `npm run start:public` (or NODE_ENV=production).
- The GitHub Deploy workflow runs the production rights gate before uploading. The local deploy command is now disabled under the supplied rules.
- Synthetic regression checks added to CI.

## Second batch

- Documentation and branding-image-only changes use the lightweight CI path; the aggregate check remains mandatory and unknown changes run full CI.
- Added contributor templates, monthly grouped dependency updates, CODEOWNERS, empty editorial registries, and Node/editor/Git defaults. Branch protection must be enabled separately by the owner.
- Clarified public self-hosting and signed review instructions; removed obsolete branch/session wording without removing attribution or review disclosures.
- No-derivatives license credits are not classified as reusable; rebuilt search indexes after commentary filtering. Manifest validation streams ordinary books and rejects split-part content outside the parent mapping.

## CI follow-up

Run 532 failed at annotation validation: the newly tracked reviewer registry was read as a tractate. Validate its list separately; keep rejecting malformed tractate records. The ledger uses the same schema as the review scripts' empty default. Also correct the lightweight CI path's NUL-delimited filename parsing, which previously caused even documentation-only changes to use full CI. Both changes require CI validation on the new head.

## Documentation and build cleanup

- Added a documentation index and a single status entry point. Archived the four early reports in `docs/archive/` without losing their historical findings.
- Removed two byte-identical QA screenshot copies (477,036 bytes of checkout content); the capture descriptions point to their surviving images.
- Shared the library build command across local builds, CI and deployment. The manual workflow assembles the production distribution once. The manual deploy workflow also checks annotation validity before assembling the site.
- No application or editorial content removed. CI must validate the shared build path.

## Rights manifest efficiency

- Classify ordinary book files during their first read, retaining the small edition decision rather than parsing every ordinary file again. Split-book validation and digest reconstruction remain intact.
- Local Node 22 fixture suite passed, including read counts, all three rights policies, malformed records and invalidation of a digest-bound override after source changes. No full library timing measurement yet.

## Browser tooling and reliability

- Pin Playwright 1.65.1 and its matching core in the npm lockfile. Browser jobs install the matching Chromium from the local dependency; no floating npm installs in five shards. Lock metadata checked against the upstream package definitions and published distribution checksums; npm installation still needs CI.
- Prevent legacy flashcard migration from recreating cards with deletion tombstones. Keep importing new legacy cards and allow explicit re-addition. Regression tests advance the clock and cover both legacy stores.
- Recover the offline pack removal control after a rejected removal. Browser regression exercises failure and successful retry.
- Precache records now list per-file Git-format content fingerprints calculated from working-tree bytes so changes identify the actual file. Version bumps are still required; no change to rights or offline storage policy.

## Release integrity and early tests

- Added deterministic SHA-256 release manifests for exact production distribution contents, with checks for required files, invalid paths, symlinks, private editorial files and production rights policy. The manual workflow generates a manifest before deployment and verifies it before the first upload request.
- Release manifest fixture suite passed 14 checks locally with Node 22; the committed blobs match the tested files. This is a local release integrity gate, not an atomic R2 activation protocol.
- Rights and Chazarah tests now run before library generation rather than after it, so errors stop CI before the costly library build. New release fixtures also run there. No existing tests removed.

## Reader loading

- The book reader and Gemara loader no longer load the 196,175-byte vendored FSRS scheduler. They create and list cards but do not grade them. The dedicated review page still uses FSRS. The shell still precaches the library so offline review remains available.
- Added a regression to check both readers and the review page, and a reproducible static asset inventory command (`npm run inspect:assets`). The removed raw bytes are script-resource savings, not measured transfer or page-load time; on a fresh PWA install the service worker may still download the scheduler.
- Bumped the shell version and regenerated its file fingerprints.

## Rules check

- Keep deployment restricted to main through the manual GitHub workflow; local deployment is disabled. No deploy has been run.
- Restore the required backlog and deployment table, and record human decisions in NEEDS-REVIEW. Archive earlier evidence rather than losing it.
- Existing maintenance branch predates the supplied rules; finish its corrections without rewriting history. New work uses separate draft PRs on their own branches. The current PR stays draft pending CI and review.
- No new feature flags, paid service, reviewer approval, Hebrew wording or Torah source changes. Full formatting, browser and integration checks are pending; do not claim compliance beyond the checked scope.

## Remaining

- Stage releases atomically and ensure the Worker cannot serve obsolete R2 objects.
- Test public self-hosting against the full library and verify all derived text data and source provenance, including legacy Berakhot and commentary editions.
- Measure first-load performance, and review remaining historical screenshots.
- Verify flashcard migration and pack UI regressions in CI, storage edge cases, account isolation and test assertions. Preserve data and editorial history.
- Review Git history for accidental secrets using a local scanner. No history rewrite or production object deletion is authorized.

No tests have been executed independently on the complete repository in this environment; CI must validate the proposed changes.


## Deployment guard follow-up (2026-12-14)

CI run 540 on 4c70861 passed all nine jobs (changes, library, unit, five browser shards and aggregate build). During final review, the main-only step guard still allowed the unconditional cleanup step to run after rejecting another ref. Move the guard to the job and run cleanup only when the upload step actually ran, including failure or cancellation. Eight structural checks passed; CI on this correction is pending. No workflow dispatched and no secret accessed or changed.


## Source layout (2026-12-14)

The organization draft moves 101 existing suites, 17 build scripts and 24 stylesheets. Existing public URL keys and 175 precache fingerprints match the Git tree, including the 24 unchanged stylesheet blobs. `scripts/lib/client-paths.cjs` maps only enumerated styles from the source root, not arbitrary public paths; distribution files remain flat. A regression suite and CI gate were added. Full integration CI is still required. Other frontend files and editorial/deployment helpers remain in their prior locations.

The draft now also separates all 36 HTML pages and 106 browser JS modules into `src/pages/` and `src/js/`. The root holds only the server, service worker and project configuration/metadata. The build and development server use an explicit source map, while public URLs remain unchanged. No direct npm dependency is unused (axe-core, Playwright and Wrangler all have consumers). No nonempty duplicate Git blobs were found in the post-maintenance tree. This is not a proof of semantic dead-code absence.

Development scripts are now grouped under `scripts/build`, `scripts/editorial`, `scripts/lib`, `scripts/maintenance` and `scripts/release`, with configuration/fixtures kept at their existing stable paths. The 20 root files are governance, configuration, service worker and server, not flat browser application modules. All moves are pending full CI; historical documentation can refer to paths that existed at the time.
