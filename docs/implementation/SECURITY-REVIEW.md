# Security review log

Independent read-only review of `464801a..HEAD` by a subagent on 2026-12-13 (model output, findings verified against the code before fixing). Status of each finding:

| # | Finding | Status |
|---|---|---|
| 1 | AI money cap fails open on a junk or unset value, zero prices disable the estimate | Fixed: a set-but-invalid cap turns AI off, prices must be > 0 (`test:ai-budget`). Unset cap still means "no money cap, request limits apply": owner must set `AI_MONTHLY_USD_CAP` before enabling paid AI (recommend $25) |
| 2 | Publication gates are integrity checks, not authenticity; punctuation gate was one boolean | Mostly fixed: reviewers must be in `annotations/reviewers.json` and sign with ed25519, punctuation is bound to a source-text digest and a ledger sign-off, revocation withdraws it. Open (owner repo setting): CODEOWNERS on `annotations/reviewers.json`, `annotations/review-ledger.json` (owner decision, needs repo settings) |
| 3 | Annotation build shipped unknown file shapes; ledger could ship; drafts flag unguarded | Fixed: metadata allowlist, build stops on any other shape, ledger never shipped, `IYUN_INCLUDE_DRAFTS=1` refused when `IYUN_PRODUCTION=1` (set in deploy.yml) |
| 4 | Cross-account write across tabs (cookie shared, owner checked before the fetch) | Fixed: state requests carry `x-iyun-owner`, Node server and Worker answer 409 on mismatch (`test:api`, `test:worker-ai`) |
| 5 | Previous account's data visible after the session expires | Fixed: expired session sets the account's keys aside (synced and private) and clears the owner; restored on that account's next sign-in (`test:isolation`) |
| 6 | Guest data made between two sign-ins is merged into the next account | Fixed: sign-in asks before adding guest data, synced and device-private (words, verb scores, Golem). Declined data is kept aside (`iyun.stash.guest.*`, merged not overwritten), never visible to the account, returned to the guest at sign-out; a full storage leaves the live copy in place. Tested in `test:isolation` (49) and a real two-tab browser test `test:multitab` |
| 7 | Quota exceptions leave sign-in half done | Fixed for stash/restore (per-key try/catch). Golem merge is now united by id and capped at 30 conversations x 40 turns (tested) |
| 8 | `mergeChazarah` prototype keys, no caps | Fixed: hostile keys skipped, 3000-card and field-length caps, plain objects out (`test:chazarah`) |
| 9 | One account can use the whole site AI day quota | Open: per-IP limit or minimum account age; low risk at 200/day, owner choice |
| 10 | Build-time prototype pollution in related builder; trial shards could ship | Fixed: null-prototype maps, `hasOwn`, length bound; build-site removes `texts/related` unless the links source is approved and not a trial |
| 11 | `forgetAccount` leaves offline packs and caches | Fixed: the `iyun-packs` cache is deleted too. (was low: packs hold public texts only, personal data is in localStorage which is cleared |

Areas with no findings: client rendering of saved or fetched data (words, Word Lab, related panel, Chazarah page, resolver); AI gateway gating, atomic reservation and refund paths.

## Build integrity finding (owner inspection of 2fe5fd5) - fixed
`build-site.mjs` hard-links generated files into `dist/`, and `applyRights` rewrote them in place, which also rewrote the generated sources (`texts/`). Confirmed on the local library: 32 daf files and 25 books had lost their English layer in the source tree, which also made `test:punctuation` crash (`D.translations.length`; the reader assumed the list exists). Fixes: every dist write goes through `writeDist` (unlink then write), stripped dafs get `translations: []`, `daf-loader.js` normalizes a missing list, search indexes and the offline pack list (size + sha256) are rebuilt from the final dist files, related shards drop withheld books. Regression: `tests/browser/build-integrity-test.mjs` (`test:build-integrity`, 15 checks incl. byte-identical sources after strict then permissive builds, pack checksums, no English leak, reader opens a stripped daf). Rights overrides now name the exact edition title, source and a sha256 of the stored text (`editionDigest`), a slug alone clears nothing.

## Recommendations needing the owner (not applied)
- CODEOWNERS entries for `annotations/reviewers.json`, `annotations/review-ledger.json`, `scripts/rights-overrides.json`, `scripts/links-source.json`, `scripts/editorial/publish-policy.mjs`, `.github/workflows/deploy.yml`, with branch protection requiring a code-owner review on `main`.
- Per-IP or minimum-account-age limit for AI (#9) if abuse appears.

## Publication verification (second pass)
Public verification now fails closed: a malformed or non-array reviewer registry, a ledger without an events list, a missing source digest or tractate/daf makes nothing ship; the build stops outright if `reviewers.json` or `review-ledger.json` exists but is not valid JSON. Signatures cover type + tractate + daf + edition + canonical-text digest, so a signed review cannot be moved to another tractate, daf, edition or from punctuation to annotation. Shakla V'Tarya annotation sign-offs carry `sourceDigest` of the exact canonical daf text (the old FNV `textHash` is kept for the editor only). Ledger events are scoped (`annotation` / `punctuation`) so revocations cannot cross. 56 checks in `publish-policy-test.mjs`; end-to-end smoke with a temporary key: a signed daf shipped, the same record copied to another daf did not.
Production rights: `IYUN_PRODUCTION=1` refuses `transition`, defaults to `allow-nc`, and stops without a built library; deploy.yml sets `allow-nc` explicitly (`test:build-integrity`).
