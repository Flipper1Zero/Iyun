# Security review log

Independent read-only review of `464801a..HEAD` by a subagent on 2026-12-13 (model output, findings verified against the code before fixing). Status of each finding:

| # | Finding | Status |
|---|---|---|
| 1 | AI money cap fails open on a junk or unset value, zero prices disable the estimate | Fixed: a set-but-invalid cap turns AI off, prices must be > 0 (`test:ai-budget`). Unset cap still means "no money cap, request limits apply": owner must set `AI_MONTHLY_USD_CAP` before enabling paid AI (recommend $25) |
| 2 | Publication gates are integrity checks, not authenticity; punctuation gate was one boolean | Partly fixed: punctuation now needs reviewer + checksum. Open: signed ledger events / CODEOWNERS on `annotations/review-ledger.json` (owner decision, needs repo settings) |
| 3 | Annotation build shipped unknown file shapes; ledger could ship; drafts flag unguarded | Fixed: metadata allowlist, build stops on any other shape, ledger never shipped, `IYUN_INCLUDE_DRAFTS=1` refused when `IYUN_PRODUCTION=1` (set in deploy.yml) |
| 4 | Cross-account write across tabs (cookie shared, owner checked before the fetch) | Fixed: state requests carry `x-iyun-owner`, Node server and Worker answer 409 on mismatch (`test:api`, `test:worker-ai`) |
| 5 | Previous account's data visible after the session expires | Fixed: expired session sets the account's keys aside (synced and private) and clears the owner; restored on that account's next sign-in (`test:isolation`) |
| 6 | Guest data made between two sign-ins is merged into the next account | Open (design): needs a prompt before adopting guest data; recorded for LRN/FND-01 follow-up |
| 7 | Quota exceptions leave sign-in half done | Fixed for stash/restore (per-key try/catch). Open: cap merged Golem list size |
| 8 | `mergeChazarah` prototype keys, no caps | Fixed: hostile keys skipped, 3000-card and field-length caps, plain objects out (`test:chazarah`) |
| 9 | One account can use the whole site AI day quota | Open: per-IP limit or minimum account age; low risk at 200/day, owner choice |
| 10 | Build-time prototype pollution in related builder; trial shards could ship | Fixed: null-prototype maps, `hasOwn`, length bound; build-site removes `texts/related` unless the links source is approved and not a trial |
| 11 | `forgetAccount` leaves offline packs and caches | Open: low; packs hold public texts only, personal data is in localStorage which is cleared |

Areas with no findings: client rendering of saved or fetched data (words, Word Lab, related panel, Chazarah page, resolver); AI gateway gating, atomic reservation and refund paths.
