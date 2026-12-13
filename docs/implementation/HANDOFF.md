# Handoff

Branch: `claude/dreamy-thompson-1031br`. Read this, then MASTER-TRACKER.md (find your row), then only the plan section for that ID.

## Done this session (batch 1: P0 safeguards)
- FND-01 partial: private local words/verb scores isolated per account (`cloud.js`, `scripts/account-isolation-test.mjs`).
- FND-02 partial: `worker/limits.js` atomic limiter + site daily budget + timeouts; Node parity (`server.js`); `scripts/ai-budget-test.mjs`.
- FND-03 partial: allowlist `scripts/publish-policy.mjs` + test; used by `build-site.mjs`.
- Tracker docs created here. CI runs the three new tests.

## Next actionable (in order)
1. Run the full existing suite on a library build (`npm run build` then `smoke`, `test:a11y`, etc.) and record in TEST-RESULTS.md (OPS-01 baseline). If the Sefaria download is blocked, say so in BLOCKERS.md.
2. FND-01 remainder: write the key inventory (owner/retention/sync/deletion for every `iyun.*` key) and add multi-tab and interrupted-sync tests.
3. FND-04: map `daf-jump.js`/`book-cite.js` to the resolver contract (exact/section/ambiguous/unavailable); add fixtures.
4. RDR-04: test NFKC/maqaf/quote handling in search index builder.
5. MED-06: audit offline pack checksums.
6. LRN-01: Chazarah with ts-fsrs adapter and legacy box migration.

## Needs owner
See BLOCKERS.md: approve AI limits, deploy Worker (no migration), reviewers, licenses.

## Known limits of the work so far
Worker limiter is tested on SQLite, not D1. Nothing deployed. No human review of any Torah material.
