# Iyun status, backlog and blockers

Short version for someone arriving cold: [FINAL-REPORT.md](FINAL-REPORT.md).

Single place to resume from. Updated with each stage. Status words are used strictly:

- **Implemented** = code merged. **Auto-tested** = an `npm run test:*` check covers it. **Browser-tested** = driven in real Chromium (Playwright) and looked at in screenshots. **Human verified** = a person used it on a real device. **Production deployed** = live on orbitdodge.com.
- Nothing here is "Human verified" or "Production deployed" unless it says so.

## Deployment state (read this first)

| Item                      | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live site service worker  | `v95` (deployed and checked 2026-12-09, third deploy, from `main` at f094b48)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `main` service worker     | `v95` (not deployed)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Third deploy (2026-12-09) | Everything merged through PR #107 is live. D1 migration `0010_grades.sql` applied (migrations 0001 to 0010); Worker `orbitdodge-mercava` version `a47c5c56-c5bb-4666-937d-bde3a3b341b1` deployed with only `CLASSROOMS_ENABLED=1` set (the previous Worker version, for `wrangler rollback`, was `12b46213-3c73-4b99-b4fa-f8c5e118fcbb`); 77 changed site files sent to R2, 8,328 unchanged, 0 failed; the temporary `UPLOAD_KEY` was deleted afterwards and `/__upload` answers 404 again. Checked live: `verify-library` on the live host 2,136 checked, 0 missing; `/api/status` says `sheetQuestions: false`, `coTeachers: false`, `grades: false`; in a real browser, a tap on a Genesis word shows the grammar part on the card, the verb practice page shows a verse with one marked verb and four choices, the glossary shows 35 rows, the daf page lists 8 more commentaries, and no script errors on the four pages. Not checked live: signing in, classrooms with real accounts, the grades feature (off), offline mode for a returning visitor. |
| What that means           | Everything merged through PR #92 is live: D1 migrations 0001 to 0009 applied, Worker `orbitdodge-mercava` deployed with only `CLASSROOMS_ENABLED=1` set, 8,348 site files in R2 (17 changed this time, none failed), drafts withheld.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Checked live              | Daf Yomi shows today's Hebrew date and holiday; the notes page has the dedication field and the audience menu; the Hebrew readers are right to left; `/api/status` says `sheetQuestions: false` and `coTeachers: false`; `verify-library` on the live host: 2,136 checked, 0 missing; no script errors on the pages visited. Not checked live: signing in, classrooms with real accounts, class-only sheets, bookmark sync across two devices, the Worker `ADMIN_KEY` secret (set or not is unknown from here), offline mode for a returning visitor.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Switched off on purpose   | `SHEET_QUESTIONS_ENABLED` (ask the author of a sheet) and `CO_TEACHERS_ENABLED` are not set on the live Worker. Both need the lawyer's review first; see `docs/CLASSROOMS.md` and `docs/BACKLOG.md`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Known cosmetic issue      | Cloudflare's injected analytics beacon is blocked by the site's `script-src 'self'` policy, so the browser console shows two CSP errors per page. Turn off Web Analytics for the site in the Cloudflare dashboard, or leave it; nothing on the page breaks.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Rollback                  | Note the previous Worker version before the next deploy (`wrangler deployments list`). The Worker can be rolled back with `wrangler rollback`. R2 objects are overwritten in place. The migrations only add tables and columns.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## Findings from the two persona runs (simulated, real browser)

Both personas were run against the live site, which is the stale `v7` build. Several complaints were therefore about the old build:

| Complaint                           | Real status on `main`                                                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Phone daf shows three tiny columns  | Fixed on `main` already (one column at a time, 358 px wide at 390 px). Not live.                                                            |
| Daf Yomi page 404                   | Page exists on `main`. Not live.                                                                                                            |
| Dictionary does not appear on phone | Works on `main` (verified). Live site has no dictionary. One real gap: a tap on an inflected word showed nothing at all. Fixed (see below). |
| Apps menu panels do nothing         | All eight panels open and render on `main` (browser-tested, phone size).                                                                    |
| "RASHI:" label over a Gemara phrase | Real bug. Fixed.                                                                                                                            |
| Golem text garbled                  | Copy was operator jargon ("server API key"). Rewritten.                                                                                     |

## Stage 0 changes

- Dictionary: a tapped word with no entry now says so instead of staying silent; inflected words fall back to the stem (prefix or plural ending dropped) and are labeled a guess; the close button no longer sits on the headword. Auto-tested (`test:lexicon`, 25 checks).
- Phone header: the wordmark was centered over the search icon at 390 px. It now sits in the flow, and is hidden under 360 px. Browser-tested at 320, 360, 390, 430 and 600 px (no sibling overlap, no horizontal scroll).
- Translation strip label now follows the range being shown (GEMARA or MISHNAH), not the selected Rashi segment.
- Golem panel copy and search placeholder.

## Stages 1-4 (all merged to `main`; all Auto-tested and Browser-tested; none Human verified or Production deployed)

- Stage 1: phone daf reader is one column at a time with a fixed tab bar and remembered pane (PR #22, `test:panes`).
- Stage 2: persistent markup review-status badge distinguishing draft, AI-checked and human-reviewed; it never claims human review (0 of 5,349 dapim are human-reviewed today) (PR #25, `test:chip`).
- Stage 3: Daf Yomi in the primary nav, labels/tooltips on icon-only buttons, search results show the book name when titles repeat (PR #26).
- Stage 4: closed classrooms behind `CLASSROOMS_ENABLED=1` (off by default; both Node server and Worker; migration `0004_classroom_mode.sql`) (PR #24, `test:classroom`); legal research and draft policies in `docs/LEGAL-RESEARCH.md`, `docs/POLICY-DRAFTS.md`, `docs/CLASSROOMS.md`. **Drafts only: not legal advice, need professional review before any real school or minor uses classrooms.**
- Per-category load audit: see `docs/AUDIT.md`.

## Katz-student benchmark round (merged in PR #29; Auto-tested and Browser-tested at 390 px and 1280 px; not Human verified, not Production deployed)

- Citation search: "Berachos / Berakhot / Brachot 46a" and the Hebrew form resolve to the same daf from home search; direct links in any spelling are corrected; Back/Forward walk between dapim; a missing daf or section says so (`test:cite`, 25 checks, `test:jump`, 268 checks).
- Dictionary: a failed shard request now says the entry could not be loaded instead of "No dictionary entry" (`test:lexicon`, 28 checks).
- Phone notes: the Phrase note and Notes buttons were off-screen on phones. The markup bar is now two rows there. Save, refresh, underline restored and Notes list scrolls to the passage (`test:pnotes`, phone block, 23 checks).
- Screenshots: `docs/screens/` (index in `docs/screens/README.md`).
- Ranked findings and the mapping to the audit's P0/P1/P2 table: `docs/BACKLOG.md`.

## Follow-up round (Auto-tested and Browser-tested at 390 px; not Human verified, not Production deployed)

- Reading position is restored on reload in phone reading mode, same daf and same tab only (`test:panes`).
- The markup dialog counts Gemara, Rashi and Tosafot translations and markup phrases per daf, so a missing layer reads "none yet (0 of 4)" (`test:chip`).
- On phones the highlighter and statement tools sit behind a Highlight button (`test:pnotes`).
- A phrase note that cannot be stored keeps its card open and says why (`test:pnotes`).
- Home lists the last five dapim opened on this device under "Continue learning" (local only, not synced; `test:cite`).
- Search resolves chapter and verse cites in other books: "Genesis 1:3", "Psalms 23", "תהילים כג", "Mishnah Brachot 2", "ירושלמי ברכות א" go to that chapter (and verse) with the book's own numbering (`book-cite.js`, `test:jump`, `test:cite`). Not covered: Midrash, Halacha and other categories, Rashi-on-Torah style cites.
- Phrase links: the address carries `?phrase=N` (the strip's own counter) when a phrase is picked; opening it lands on that phrase, reload keeps it, the next daf drops it, a number that does not exist says so (`test:cite`).
- Argument roles no longer rely on color alone: Proof underline, Attack wavy, Defense double, Question dashed, Answer overline (`test:chip`). Not checked with a color-blind reader, only computed styles and a screenshot.
- Search: typo tolerance now starts at 6 characters (a 3-4 letter Hebrew word with one wrong letter is a different word); "ברכות מו" is daf 46a, not Mishnah chapter 46; "Shabbat 10" lists the daf first, then the Mishnah chapter (`test:cite`, `test:jump`).
- About page tables scroll inside the page at 320 px; `test:overflow` loads every main page at 320, 390 and 768 px (no sideways scroll, no console errors).
- Keyboard: `d` opens the dictionary for the first word of the phrase being read (`test:lexicon`); words themselves are deliberately not individual tab stops (a daf has thousands, which would trap keyboard users). Keyboard route instead: Left/Right step phrase by phrase, `d` looks up the active phrase's first word, `[`/`]` change daf, `j` jumps, `/` searches. Word-by-word stepping with a roving focus is a possible later addition.
- Desktop: the amud rail no longer sits on top of the open control panel (`test:chip`). The daf picker marks dapim that open a chapter (`new chapter: <first word>`), from the daf data. Gap: Berakhot has only its first chapter start filled in (Shabbat has all 24), so most tractates show few or no markers until the perek data is completed; I did not fill it in by hand.
- Service worker `v36`.

## Polish round (merged in PR #33; Auto-tested and Browser-tested at 390 px and 1280 px; not Human verified, not Production deployed)

- Reload keeps your place on a daf; typed chapter/verse and Hebrew cites open the right book section; Recents (local only) on the home page; `?phrase=N` deep links.
- Narrow-screen overflow fixed and covered by `npm run test:overflow`; page rail no longer overlaps the open control panel.
- Night-theme fix: the markup dialog, note card and dictionary card used an undefined `--paper` color and showed light backgrounds under light text. They now use the page panel color (axe contrast probe clean in light, night and sepia, phone and desktop).
- Data layout is documented in `docs/DATA-LAYOUT.md`. Service worker is at v37.

## Robustness round (merged in PRs #36-#40; Auto-tested and Browser-tested; not Human verified, not Production deployed)

- Blocked, full or corrupt browser storage no longer breaks the daf, book, notes or compare pages (`npm run test:storage`, 27 checks, in CI).
- When texts or the api cannot be reached the book page offers "Try again" and compare says the library list is unavailable; a slow daf load shows "Loading the daf…" and keeps the phone control panel closed.
- Header links fit 320 px on the markup page; a printed daf fits the paper and drops the toolbars and floating buttons (`npm run test:overflow`, 52 checks).
- Checked with no change needed: Hebrew interface (no overflow or script errors on any page at 320, 390 and 1280 px) and keyboard focus (every tab stop on the main pages shows a ring).
- Open: `compare.html` does not load the language script, so its chrome is English only (needs Hebrew wording, which is ChatGPT's); the interface is translated but the layout is not mirrored right-to-left; book and review pages were not inspected in print beyond producing a PDF. Service worker is at v43.

## Coverage and parallel round (Auto-tested and Browser-tested; not Human verified, not Production deployed)

- Each phrase in the translation strip carries a small label for where its English comes from: "Draft translation · not reviewed" (or "Translation reviewed by a person" once the daf is signed off), the open edition, "Hebrew text", or "No English for this phrase" (`test:chip`).
- The compare page offers the same tractate in the Mishnah and the Yerushalmi when a daf is on the left, opening at chapter 1 (`test:compare`, 28 checks). Only the tractate is matched, nothing is invented. Service worker is at v45.

## Touch-target round (merged in PRs #48-#51; Auto-tested and Browser-tested at 390 px; not Human verified, not Production deployed)

- Header links, language toggles, help and menu buttons, compare buttons, book prev/next, footer links and home buttons now have touch-sized hit areas on coarse pointers (common.css).
- Found and fixed: daf-yomi.html linked no stylesheets and rendered unstyled; the precache check now fails if any page links none. Fixing it exposed a link-button contrast bug, also fixed.
- Still small by design: inline links inside prose.

## Hardening audits with no change needed (Auto-tested and Browser-tested; not Human verified, not Production deployed)

Probed and found clean: console errors and failed requests on all 13 pages (English and Hebrew, 390 px); offline first visit; failing, malformed and empty text and API responses on seven pages; browser storage that throws on every write; keyboard-only tabbing with a visible ring on every stop (11 pages); horizontal overflow at 320 and 360 px (English and Hebrew); long-text pages (Rashi on Genesis, Tehillim, Bava Batra 100a) under 3,000 DOM nodes and 162 ms longest task; relative doc links and npm script names in the docs; every test script is in CI. Fixes that came out of this stretch (PRs #53-#57): gzip on the Node server, reduced motion for scripted scrolls, focus rings on search inputs, two regression tests.

## Owner decisions (2026-12-08)

- Dictionary: use Sefaria's Jastrow. Deploy builds it and verifies the shards (PR #60). Live only after the Deploy workflow runs.
- Deploy: the owner will provide the Cloudflare token and account id. Nothing is deployed yet.
- Draft markup: not shipped in the public build (PR #60, `test:public-build`). The review tool and dev server still read drafts from the repo.
- Classroom and invite flows: built; the owner reports their lawyer approved the policy text. Now published on the privacy and terms pages and switched on in `wrangler.jsonc` (live once Deploy runs). Age 13, retention until teacher or account deletes, contact via the public issues page. Download-my-data added (PR #61).
- Compare page Hebrew and right-to-left bar: done (PR #62); the wording was drafted by the assistant and needs a Hebrew editor's review.
- Phone and screen-reader testing: reported done and good by the owner. Recorded as the owner's report, not re-verified here.

## Backlog (not started unless marked)

Current ranked backlog with reasons is in `docs/BACKLOG.md`. The older list below is kept for history; item 3 is done.

1. Add the dictionary build to `deploy.yml` so a deploy includes it.
2. Persona audits (Katz student, rebbe, teacher, Daf Yomi learner, first-time visitor, mobile-only, accessibility) against a current build, plus per-book content checks.
3. Remaining Stage 3: invalid-daf notice, chapter-link aria-labels in `book.html`, offline/empty/error state review, light/dark review, one-entry volume pickers open directly.
4. Stage 5: features chosen from `docs/COMPARISON.md` (learning cycles, audio, teacher-reviewed materials, sheets, progress, cross-references), only if useful, integrated and tested.
5. Real-device testing: Blocked, no device.
