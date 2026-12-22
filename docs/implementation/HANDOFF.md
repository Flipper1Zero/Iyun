# Handoff

Historical implementation notes. For current scope, consult [MASTER-TRACKER.md](MASTER-TRACKER.md) and [REPOSITORY-AUDIT.md](REPOSITORY-AUDIT.md).

## Done this session (batch 1: P0 safeguards)
- FND-01 partial: private local words/verb scores isolated per account (`cloud.js`, `tests/unit/account-isolation-test.mjs`).
- FND-02 partial: `worker/limits.js` atomic limiter + site daily budget + timeouts; Node parity (`server.js`); `tests/integration/ai-budget-test.mjs`.
- FND-03 partial: allowlist `scripts/editorial/publish-policy.mjs` + test; used by `build-site.mjs`.
- Tracker docs created here. CI runs the three new tests.

## Next actionable (in order) - updated 2026-12-13
Done since batch 1: FND-04 resolver wired (search/home/book), MED-06 integrity + repair UI + browser tests, LRN-01 Chazarah (old stores migrated), LRN-02 Word Lab, RES-01 related sources (fixtures only), rights gate incl. dafs, build-integrity fix, signed-reviewer punctuation gate, nikud pilot measured. Local D1 (wrangler) Worker test runs in CI (`test:worker-ai`).
1. RDR-03 display layer: alternate-edition toggle + word-span overlay using hand-made fixtures (nothing from Dicta stored).
2. App. I: punctuation model evaluation harness (30-daf sample, quotation boundaries, sentence segmentation, stable word anchors, independent toggles), reviewer queue UI.
3. FND-01 device-prefs split; FND-02 versioned gateway; guest private-key adoption prompt.
4. LRN-03.. TCH, COL, MED, AI, OPS in dependency order.
5. After CI: use `tests/browser/build-integrity-test.mjs` whenever build-site changes.

## Needs owner
See BLOCKERS.md: approve AI limits, deploy Worker (apply additive migration 0011 first), reviewers, licenses.

## Known limits of the work so far
The Worker (limiter + budget) is tested against the real Worker code on local D1 via wrangler (`test:worker-ai`, in CI); only a live Cloudflare deploy is untested. Nothing deployed. No human review of any Torah material.

## Possible issues noticed during the comment audit (model output, not yet reproduced)
These are unverified audit observations. Reproduce each before changing the implementation.
- chazarah.js migrate(): a deleted legacy card may come back on every load, because the tombstone is compared with the migration time (one script run found it, not yet confirmed in a browser).
- gemara.js: `D.translations` is read without a fallback in several places, a daf with the list stripped by the rights gate may throw there (the loader normalizes it, so check that every path goes through the loader).
- scripts/build/build-search-index.mjs writeIndex(): comment and code disagree about when the old index folder is removed.
- offline-packs.js: removing an offline copy has no error handler, the button can stay disabled after a failed removal.
- cloud.js restorePrivate(): spill files ending in `.guest` are kept but never restored.
- worker/index.js: a teacher can still delete a grade while GRADES_ENABLED is off (only PUT is gated), this only removes data so it may be intended.
- server.js listMembers: the member count is taken before the closed-classroom filter.
- several test checks cannot fail (`|| true`, always-true comparisons) in api-test, home-test, worker-ai-test, build-integrity-test.
- study-tools.js: a passage added to a network is stored without its daf id.

The full list of what is left is in `docs/implementation/TODO.md`.

## Pages added after the reference checker

- Learning journal (`journal.html`), Teaching board (`board.html`), Test preparation (`bechina.html`) and Monthly Tehillim (`tehillim.html`) are built, tested and in CI, see their tracker rows for what is not built.
- The monthly Tehillim division in `tehillim.js` was written from memory of the common printed table, a person who knows it needs to confirm it before it is called verified.
- Not started because they need a checked schedule source, a server, or AI spending that has not been approved: Rambam, Chitas and Tanya cycles, live following on the board, TCH-04 and TCH-05 beyond what exists, research tools RES-02 to RES-08, Golem improvements AI-02 to AI-07, Iyun Studio COL-02, media MED-01 to MED-05.

## HANDOFF findings re-checked (2026-12-21)

- `chazarah.js` migration tombstones: already fixed; `test:chazarah` checks that deleted legacy cards stay deleted and can be added again.
- `gemara.js` missing `translations`: the loader fills an empty list for records whose English layer is withheld (both the full tractate file and the shard store), so the reader's list access has an array; no change.
- `build-search-index.mjs` comment: updated to match the code, which removes the whole local output folder before writing the new hashed folder.
- `offline-packs.js` failed removal: already fixed with a visible error and the retry button re-enabled; `test:packs-ui` covers it.
- `cloud.js` `.guest` spill from an earlier account conflict: `restorePrivate()` now puts a spill back when the live slot is empty, drops it when it duplicates the live copy, and folds it in when the copies can merge again; both are kept while they still cannot. Four unit checks added in `test:isolation` (87/87).
- `worker/index.js` grade delete while `GRADES_ENABLED` is off: already gated (delete returns 404 with grades off); no change.
- `server.js` member count before the closed-classroom filter: intentional per `docs/CLASSROOMS.md`, where a student sees a head count beside the teacher and themself; no change.
- Always-true assertions: handled in the separate test-assertions branch.
- `study-tools.js` local group passages: a saved passage now stores its `{ daf, segment }`, so it shows only on its own daf; bare numbers from older saves still show as before. `tools-test` covers storing the daf, the duplicate guard, hiding it on another daf and a legacy numeric entry.
- Account deletion events: `server.js` now tells mates of deleted owned groups (`roomgone`) and remaining members of groups the account had joined (`roomchange`), matching the Worker, which now also sends `roomchange` to joined groups. The `|| true` API assertion is now a real event check; `test:api` 236/236.
