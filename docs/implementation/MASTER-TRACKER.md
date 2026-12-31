# Master tracker: the 54 specifications of the Master Plan v2.1 (Appendix G) plus Appendix I

Source of truth for requirements, acceptance criteria and tests: the Master Plan (Appendix G for each ID, H for order and gates, I for text enhancement). This file records only status and evidence. Existing project-wide status words live in [../STATUS.md](../STATUS.md); do not duplicate that system.

**Statuses:** Not started · Investigating · In progress · Implemented, untested · Partially verified · Verified · Awaiting editorial approval · Blocked · Deferred (with reason).
**"Existing"** means code is in the repo and was NOT yet re-checked against the spec's acceptance criteria. It is not a claim that the spec is met.
**Evidence** names a test command and its result in [TEST-RESULTS.md](TEST-RESULTS.md). Last updated: 2026-12-13.

## Foundations (P0/P1)

| ID | Requirement | Pri | Deps | Existing in repo | Status | Evidence / files | Blocker or limit |
|---|---|---|---|---|---|---|---|
| FND-01 | Private state isolation across accounts | P0 | none | `cloud.js` clears synced keys on account change/sign-out | **Partially verified** | Golem history, My Words, verb scores, `recent.clearedAt` are set aside per account and restored (merged, never discarded); account deletion removes that account's stash only; stale tabs refuse to push and reload on `storage` events; interrupted sign-out keeps data. Inventory: STATE-INVENTORY.md. `tests/unit/account-isolation-test.mjs` 26/26 (simulated browser). Files: `cloud.js`, `privacy-delete.js` | Not done: split device preferences from synced content (product call); real two-tab and real-device checks; storage-quota failure while stashing |
| FND-02 | AI gateway: atomic limits, global budget, timeout, fail-closed | P0 | none | Racy check-then-insert limiter, no site/money budget, no timeout | **Partially verified** | Atomic reserve; per-user 10/h and site 200/day (configurable, 0 = off); separate monthly USD cap with worst-case reservation and settle (AI-BUDGET.md, migration 0011); 20 s timeout; fail closed. `npm run test:worker-ai` 16/16 on real Worker (wrangler local D1) with stub provider; `test:ai-budget` 25/25. Files: `worker/limits.js`, `worker/ai-budget.js`, `worker/index.js`, `server.js` | Real production D1 not exercised. Money cap unset by default until owner approves (recommend $25/month). Prices are assumptions to verify. Still to do: versioned gateway, source-scope validation, structured errors, provider adapter (AI-02) |
| FND-03 | Annotation review allowlist, edition rights manifest | P0 | none | Denylist on `draft`; license report only | **Partially verified** | (1) Publication needs status reviewed + named reviewer + sign-off checksum matching the record + a matching human-signoff ledger event not later revoked (`publish-policy.mjs`; signoff writes `reviewedChecksum`, revoke deletes it): 27 tests. (2) Per-edition rights decisions (`rights-lib.mjs`, `build-rights-manifest.mjs`, `texts/rights-manifest.json`): unknown/none rights are withheld from dist with every pointer to them, unlicensed English stripped, NC allowed only under policy `allow-nc` (default, owner's current position), `IYUN_RIGHTS_POLICY=open` for strict; mixed merged Hebrew now records every source edition and license instead of the first. 28 unit tests; run on a 354-book Mishnah subset (1 Bartenura volume withheld: license unknown) | Full-library run and impact count pending (see TEST-RESULTS); Gemara `texts/daf` rights not yet in the manifest; derived pack list not yet filtered; overrides file `scripts/rights-overrides.json` needs owner-approved entries |
| FND-04 | Stable reference resolver | P1 | none | `daf-jump.js`, `book-cite.js`, `scripts/name-resolution.json`, `cite-test`, `test:jump` (268 checks per docs) | Partially verified | `ref-resolver.js` (exact/section/ambiguous/unavailable), `test:ref-resolver` 20/20. Wired into the site search (ambiguous readings listed); `test:ref-nav`; the reader jump box still uses daf-jump directly (daf-only by design) |
| FND-05 | Homepage / reading state | P1 | FND-01 | Blue redesign, Continue Learning, sefer stack, `home-test` | Partially verified | | A tour and keyboard checks were added, reduced motion and the acceptance list are still to check |

## Reader

| ID | Requirement | Pri | Deps | Existing | Status | Notes |
|---|---|---|---|---|---|---|
| RDR-01 | Responsive reader | P1 | | Vilna daf, phone single pane, panes/layout/overflow/print tests | Existing, unverified vs spec | Exact-line resume, edition memory to check |
| RDR-02 | Markup / punctuation / flowcharts | P1 | FND-03 | `markup.html`, `argument-cues.js`, reviewed-only gating, suggested-punctuation switch (#152) | Built, waits for a reviewer | See Appendix I block below |
| RDR-03 | Nikud / edition toggle (Dicta) | P1 | FND-03, rights | overlay in `gemara.js` | **Built, waits for a signed layer** | Berakhot re-run locally: 95.77% tolerant / 95.07% exact word alignment (plan 95.03% = exact metric); 2,670 of 2,902 unmatched carry abbreviation marks. Alignment is not vowel accuracy. See NIKUD-PILOT.md. Blocked on Dicta license version + reviewer sample; the display layer is built and draws nothing without a signed file |
| RDR-04 | Source search (NFKC, punctuation, index version) | P1 | FND-04 | `daf-search.js`, `search-list.js`, MiniSearch shards, `search-test` | Partially verified | normalizer v2 (NFKC, maqaf/paseq, abbreviation quotes), index records `normalizer`, stale detection; `test:search-normalize` 32/32. Full index rebuild + built-index tests pending full library |
| RDR-05 | Notes / collections / ink foundation | P1 | FND-01 | `notes.js`, `phrase-notes.js`, `sheet.js`, `write.js`, `item-merge.js`, `notes-sync.js` | Partially verified | Notes sync by item with versions, one access layer for all tools is not present |

## Learning

| ID | Pri | Deps | Existing | Status |
|---|---|---|---|---|
| LRN-01 Unified Chazarah (ts-fsrs adapter) | P1 | FND-01 | Gemara quiz boxes, `iyun.daf.quiz.v1` | Partially verified | `chazarah.js` (ts-fsrs 6.0.1 vendored + box fallback), `chazarah.html` linked from Reference; `test:chazarah` 46/46 + page test. Reader and book-reader card tools now save into Chazarah; legacy keys migrated once and no longer written; server merge with tombstones |
| LRN-02 Word Lab | P1 | FND-01, LRN-01 | `words.js`, lexicon shards | Partially verified | `wordlab.html`: per-entry sense saving (no automatic first-gloss), source link, notes, own wording beside dictionary text, search/filters, forward/reverse cards in Chazarah, common words; `test:wordlab`, `words-test` 28. Frequency lists from a rights-cleared corpus not built |
| LRN-03 Dikduk / Aramaic / Rashi-script trainer | P2 | | `verb-drill.js`, OSHB morph, `letters.html` | Existing, limited (Tanach only) |
| LRN-04 Progressive learning / Test Yourself | P2 | RDR-01 | none | Test Yourself partially built; Progressive learning not started | `selftest.html`: a test of 5 to 30 cards from the learner's own Chazarah cards (all, written, or saved words), weak cards first, the learner marks each answer, missed cards listed with a link to their place, results kept on this device (`iyun.tests.v1`), the review schedule is not touched; `test:selftest`, `test:selftest-ui`. Not built: tests from the text itself (needs reviewed questions), timed or mixed modes, Progressive learning steps |
| LRN-05 Build the Sugya / What Changed | P2 | reviewed markup | none | Blocked on reviewed argument maps (0 of 5,349 reviewed) |
| LRN-06 Kashyos & Terutzim / Chiddush Builder | P2 | RDR-05 | none | Partially built | `chiddush.html`: the learner's own question (kashya), up to 8 answers considered with sources (terutzim), own idea and what could be said against it, place checked with the shared reference resolver and linked only on an exact match, copy or download as text, kept on this device (`iyun.chiddush.v1`); the site writes and checks nothing; `test:chiddush`, `test:chiddush-ui`. Not built: linking to a sugya map, sharing with a teacher, Kashyos & Terutzim drill from reviewed material (needs reviewed argument maps, 0 reviewed) |
| LRN-07 Test prep / practice bechina | P2 | LRN-01 | none | Partially built | `bechina.html`: a test name and date, topics the learner names with how ready each feels, days left, percent ready and a plan that puts the least ready topics first and keeps the last day for a read through, copy as text, kept on this device (`iyun.bechina.v1`); the site writes no questions and sets no marks. The learner can also write their own questions with their own answers, practise a round (least known first, results kept as history), copy the questions and print them with the answers. Not built: a reviewed key and rubric supplied by the site (the learner's answers are their own, not checked); `test:bechina`, `test:bechina-ui` |
| LRN-08 Learn How to Learn | P2 | educators | none | Awaiting editorial approval (needs educator-authored lesson) |
| LRN-09 Learning plans / seder / siyum | P2 | LRN-01 | `progress.js`, `learning-cycles.js` | Partially built | `plans.html`: a tractate, start amud, pace and start day give today's portion, a finishing day and an ahead or behind read from the amudim marked learned, a catch up pace, Shabbat rest optional; plans kept on this device only (`iyun.plans.v1`, adopt or set aside like words); `test:plans` (unit), `test:plans-ui` (browser). Not built: seder or siyum groups, yom tov and fast days skipped, reminders, plans for books other than Bavli tractates |
| LRN-10 Daily Learning Hub | P2 | | `limud-yomi.html` since 2026-12-25; before it `daf-yomi.html`, now removed (today, coming days, catch up, reminders, cycles), `learning-cycles.js`, `jewish-calendar.js`, calendar snapshot, `cycles-test` 16, `calendar-test` 32, `dafyomi-test` 57, `calendar-snapshot-test` | Existing, partly verified | The saved calendar is one unbroken run for mishnah, yerushalmi and tanakh and daf yomi moves one daf a day in tractate order (checked). Gaps found: the saved Daf Yomi readings stop after 2027-06-07 (cycle 14 ends, 573 days of the saved range have none) and the page then says there is no entry, a verified source for the next cycle is needed. Not built, no verified schedule: Rambam (1 and 3 chapters), Chitas, Tehillim cycles. `tehillim.html`: today's reading of the monthly Tehillim division by the Hebrew day (the 29th joins the 30th in a short month, psalm 119 split at verse 96), any day can be looked at; the division table is from memory of the common printed one and must be confirmed by a person who knows it before it is called verified; `test:tehillim`, `test:tehillim-ui`. Rambam, Chitas and Tanya are not built: they need a schedule source that has been checked, and none is in the repository |
| LRN-11 Journal / knowledge map | P3 | RDR-05 | none | Partially built | `journal.html`: dated entries with a place, text and up to five own tags, search and tag filter, a days-in-a-row count, copy or download as text, kept on this device (`iyun.journal.v1`); the site writes nothing. An entry can link to a text found by exact reference, and a list of the texts written about (with counts) works as a first knowledge map, built only from links the learner made. Not built: a visual map, sharing; `test:journal`, `test:journal-ui` |

## Research

| ID | Pri | Deps | Existing | Status |
|---|---|---|---|---|
| RES-01 Related Sources / Mareh Mekomos | P1 | FND-04, rights | commentary index, reader-more-commentaries | Partially verified | `related.js` (CSV parse, typed edges, inverse/duplicate handling, unknown types), `scripts/build/build-related.mjs` (gated on `scripts/links-source.json`, nothing ships until approved), reader panel `related-panel.js`; `test:related` 24, `test:related-ui`. Only a hand-written fixture used; real Sefaria links data not imported (owner approval needed, repo and dataset card are both GPL-3.0, see LICENSING-RESEARCH.md) |
| RES-02 Mishnah Map (Bekiut) | P2 | FND-04, license | none | Not started; derived-data license unverified |
| RES-03 Concordance / Phrase Explorer / abbreviations | P2 | RDR-04 | `glossary.js` | Existing, limited |
| RES-04 Tanna/Amora Explorer | P3 | rights | none | Not started |
| RES-05 Sugya / Machlokes / Follow the Halacha | P3 | RES-01 | none | Not started |
| RES-06 Manuscript comparison | P3 | rights | `compare.html`, `comment-compare.js` | Partial, a pasted reading is compared word by word, no images or witness data |
| RES-07 Torah Atlas / measurements | P3 | | none | Not started |
| RES-08 Visual Sugya Lab | P3 | educators | none | Not started |

## Teaching, collaboration

| ID | Pri | Deps | Existing | Status |
|---|---|---|---|---|
| TCH-01 Shiur Builder | P2 | | sheets, `shiur.js`/rooms | Existing, limited; lesson planner added | `lesson.html`: an ordered lesson of source, note for the teacher, question and activity blocks with minutes, move up or down by keyboard, sources linked through the shared resolver only on an exact match, a student copy that leaves out notes, answers and times (tested for leaks), teacher view, make a copy to reuse, print and copy as text, kept on this device (`iyun.lessons.v1`); the teacher writes all text and the site copies no library text; `test:lesson`, `test:lesson-ui`. Not built: diagrams, audio cues, saving as a sheet or room, sharing with a class, source rights check on pasted text (the teacher names the edition) |
| TCH-02 Worksheet / test builder | P2 | LRN-07 | print CSS | Partially built | `worksheet.html`: the teacher writes written, multiple choice (2 to 5 options, one marked) and fill in the blank questions with an answer key, optional questions from their own Chazarah cards, problems listed before printing, a print view with name and date lines and the key on its own page (or left out), copy as text, kept on this device (`iyun.worksheets.v1`); the site writes no questions or answers and copies no library text; `test:worksheet`, `test:worksheet-ui`. Not built: sharing with a class, grading, questions drawn from reviewed sugya material, PDF export |
| TCH-03 Presentation / Teaching Board | P2 | | live pointer (`shiur-pointer.js`) | Presentation view and Teaching Board built, no live follow | `present.html`: the student copy of a lesson from the Shiur builder, one block at a time, text sizes up to 300%, full screen, keys (arrows, space, plus, minus, F), tap to mark a block, show everything; it reads only the student copy so teacher notes, answers and times cannot appear (tested), nothing sent, only the text size kept; `test:present-ui` at 1920 by 1080. Not built: live follow through a room, freehand drawing, connecting sources, SVG or PNG export, undo. `board.html`: a blank board with a pen, eraser, four colours, three thicknesses, short text labels the teacher types, undo, clear, save as picture and full screen, kept on this device (`iyun.board.v1`), no library text on it; `test:board`, `test:board-ui`. Texts can be pinned beside the board as reader links (`iyun.board.sources.v1`, not drawn on the picture). Not built: sources drawn on the board itself, live following by students (needs the room sync and an unauthorized-event test), stale session handling |
| TCH-04 Passage Questions | P2 | classrooms | shiur-room questions, closed classrooms behind flag | Existing, limited |
| TCH-05 Curriculum / dashboards | P3 | | classrooms, grades (flag off) | Existing, limited; lawyer review gate |
| COL-01 Human chavruta / chaburahs / live | P2 | | `chavruta.js`, `daf-live.js`, groups | Existing, unverified vs spec |
| COL-02 Collaborative notes / Studio | P3/P4 | RDR-05 | `sheet.js` block editor | Not started |
| COL-03 Chavruta matching | P4 | safety review | none | Blocked (not approved for release) |

## Media, offline, mobile

| ID | Pri | Existing | Status |
|---|---|---|---|
| MED-01 Audio Sync / Shiur Finder | P2 | `audio-sync.js`, `daf.media` | Partially verified, shiur matching and transcript follow were added, listening is gated |
| MED-02 Tikkun / pronunciation | P3 | none | Not started |
| MED-03 Recording / transcript | P3/P4 | `shiur-sync.js` | Partial, a transcript can be imported, no recording |
| MED-04 Scan a Sefer | P3 | none | Not started |
| MED-05 Personal sefarim / PDF | P3 | none | Not started |
| MED-06 Offline packages | P1/P3 | `offline-packs.js`, `sw.js`, `packs-test`, `precache-check` | Partially verified | pack list v2 has bytes+sha256; download verifies; `verify`/`repair` API; integrity tests 12/12. 'Check saved copy' button runs verify then repair in the reader pack control; `test:packs-ui` covers missing, damaged, interrupted and offline |

## AI

| ID | Pri | Deps | Status |
|---|---|---|---|
| AI-01 Sources Only / Reference Checker | P2 | FND-04 | Reference Checker built, Sources Only search covers Berakhot | `refcheck.html`: a typed place is resolved with the shared resolver (unclear, ambiguous and unavailable references are said plainly, nothing is guessed), the quoted words are compared word for word with that daf's Mishnah, Gemara, Rashi and Tosafot using the search normalizer (nikud and punctuation ignored), result exact, partial (run of words) or not found per part, other dapim holding the whole quote are listed, editions named, a fixed note that it compares words only and does not say the text supports the claim; no model, nothing leaves the device; `test:refcheck`, `test:refcheck-ui`. Not built: Yerushalmi and Tanach checks, other editions, semantic support, source excerpts listing |
| AI-02 Golem Understand/Research | P2 | FND-02, FND-04, RES-01, retrieval benchmark | Not started; `/api/ai` exists (single OpenAI call, now budgeted) |
| AI-03 Socratic chavruta / tutors | P3 | AI-02 | Not started |
| AI-04 Draft cards/tests/shiurim | P3 | AI-02, LRN-07, TCH-01 | Not started |
| AI-05 Translation coach / oral | P3 | AI-02, MED-03 | Not started |
| AI-06 Notes organizer / audio overview | P3 | AI-02 | Not started |
| AI-07 Semantic search / local inference | P3/P4 | RDR-04 | Not started |

## Operations

| ID | Pri | Existing | Status |
|---|---|---|---|
| OPS-01 Release validation / support | P0/P1 | CI (`ci.yml`, ~40 test scripts), deploy workflow, rollback notes in STATUS.md | In progress: baseline recorded in TEST-RESULTS.md; new regressions added in CI |
| OPS-02 Localization / accessibility | P2/P3 | `i18n.js`, axe `test:a11y`, `test:wcag`, `test:themes`, `test:motion` | Existing, unverified vs spec |
| OPS-03 Institutional adoption | P3/P4 | classrooms | Blocked (owner + legal approval) |
| OPS-04 Contributors / partner content | P2/P3 | CONTRIBUTING.md, review scripts | Partial, issue and pull request templates are there, no partner registry |

## Appendix I sub-tasks (extend RDR-02/03/04; display layers only, never rewrite source text)

| Sub-task | Status |
|---|---|
| Punctuation as independent display layer with original-word IDs, toggle-off restores edition | Partially existing: suggested-punctuation switch + `punctuation/` + `punctuation-align.mjs`, public build ships only `reviewed===true` (now strict). Berakhot data withheld until reviewed. Not re-evaluated |
| (pilot) Evaluation of Waxman / Talmud Punctuator A, A-Q, D-Q, Dicta, Rabbinic Chunker | Not started (needs model/data license check, local batch run, 30-daf sample) |
| Yerushalmi / Rashi / Tosafot / Mishnah evaluated separately from Bavli | Not started |
| Sentence/paragraph boundaries, abbreviation expansion, speaker ID, Shakla V'Tarya highlight, linked refs | Not started |
| Editorial review queue (alignment errors, sign-off, no auto-approval) | Gate done: annotations, punctuation and nikud need ed25519 signatures from two different registered reviewers (x08), source-text digest, ledger sign-off, revocation (`publish-policy.mjs`, `review-layer.mjs`, 41 tests). Reviewer UI/queue not built; no reviewers registered, nothing ships |


## FND-02 follow-up (2026-12-14)

Draft change: invalid provider usage no longer refunds a reservation, and unrepresentable configured money caps turn the helper off. 18 focused helper checks passed; SQLite and Worker CI pending. FND-02 remains partially verified. No change to AI availability, defaults or spending approval.


## FND-01 server sync boundary (2026-12-14)

Draft: both servers reject local-only and reserved cloud/stash keys on state writes and omit old rows with those keys from ordinary sync reads, preserving account export. 107 focused checks passed with synthetic stores and the actual handler code. Five regression checks added to test:api (two use the throwaway Node database). Full Node/Worker CI, quota transition behavior and actual two-tab checks remain pending. FND-01 stays partially verified.


## FND-03 review index (2026-12-14)

Draft: review progress and the queue use the same signed annotation gate as publication. A recorded but unsigned, stale or revoked approval remains in the draft count. Nine generator fixture checks passed with a test double for the signed gate; four real-signature assertions added to the existing publication policy suite. No actual reviewer or annotation changed. Full CI pending; public distribution metadata must still be checked against the filtered release.

## FND-01 in-flight sync (2026-12-14)

Reject state responses after the browser owner or session changes, including a progress write, initial pull and periodic pull. Clear sync snapshots when preparing an owner. Six new checks reproduce stale responses with a synthetic browser. Full CI pending. Quota failure, session transition UI and real-device checks remain open.

## FND-01 explicit account changes under quota (2026-12-14)

Stage private state before explicit sign-in, sign-up and sign-out; a failed storage copy stops the request rather than allowing another account to inherit the data. Retry after storage is freed. This does not solve an expired cookie or offline/cross-tab races during the transition. Full CI and real-browser checks pending.

## FND-05 guided tour (2026-12-14)

Draft: role choice, five homepage steps, six reader steps, back/next/skip/end, restart from settings, motion preference support, read-only demo with guards for progress and Gemara preferences. Browser tests cover homepage navigation. Full CI pending; tool explanations are guided highlights, not interactive exercises.

## FND-05 first-visit and practice follow-up (2026-12-14)

A device-local first-visit invitation is shown automatically without blocking the home page, dismissible or restartable. The actual reader waits for loading before its demo steps. Practice includes commentary tabs, dictionary, phrase navigation, temporary highlighting, real flowchart editor with in-memory storage, notes and an isolated Chazarah card. Reader preference, progress, pane and cloud sync guards preserve real study data. End-to-end phone walkthrough and storage assertions added; first CI failure was a home test selector typo, corrected here. Full CI pending.

## FND-05 audit follow-up

Prior Chromium home suite passed 45/45; full CI blocked by sepia welcome contrast. Explicit theme-resistant foreground, actual search/library/preview exercises, role-specific prompts, dictionary definition display, reader note input bridge and desktop traversal added. Full CI pending.

## FND-05 lookup and bookmark-test follow-up

CI 49333321998: sepia contrast passed; desktop tour passed. Mobile lookup timed out on a word without a definition. Select a real daf word with a built-in glossary entry and show its definition even without optional lexicon shards. Assert matching glossary text. Bookmark sync test now retries only navigation-destroyed execution contexts; existing add/remove assertions retained. Full CI pending.


Main reconciliation: preserved merged account transition fixes, history audit, test additions and tour-specific guards; fresh combined CI required.
