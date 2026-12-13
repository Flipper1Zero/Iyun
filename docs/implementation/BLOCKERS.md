# Blockers and approvals needed

| Item | Needed from | Blocks |
|---|---|---|
| Approve AI limits (per-user/hour, site/day) and monthly spend cap | Owner | Raising defaults; AI-02 onward |
| Deploy Worker with new `worker/limits.js` (no migration needed; uses existing `attempts` table) | Owner (deploy authority) | Production effect of FND-02 |
| Educator/rebbe reviewers for Shakla V'Tarya and punctuation | Owner | Any publication of annotations/punctuation (RDR-02, LRN-05, App. I) |
| License decisions: Dicta CC BY-SA attribution plan, Bekiut derived data, Sefaria links release (license discrepancy), model weights | Owner/legal | RDR-03, RES-01, RES-02, AI-07 |
| Legal review of classroom/minor-data features | Lawyer | TCH-05, OPS-03, COL-03 |
| `npm run build` needs Sefaria export download (network, large) | Environment | Browser suites that need the library |
