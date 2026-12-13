# Handoff

Branch: `claude/dreamy-thompson-1031br`. Read this, then MASTER-TRACKER.md (find your row), then only the plan section for that ID.

## Done this session (batch 1: P0 safeguards)
- FND-01 partial: private local words/verb scores isolated per account (`cloud.js`, `scripts/account-isolation-test.mjs`).
- FND-02 partial: `worker/limits.js` atomic limiter + site daily budget + timeouts; Node parity (`server.js`); `scripts/ai-budget-test.mjs`.
- FND-03 partial: allowlist `scripts/publish-policy.mjs` + test; used by `build-site.mjs`.
- Tracker docs created here. CI runs the three new tests.

## Next actionable (in order)
1. Finish library build (cached, `--concurrency=2`), then `build-rights-manifest`, `license-report`, `build:site`; run smoke, a11y, overflow, test:search, test:packs full and record in TEST-RESULTS.md.
2. Wire `ref-resolver.js` into search/home; add MED-06 repair UI; rebuild search index with normalizer v2.
3. LRN-02 Word Lab -> Chazarah (`IYUN_WORDS`), RES-01 source connections (rights-cleared fixtures), RDR-03 nikud/punctuation pilots (never publish unreviewed).
4. FND-01 device-prefs split + multi-tab; FND-02 versioned gateway; then LRN-03.. TCH, COL, MED, AI, OPS in dependency order.

## Needs owner
See BLOCKERS.md: approve AI limits, deploy Worker (apply additive migration 0011 first), reviewers, licenses.

## Known limits of the work so far
Worker limiter is tested on SQLite, not D1. Nothing deployed. No human review of any Torah material.
