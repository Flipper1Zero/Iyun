# Audit register reconciliation (2026-12-17)

Where each parent group of the December 15–16 cross-audit register stands against main. A group is only marked "checked" for the rows named, with the check that shows it. Everything not named is **not yet checked**, which is not the same as fixed.

| Group | Rows checked | Result | Evidence |
| --- | --- | --- | --- |
| X01 classroom authorization | ML-1, ML-2 | Fixed on main | Worker enforces teacher-only posting, own-questions-only and no peer names or presence for students (`worker/index.js`), covered by `tests/unit/api-test.mjs`; restricted classroom extras stay off (`/api/status` flags) |
| X02 deployment and credentials | ML-4, ML-5, ML-76–78 (partly) | Mostly fixed, owner part open | Actions pinned to commit SHAs, Cloudflare secrets set per step only, `contents: read` permissions, `npm audit --omit=dev` reports 0 vulnerabilities. Open and owner-only: revoke the token pasted in chat, branch protection, production approval |
| X08 editorial gate | IF-042 | Fixed on main | Reviewer list and private draft route check roles in the Worker, static route refuses `private/`; `npm run test:review-access` 6 passed |
| X09 legacy seeded markup | CX-01 | Fixed on main | `seedDefaultMarks` now clears old seeded entries even when a daf has no defaults and keeps user marks; `stale-marks-test` 45 passed |
| X10 / X11 reader | IF-001, IF-002, IF-024, IF-038, IF-041, IF-043 | Fixed on main | Browser check of the reader and tools pages on 2026-12-17 |
| X13 accessibility | IF-051 | Fixed in Flipper1Zero/Iyun#199 | Word Lab buttons named from the text they show; `wordlab-test` |
| X14 design/terminology | IF-044 (name only) | Partly fixed in Flipper1Zero/Iyun#202 | "Compare sefarim" on both pages; the default Bereishit left pane, the phrase pill over the Onkelos column and the empty right pane are not re-checked |
| X16 performance | none of the register rows | Not an audit row, found while checking | A 1.9 s main-thread freeze in the daf layout, fixed in Flipper1Zero/Iyun#203 |
| X05 rights | Gray Matter I and II | Hold removed on the owner's statement (Flipper1Zero/Iyun#200) | Licence text not seen; attribution unchanged. Kol Dodi Dofek and Derekh Eretz Rabbah stay held. Waxman and Dicta are open and owner-only |

## Open rows found so far

- IF-045: Tehillim by day uses the civil date. Needs the owner's calendar decision (sunset or not).
- IF-047: the changelog has one entry (11 December 2026). Add an entry when the next deploy is live, so it only lists what is live.
- IF-044: the three unchecked parts above.

## Not yet checked

X03, X04, X06, X07, X12, X15, X17, X18 and the rest of X10, X11, X13, X14 and X16, about 400 rows. Each is reconciled in a small pull request with a regression check, in the order set out in `docs/FINISH-PLAN.md`.

## Blocked on the owner

Legal review before the classroom flags (`SHEET_QUESTIONS_ENABLED`, `CO_TEACHERS_ENABLED`, `GRADES_ENABLED`), real-phone and screen-reader testing, the Hebrew editor's approval list, Dicta's reply, the Derekh Eretz Rabbah English decision, and review of the Bavli drafts. Nothing in this table marks any Torah content as reviewed.
