# Blockers and approvals needed

| Item | Needed from | Blocks |
|---|---|---|
| Approve a monthly USD cap (recommend $25) and verify provider prices; set a provider-side spend limit too | Owner | Enforcing money cap in production; AI-02 onward |
| Deploy Worker with new `worker/limits.js`/`ai-budget.js`. Needs additive migration `migrations/0011_ai_spend.sql` (creates `ai_spend`, no data change) applied to D1 first: `wrangler d1 migrations apply DB --remote` (owner-run; tested locally with `wrangler dev --local`) | Owner (deploy authority) | Production effect of FND-02 |
| Educator/rebbe reviewers for Shakla V'Tarya and punctuation | Owner | Any publication of annotations/punctuation (RDR-02, LRN-05, App. I) |
| License decisions: Dicta CC BY-SA attribution plan, Bekiut derived data, Sefaria links release (license discrepancy), model weights | Owner/legal | RDR-03, RES-01, RES-02, AI-07 |
| Legal review of classroom/minor-data features | Lawyer | TCH-05, OPS-03, COL-03 |
| `npm run build` needs Sefaria export download (network, large) | Environment | Browser suites that need the library |
| Licensing decisions from LICENSING-RESEARCH.md: accept NC texts (rec. no if commercial), CC BY-SA data layer (rec. yes), contact Waxman / Dicta / Rabbinic Chunker authors / Sefaria (BERURIA, links GPL claim) / Ezra Brand / Hebcal; no machine punctuation shipped until Punctuator training-data terms are clear | Owner | RDR-03, RES-01, RES-02, App. I publication (development with fixtures continues) |
| Owner-approved entries in `scripts/rights-overrides.json` for editions whose license is "unknown" but which the owner can clear | Owner | Books currently withheld by the rights gate in the next build |

- **Unstated-license editions (196 books on the full library; 178 was an earlier snapshot, see LICENSING-UNKNOWN-EDITIONS.md).** Local/research builds default to `transition` (ships, flagged `unreviewed`); **production builds refuse `transition` and default to `allow-nc`, which withholds them** (deploy.yml sets it explicitly). Owner/reviewer must clear each via `scripts/rights-overrides.json` (reason + approvedBy) or remove it; then set `IYUN_RIGHTS_POLICY=allow-nc` or `open`. See LICENSING-RESEARCH.md.

## Added 2026-12-13
- Licensing of unverified editions: see LICENSING-UNKNOWN-EDITIONS.md (subagent research, claims to verify). Needs written answers from Sefaria and permission requests; owner approval alone does not replace copyright permission.
- Dicta nikud: license version unstated; ask Dicta before any display layer ships real data.
- Reviewers: a registered reviewer (ed25519 public key in `annotations/reviewers.json`) is needed before any annotation or punctuation can ship; none registered, so nothing ships.
- `deploy.yml` applies D1 migrations (incl. 0011 `ai_spend`) at the manual deploy; approving a deploy approves the migration.
- CODEOWNERS/branch protection: owner repository settings.
