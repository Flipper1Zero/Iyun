# Decisions

| Date | Decision | Reason |
|---|---|---|
| 2026-12-13 | Keep existing docs/STATUS.md system; add `docs/implementation/` for plan-ID tracking only | Avoid duplicate status systems |
| 2026-12-13 | Per-account stash (`iyun.stash.<userId>.<key>`) for device-local personal keys instead of deleting them | Words/verb scores are not synced; deleting on sign-out would lose a learner's only copy. Guest data is adopted by the first account that signs in (unchanged behavior) |
| 2026-12-13 | Atomic limiter = single `INSERT ... SELECT ... WHERE count < max` in D1 | Check-then-insert raced. One statement is atomic in SQLite/D1 |
| 2026-12-13 | AI budget defaults 20/user/hour, 300/site/day, env-configurable; refuse (503) when counter unreadable | Defaults are placeholders pending owner approval; never raise by default |
| 2026-12-13 | Publication gate = positive allowlist in `scripts/publish-policy.mjs` | Unknown/misspelled statuses must not ship |
| 2026-12-13 | Master plan amendments are kept in `PLAN-AMENDMENTS.md` (repo), not pushed to Google Docs | Doc edit access not attempted/confirmed; do not claim the online doc changed |
| 2026-12-13 | AI defaults 10/user/hour, 200/site/day (owner-approved for development); 0 turns AI off; money cap separate, unset until approved, recommended $25/month | Owner instruction; see AI-BUDGET.md |
| 2026-12-13 | Local private content (Golem, words, scores) is set aside per account and merged back, never discarded or deleted on sign-out | Not synced, so deletion would destroy the only copy |
| 2026-12-13 | Rights gate build default `transition` (revised after CI: `allow-nc` withheld 178 unstated-license editions incl. Shulchan Arukh OC, Mishnah Berurah, Siddur, breaking the live reader). Unstated editions keep shipping but are flagged `unreviewed` in the manifest; `allow-nc`/`open` enforce. Owner must clear or remove them before switching the default. Original: `allow-nc`, unknown/none always withheld; `open` available | Matches owner's documented non-commercial position; licensing research recommends shipping only open licenses if the site becomes commercial (LICENSING-RESEARCH.md). Deploys stay manual (`deploy.yml` workflow_dispatch) so merging does not change the live library |
| 2026-12-13 | Subagent licensing report is research notes; exact license wording must be re-checked on the linked pages before any release | The fetch tool returns summaries |
| 2026-12-13 | Rights gate covers Gemara daf files (per-layer licenses parsed from each file's `sources`); `build:site` withholds/strips them and filters `names.json`/`packs.json`. Measured on the full local library: policy `transition` (default) ships everything (2109 decisions, 0 withheld); policy `open` (strict, for any commercial or redistributing use) would withhold 539 books, strip English from 57 books and from all 36 Bavli tractates (William Davidson English is CC-BY-NC). Owner chooses the policy; no change to the live site until then |


Maintenance organization update (2026-12-14): retain `docs/STATUS.md` for the deployment table, `docs/BACKLOG.md` for dated entries and `docs/NEEDS-REVIEW.md` for human decisions. Earlier reports remain in the archive. Use the feature tracker and maintenance audit for detailed evidence. The supplied rules take precedence over this earlier organization proposal.
