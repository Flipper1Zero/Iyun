# Handoff

Branch: `claude/dreamy-thompson-1031br`. Read this, then MASTER-TRACKER.md (find your row), then only the plan section for that ID.

## Done this session (batch 1: P0 safeguards)
- FND-01 partial: private local words/verb scores isolated per account (`cloud.js`, `scripts/account-isolation-test.mjs`).
- FND-02 partial: `worker/limits.js` atomic limiter + site daily budget + timeouts; Node parity (`server.js`); `scripts/ai-budget-test.mjs`.
- FND-03 partial: allowlist `scripts/publish-policy.mjs` + test; used by `build-site.mjs`.
- Tracker docs created here. CI runs the three new tests.

## Next actionable (in order) - updated 2026-12-13
Done since batch 1: FND-04 resolver wired (search/home/book), MED-06 integrity + repair UI + browser tests, LRN-01 Chazarah (old stores migrated), LRN-02 Word Lab, RES-01 related sources (fixtures only), rights gate incl. dafs, build-integrity fix, signed-reviewer punctuation gate, nikud pilot measured. Local D1 (wrangler) Worker test runs in CI (`test:worker-ai`).
1. RDR-03 display layer: alternate-edition toggle + word-span overlay using hand-made fixtures (nothing from Dicta stored).
2. App. I: punctuation model evaluation harness (30-daf sample, quotation boundaries, sentence segmentation, stable word anchors, independent toggles), reviewer queue UI.
3. FND-01 device-prefs split; FND-02 versioned gateway; guest private-key adoption prompt.
4. LRN-03.. TCH, COL, MED, AI, OPS in dependency order.
5. After CI: use `scripts/build-integrity-test.mjs` whenever build-site changes.

## Needs owner
See BLOCKERS.md: approve AI limits, deploy Worker (apply additive migration 0011 first), reviewers, licenses.

## Known limits of the work so far
The Worker (limiter + budget) is tested against the real Worker code on local D1 via wrangler (`test:worker-ai`, in CI); only a live Cloudflare deploy is untested. Nothing deployed. No human review of any Torah material.
