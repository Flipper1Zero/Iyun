# Audit register reconciliation (2026-12-17)

Where each parent group of the December 15–16 cross-audit register stands against main. A group is only marked "checked" for the rows named, with the check that shows it. Everything not named is **not yet checked**, which is not the same as fixed.

| Group | Rows checked | Result | Evidence |
| --- | --- | --- | --- |
| X01 classroom authorization | ML-1, ML-2 | Fixed on main | Worker enforces teacher-only posting, own-questions-only and no peer names or presence for students (`worker/index.js`), covered by `tests/unit/api-test.mjs`; restricted classroom extras stay off (`/api/status` flags) |
| X02 deployment and credentials | ML-4, ML-5, ML-76–78 (partly) | Mostly fixed, owner part open | Actions pinned to commit SHAs, Cloudflare secrets set per step only, `contents: read` permissions, `npm audit --omit=dev` reports 0 vulnerabilities. Open and owner-only: revoke the token pasted in chat, branch protection, production approval |
| X08 editorial gate | IF-042 | Fixed on main | Reviewer list and private draft route check roles in the Worker, static route refuses `private/`; `npm run test:review-access` 6 passed |
| X09 legacy seeded markup | CX-01 | Fixed on main | `seedDefaultMarks` now clears old seeded entries even when a daf has no defaults and keeps user marks; `stale-marks-test` 45 passed |
| X10 (reader controls) | IF-003, IF-017, IF-018, IF-022 | Fixed on main, each with a check | `tests/browser/stale-marks-test.mjs`: with no reviewed map the perek opener carries no role or range (IF-003); a new reader starts with the map off and the empty-state line shows (IF-017); the reading position is an underline in the interface blue, not the Question yellow (IF-018); the bar close button turns the map off and leaves no role colour (IF-022). Read from the test names; not re-run against the old code in this pass. |
| X14 (copy) | IF-039 (draft line) | Fixed in this change | The glossary and the Word Lab common-words list now say "Draft: these English meanings have not yet been checked by a teacher or the Hebrew editor." `tests/unit/draft-notes-test.mjs` fails without it. Not done: the verb-practice hints, merging the two word lists and the grammar terms are still open, and the line stays until the Hebrew editor signs off. |
| X10 / X11 reader | IF-001, IF-002, IF-024, IF-038, IF-041, IF-043 | Fixed on main | Browser check of the reader and tools pages on 2026-12-17 |
| X13 accessibility | IF-051 | Fixed in Flipper1Zero/Iyun#199 | Word Lab buttons named from the text they show; `wordlab-test` |
| X14 design/terminology | IF-044 (name only) | Partly fixed in Flipper1Zero/Iyun#202 | "Compare sefarim" on both pages; the default Bereishit left pane, the phrase pill over the Onkelos column and the empty right pane are not re-checked |
| X16 performance | none of the register rows | Not an audit row, found while checking | A 1.9 s main-thread freeze in the daf layout, fixed in Flipper1Zero/Iyun#203 |
| X13 / X14 (partly) | ML-75, ML-60, ML-67, ML-53 | Fixed on main | Playwright is pinned to an exact version (`package.json`, 1.66.0); the home search box is empty when reopened; the home search input has a 2px solid focus outline; an unknown page answers with the designed navy 404 page (`NOT_FOUND_PAGE` in the Worker) when the browser asks for HTML. Checked locally in a browser on 2026-12-17 |
| X13 (sepia contrast) | ML-68 | Reader fine, home page not conclusive | In the sepia theme all 981 text elements measured on the daf reader pass AA. On the home page 12 small labels inside the featured book cards (10 to 11 px) measure 2.75:1 against the page behind them, but they sit on the card's own background, so the measure may be wrong, and it needs a look at the real card colours before changing anything |
| X10 / X11 (daf reader) | FT-05, FT-07, FT-14, FT-17, FT-18 (IF-019, IF-021, IF-023) | Fixed on main | Probed `gemara.html` (Berakhot 2a) at 1440, 820, 500 and 375 px on the local build: no unnamed visible buttons, the Hebrew text is 21 px or larger at every width, exactly one mode is selected in each mode group, and Previous and Next buttons carry names ("Previous amud", "Next phrase" and so on). The legend wrapping is covered by the existing phone-legend check in `tests/browser/stale-marks-test.mjs`. |
| X11 (book reader) | IF-036 (language button) | Fixed in this change | The book reader's language button showed the globe glyph; it now reads עב or EN like the home page (`tests/browser/home-test.mjs`, fails without the change). The Hebrew size slider already agreed with its number once the page ran; only its markup default was out of step (31 against 28), now 28. The three different header designs and the Control Center opening by default are not changed. |
| X15 (Daf Yomi) | IF-046 | Partly fine | A fresh profile shows "No streak yet", so the streak no longer comes from the auto-learn timer. It still shows "14 dafim … are waiting for you" for a profile that has learned nothing; that is the backlog message, left as is and recorded for a decision. |
| X05 rights | Gray Matter I and II | Hold removed on the owner's statement (Flipper1Zero/Iyun#200) | Licence text not seen; attribution unchanged. Kol Dodi Dofek and Derekh Eretz Rabbah stay held. Waxman and Dicta are open and owner-only |

## Open rows found so far

- IF-045: Tehillim by day uses the civil date. Needs the owner's calendar decision (sunset or not).
- IF-047: the changelog has one entry (11 December 2026). Add an entry when the next deploy is live, so it only lists what is live.
- IF-044: the three unchecked parts above.

## Not yet checked

X03, X04, X06, X07, X12, X15, X17, X18 and the rest of X10, X11, X13, X14 and X16, about 400 rows. Each is reconciled in a small pull request with a regression check, in the order set out in `docs/FINISH-PLAN.md`.

## Blocked on the owner

Legal review before the classroom flags (`SHEET_QUESTIONS_ENABLED`, `CO_TEACHERS_ENABLED`, `GRADES_ENABLED`), real-phone and screen-reader testing, the Hebrew editor's approval list, Dicta's reply, the Derekh Eretz Rabbah English decision, and review of the Bavli drafts. Nothing in this table marks any Torah content as reviewed.
