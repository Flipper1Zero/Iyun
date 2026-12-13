# Decisions

| Date | Decision | Reason |
|---|---|---|
| 2026-12-13 | Keep existing docs/STATUS.md system; add `docs/implementation/` for plan-ID tracking only | Avoid duplicate status systems |
| 2026-12-13 | Per-account stash (`iyun.stash.<userId>.<key>`) for device-local personal keys instead of deleting them | Words/verb scores are not synced; deleting on sign-out would lose a learner's only copy. Guest data is adopted by the first account that signs in (unchanged behavior) |
| 2026-12-13 | Atomic limiter = single `INSERT ... SELECT ... WHERE count < max` in D1 | Check-then-insert raced. One statement is atomic in SQLite/D1 |
| 2026-12-13 | AI budget defaults 20/user/hour, 300/site/day, env-configurable; refuse (503) when counter unreadable | Defaults are placeholders pending owner approval; never raise by default |
| 2026-12-13 | Publication gate = positive allowlist in `scripts/publish-policy.mjs` | Unknown/misspelled statuses must not ship |
| 2026-12-13 | Master plan amendments are kept in `PLAN-AMENDMENTS.md` (repo), not pushed to Google Docs | Doc edit access not attempted/confirmed; do not claim the online doc changed |
