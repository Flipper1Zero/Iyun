# Katz-student benchmark: findings and ranked backlog

Benchmark only: the Mercava audit was used to find gaps, nothing was copied from it, and unverified Mercava features (Katz Lessons, activation-gated Golem) are not requirements.
Status words follow docs/STATUS.md. Nothing here is human verified or production deployed. No real-device testing was possible (headless Chromium only).

## Verified this round (Auto-tested + Browser-tested at 390px phone and 1280px desktop)

| Area            | Result                                                                                                                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Citation search | "Berachos 46a", "Berakhot 46a", "Brachot 46a", "ברכות מו ע״א" all offer the same daf first; Hebrew tractate alone offers the tractate; other Brachot books stay listed. `scripts/cite-test.mjs`                     |
| Navigation      | direct links (any spelling), reload, 45b → 46a → 46b, Back/Forward, out-of-range daf, bad Mishnah/Yerushalmi/Tanach refs all give clear states; native numbering kept                                               |
| Phone reading   | single column default, Gemara/Rashi/Tosafot/All switch, place kept per pane; daf layout and desktop unchanged                                                                                                       |
| Help in context | word tap → Jastrow card; failed dictionary request now says "could not be loaded" instead of a false "No dictionary entry"; phrase strip labels match selection                                                     |
| Private notes   | fixed: on phones the Phrase note / Notes buttons were off-screen; the markup bar is now two rows. Note save → refresh → underline back → Notes list returns to the passage (`scripts/pnotes-test.mjs`, phone block) |
| Golem panel     | copy is clean and says AI questions are off on this site; passage search works                                                                                                                                      |

## Confirmed but not fixed (need a decision or access)

1. **Production has no dictionary.** `texts/` is gitignored and `deploy.yml` never runs `build-lexicon`, which needs a 2.7 GB Sefaria dump plus a license check (docs/DICTIONARY.md). Word taps in production show "no dictionary". Needs an owner decision on where the built shards live.
2. **Live site is stale (v7).** Deploy needs CLOUDFLARE_API_TOKEN / ACCOUNT_ID; none available here.
3. **Draft markup ships in the public build** (`annotations/*.json`, status `draft`). Each daf shows a persistent "Draft · not reviewed" badge, but the text is still served. Whether drafts should be withheld from public builds is a policy call; not changed.
4. **Scroll position resets to the top on reload** (pane is remembered, place is not). The Notes list is the current way back to a noted phrase.

## The audit's own P0/P1/P2 table versus Iyun

| Priority   | Audit asks for                                             | Iyun now                                                                                                                                |
| ---------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| P0 Find    | alias-tolerant search, stable links                        | done and browser-tested; no class fallback (no classes yet)                                                                             |
| P0 Read    | print-like + reflow views; return to the exact prior range | views done; return to place after reload done (PR #33); keyboard route works (phrase stepping, `d`, `j`, `/`); magnification not tested |
| P0 Trust   | edition and capability indicators                          | mostly missing; only the per-daf Draft / AI-checked / Reviewed badge                                                                    |
| P1 Keep    | private anchored notes, Recents, bookmarks                 | notes work incl. phone and refresh; Recents done (local only); duplicate and failure states not tested                                  |
| P1 Compare | commentary without losing place; layer legend              | pane switching keeps place; no parallel pane; legend untested                                                                           |
| P1 Class   | assignable link, invite-only class                         | not started; needs a second authorized test account and legal review                                                                    |
| P2 Extend  | outline, synced shiur, editor                              | not started on purpose                                                                                                                  |

Not verified from the audit: shared link highlights its passage; markup colors also carry a label or symbol; a visible "Go to text" field inside the reader.

## Persona test findings (2026-12-08)

Three Haiku agents used a local build as a student on a phone, a rebbe with a class, and an adult learner with a chavrusa. Their reports are model output; the bugs below were re-checked by hand before fixing. Feature ideas are their suggestions, not verified demand.

### Fixed (PRs #70-#72)

Assignment status counted the teacher as a student; a duplicate `classNote` id; hard-to-read invite codes; the daf header's gear (Control Center: theme, text size, offline save) was hidden everywhere, so offline save was unreachable; doubled close button in search boxes; jump box always suggested Shabbat; wrong "Sheet button" copy.

### English search (built as far as the data allows)

Only Hebrew finds text across the Talmud, because the Bavli files hold no English (the English strip exists for a few tractates). Real English search needs English text for every daf, which does not exist here and is not invented. What is built: a list of about 50 well known names and terms (shema, shabbat, tefillin, Rabbi Akiva, ...) in common English spellings, each mapped to its plain Hebrew word, so typing one searches the Hebrew and says what was searched. Any other English query says the text is Hebrew and suggests a known word.

### Built from the persona findings (2026-12-08)

1. Any-daf learning streak, next to the Daf Yomi cycle streak (PR #74).
2. One-tap catch-up for the last 14 days, with a confirming second tap (#74).
3. English search: a glossary of about 50 well known words searched as Hebrew (#77); real English search needs English text that does not exist here.
4. Teacher written replies to student questions (migration 0006).
5. CSV download of shared assignment progress, listing only students who chose to share.
6. Live follow on the daf reader (`daf-live.js`, in the Control Center), same group and modes as the book reader.
7. Study cards: review all cards from every daf with spaced repetition (1, 2, 4, 8, 16 days).
8. Printable handout: no phone-layout arrows or pane tabs printed on an A4 page.
9. Siyum card on the Daf Yomi page: days to Niddah 73a, and how many amudim this device has marked.
10. Reminders as a downloadable calendar file (no push, no email).

Learning cycles: Mishnah, Yerushalmi, Tanakh, Nach and Amud Yomi are built. Audio and licensed explanations are not added. "Who has not done the assignment" is unchanged by decision (students opt in).

### Decisions made by the assistant on the owner's behalf (2026-12-08, the owner said "you decide")

- **Who has not done the assignment:** no change. Students keep choosing whether to share progress; the lawyer reviewed that design and a roster of non-sharers would change it. The teacher still sees "N of M students shared", and can post to the class to ask.
- **Age gate:** sign-up now requires ticking "I am 13 or older, or my teacher set this up for me with my school's or a parent's permission", matching the published terms. The server and Worker refuse sign-up without it. The statement is not stored with the account.
- **Reminders:** no push and no email (no new paid service, no new data held). Instead a downloadable calendar file with a daily repeating event, which the learner's own calendar app turns into a reminder.
- **Audio and licensed explanations:** not added. Nothing here can be offered without a license check, and the project does not host audio. Revisit when a source with a clear license is chosen.

### Decisions made by the assistant on the owner's behalf (2026-12-08, the owner said "you decide")

- **Who has not done the assignment:** no change. Students keep choosing whether to share progress; the lawyer reviewed that design and a roster of non-sharers would change it. The teacher still sees "N of M students shared", and can post to the class to ask.
- **Age gate:** sign-up now requires ticking "I am 13 or older, or my teacher set this up for me with my school's or a parent's permission", matching the published terms. The server and Worker refuse sign-up without it. The statement is not stored with the account.
- **Reminders:** no push and no email (no new paid service, no new data held). Instead a downloadable calendar file with a daily repeating event, which the learner's own calendar app turns into a reminder.
- **Audio and licensed explanations:** not added. Nothing here can be offered without a license check, and the project does not host audio. Revisit when a source with a clear license is chosen.

### Needs an owner decision first

- "Who has not done the assignment": today students opt in to share progress, and the lawyer reviewed that design. Showing non-sharers changes the privacy model.
- Age gate at sign-up: the policy says 13 but sign-up asks nothing.
- Audio shiurim and Steinsaltz-style explanations (licensing).
- Catch-up and streak wording on the Daf Yomi page (English wording the learner found discouraging).

## Plan (rewritten 2026-12-08, after the persona-test features)

Legend: **You** = needs the owner; **People** = a Hebrew editor, reviewers or students; **Me** = the assistant can do it alone; effort S, M or L.

### Phase 1: go live (You, then Me)

1. **You:** add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as repository secrets (or give them through the secure credential form).
2. **You:** confirm `ADMIN_KEY` is a Worker secret, and tell me any plain Worker variables set in the Cloudflare dashboard (the `vars` block in `wrangler.jsonc` may replace them).
3. **You:** run the Deploy workflow. The first run downloads about 2.7 GB for the dictionary.
4. **Me, if it fails:** read the log and fix the workflow.

### Phase 2: check it live (Me)

1. Walk the live site: dictionary cards, no draft markup, security headers and gzip, privacy and terms classroom text, age statement at sign-up, contact form, Hebrew compare page, Control Center gear on a phone, Live follow with two accounts.
2. Run the suites that support a base URL against the live host, plus `verify-library.mjs --base`.
3. Fix what the live site shows. Record **Production deployed** in STATUS.md only for what was checked live.

### Phase 3: people (People)

1. Review dapim so markup can ship: ChatGPT checks, then a named person signs off with `npm run annotation...`. Start with Berakhot (PR #1). Until then the live site shows no argument markup.
2. A Hebrew editor's pass: the `compare.*` strings in `i18n.js`, the classroom text on the privacy and terms pages.
3. A student trial with real students on real phones; a screen-reader and magnification pass on the new features (Live follow, study cards, Control Center gear, print).

### Phase 4: close the gaps in what is built (Me) — status

Done (2026-12-08): contact messages can ping a webhook (`CONTACT_WEBHOOK_URL`, a Slack, Discord or ntfy address; it sends the kind only, never the text or reply address; unset means no ping); teachers can edit or remove a reply and students see a New marker; print views for info pages, sheets and the group page; study cards from two devices are joined on sync instead of the last device winning; the Live chip names who is being followed; a plain group member sees the questions and assignments folded away; kinder catch-up wording; unread chat markers already existed (room badge and tab title).

Still open:

1. Test Live follow on the live Worker (after deploy).
2. Dictionary: verb forms to roots **built** (below); still open: a license check for the other Sefaria dictionaries (M).
3. Right-to-left on the reader toolbars: **built** (top bar, quick settings and control center read right to left in the Hebrew interface; the daf and book text keep their own direction; `test:layout` checks both readers at phone and desktop width, no overflow). Not changed on purpose: the previous and next chevrons in the book reader's section bar are not mirrored. Needs the Hebrew editor to confirm the wording and the arrow direction.

### Phase 5: unbuilt features and ideas

Corrected 2026-12-08: two items listed here as blocked were not. The owner pointed at the data already in reach, and it was: the build data has English translations for all 5,224 dapim (Gemara strip, English Rashi, English Tosafot where it exists), and Sefaria's open calendar API (already used for Daf Yomi) publishes Daily Mishnah, Yerushalmi Yomi and Tanakh Yomi. Both are built now (see "Built" below).

Built:

- **English search across the whole Talmud** (`texts/search-en`, built by `npm run build:search` together with the Hebrew index): every word must appear, any order; "quotes" for an exact phrase; credits the editions (mostly the William Davidson Edition, CC BY-NC, plus Daf Shevui and a Sefaria community translation, CC0). Home search sends English letters here unless the query is a known Hebrew-spelling word (those still search the Hebrew), and a query that is one word naming a book stays with the book list.
- **Mishnah Yomi, Yerushalmi Yomi and Tanakh Yomi** from Sefaria's calendar, on the Daf Yomi page: today and the next three days, each linked to the reader (Mishnah and Tanakh at the chapter; the Yerushalmi at the tractate, since its sections are folios and no chapter-to-folio mapping exists here). The calendar window is now 2026-2028 and is regenerated into `scripts/calendar-snapshot.json`.
- **Nach Yomi and Amud Yomi (Dirshu)**, also on the Daf Yomi page: both are plain arithmetic (a start date, an order and counts), so they are worked out in `learning-cycles.js` for any day instead of read from a calendar file. The numbers come from the BSD 2-Clause @hebcal/learning package (the earlier note that it was GPL was wrong: its LICENSE file says BSD-2-Clause; the notice is kept in the source and on the about page). `scripts/cycles-test.mjs` checks the package's own documented examples (8 April 2024 is I Samuel 23 and Shabbat 27a) and both cycle edges. The cycle includes Shekalim, Kinnim and Midot, which this site has no Bavli text for, so those days show as text without a link.
- **Jewish calendar on the Daf Yomi page** (zmanim excluded): the Hebrew date, holidays, fasts (moved when they fall on Shabbat), Rosh Chodesh and the Omer count, worked out in `jewish-calendar.js` from the browser's built-in Hebrew calendar. Diaspora dates, day runs from midnight. `scripts/calendar-test.mjs` checks 32 dates (Rosh Hashanah, Chanukah, Purim in a leap year, the shifted fasts of 2024 and 2025, the Omer from day 1 to 49). Zmanim are built separately (see the next entry).
- **Sheet dedication and class-only sheets**: a sheet can carry a short dedication (200 characters, shown at the top) and be limited to one class the author is in. A class-only sheet opens only for its author, members of that class and the admin (signed-out visitors get 401, other people 403). If the class is deleted the sheet does not turn public; it stays with its author. Migration `0007_sheet_class_dedication.sql` (no foreign key on purpose), Node server and Worker both pass the API suite, smoke covers the notes form and the viewer. Needs the lawyer's look together with the other classroom features because it shares student-adjacent content inside a class.
- **Questions from readers to a sheet's author (ask a teacher outside a group)**: built, **off unless the site sets `SHEET_QUESTIONS_ENABLED=1`** (Worker var or Node env; `/api/status` reports `sheetQuestions`). Per sheet the author opts in with a checkbox; only signed-in readers can ask (500 characters, 5 questions an hour, at most 3 unanswered per reader per sheet), a reader sees only their own thread, the author sees all questions with the asker's name and answers on the sheet page, either side can delete a question. Questions on class-only sheets are limited to class members. Migration `0008_sheet_questions.sql`. The data export lists the questions a user asked, and deleting an account or a sheet removes them. Tests: API suite (Node 124, Worker 120) and smoke. **Not switched on in the live deployment**: it lets strangers write to a teacher, so it needs the lawyer's review (minors, harassment, moderation) before the flag is set. There is no report or block button for questions yet; that is the first thing to add if it is switched on.
- **Bookmark sync**: bookmarks (daf reader and book reader) are still plain lists, so the readers and the notes export did not change. Next to them `iyun.bm.state.v1` keeps the last add or remove of each bookmark with its time; the servers (Node and Worker, through `progress.js`) merge that record item by item, the later action wins and a tie removes, and `cloud.js` rebuilds both lists from it after each sync. So a removal on one device sticks, an add on another is not lost, and bookmarks from before the record existed are kept in their order. Tests: 5 unit checks, 2 real two-browser checks in `test:progress`, 2 API checks on both servers. Recents are not synced by design (they are per device).
- **Co-teachers and a roster for closed classrooms**: built, **off unless the site sets `CO_TEACHERS_ENABLED=1`**. The owner makes a member a co-teacher (post, see all questions and shared progress, answer, set assignments, remove students; cannot rename, delete, rotate the code or change roles), teachers see join dates and download a roster CSV without email addresses. Migration `0009_co_teachers.sql`. Tests: API suite (Node 144, Worker 140), classroom browser test 16. Details and the permission table are in `docs/CLASSROOMS.md`. **Grades are not built on purpose** (assessment data about minors; needs its own legal design). Not switched on live; goes to the lawyer with the other classroom features.
- **Zmanim (halachic times) on the Daf Yomi page**: `zmanim.js` works out dawn, misheyakir, sunrise, the last times for Shema and the morning Amidah (Gra and Magen Avraham), midday, mincha gedola and ketana, plag, candle lighting (Fridays), sunset and nightfall (8.5° and Rabbeinu Tam) from the NOAA solar equations, in the browser, with no network and no data file. Every row names its opinion; deadlines round down and starts round up. The place comes from a list of 55 cities or typed coordinates and a time zone; it is kept in this browser only and is left out of the account sync (`iyun.zmanim.place`). There is deliberately no "use my location" button, because the site's Permissions-Policy blocks geolocation and loosening that was not worth it. Checked against published sunrise and sunset times for New York, London, Sydney and Honolulu (within two minutes), with ordering and polar-summer rules (`test:zmanim`, 150 checks), plus 10 checks on the page. Calculated for convenience, not a ruling; the page says so. Not done: elevation, per-community candle-lighting minutes, and zmanim for Hebrew-date-dependent days such as the eve of a yom tov.
- **Dictionary: verb forms to roots**: `lexicon-roots.js` lists the spellings a prefix, an ending, a verb's future letter, a nifal or hitpael letter, or a vowel letter could hide, best first (fewer changes first, three-letter before two-letter). `lexicon.js` takes up to three that are real Jastrow headwords, shows the first two entries of each, and says plainly that they are guesses and may not be the right word. An exact headword still wins and nothing is shown that is not in the dictionary, so a wrong candidate can only appear where the card used to say "no entry". One tap fetches at most six letter files it does not have yet. **Measured, not guaranteed**: on 64 conjugated forms I chose (the answers known in advance), 5 were exact headwords; of the other 59 the right root was shown first for 37 (63%) and among the three shown for 52 (88%). The old prefix-dropping guess was right for none of those 59 and mostly landed on stray two-letter headwords (for example שמעו gave עו). That is a small hand-picked sample, not an accuracy figure for all text; hollow and irregular verbs (הביאו, ילכו) are the weak spot. 70 rule checks (`test:lexicon-roots`, CI) and 2 card checks with the made-up fixture dictionary in `test:lexicon`.
- **Grades for closed classrooms**: built, **off unless the site sets `GRADES_ENABLED=1`**. A teacher records a short grade and comment per student per assignment; only the teachers and that one student can see it; no rankings, totals or averages anywhere; deleted when the student leaves, the assignment or class goes, or either account is deleted; included in the student's export. Migration `0010_grades.sql`. Tests: API suite (Node 157, Worker 153) and 3 classroom browser checks. Details in `docs/CLASSROOMS.md`, policy wording in `docs/POLICY-DRAFTS.md`. The public privacy page was **not** changed because the feature is off and its wording belongs to the lawyer's review. Not switched on live.
- **Audio and licensed explanations**: what can be done honestly is done, and the rest is blocked on rights, not code. Done: the Daf Yomi page links out to DafYomi.org for today's audio (checked 2026-12-09: the site lists each day's daf with Play and Download links), labeled as an outside site with its own terms, opened with `noopener noreferrer`, and named on the privacy page. **Not built, and why**: Iyun does not host or copy anyone's recordings, and there is no per-daf audio link because none could be verified; explanations from commercial works (ArtScroll Schottenstein, Steinsaltz in print and on apps) are under copyright and need a licence from the publisher, which is the owner's to ask for, so nothing from them is shown or imitated. The explanations that are already in are the openly licensed ones (the William Davidson English translation with its explanatory text, Rashi and Tosafot where the dataset has an open English translation), each credited on the page. If a publisher or a teacher grants rights, the cheapest path is a `Listen` link per daf from a list the owner supplies, or teacher-uploaded audio with a rights statement and a report button, which needs storage and moderation and so goes to the lawyer first.
- **Accessibility: text spacing and focus not obscured (WCAG 2.2 AA 1.4.12 and 2.4.11)**: new `scripts/wcag-test.mjs` (`test:wcag`, in CI) applies the spacing a reader may force (line height 1.5, letter spacing 0.12em, word spacing 0.16em, paragraph spacing 2em) to six pages at phone and desktop width and checks nothing scrolls sideways or is cut off, then tabs through each page and checks no focused control is completely covered by a floating bar. It found a real problem on the daf reader: the footer links (About, Privacy, Terms, Review) and the floating Golem button sat behind the translation strip, the review chip and the markup bar, so a keyboard user (and a mouse user at the end of the page) could not see them. Fixed with room above the floating bars and scroll padding, so they stay visible when focused. Test scripts also now take a free port from the operating system (`scripts/free-port.mjs`) instead of a random one from a short range.
- **The readers keep your place when the window changes shape**: `reader-keep-place.js` remembers the first word below the top bar while you scroll and, after a resize or a phone being turned sideways and back, scrolls so that word is back on screen (or higher up if the window got shorter). Before, the page stayed at the same scroll offset, the layout reflowed, and on the daf reader the word being read was off screen after turning the phone (checked by running the same probe with and without the script). Two checks in `test:layout`, one per reader. Learners of other apps repeatedly complain about losing their place on rotation.
- **Review counter (chazarah) and a quiet "worth a second look" list**: in the daf reader's Progress block a learned amud gets an "I went over this again today" button and a plain count ("Gone over again 2 times, last on ...", with a line that only the learner sees it); tapping it again the same day takes it back. The days are stored in the tractate's progress record as `reviews` (one day per entry, the newest twelve per amud, only present when there is one, so old records keep their shape) and are joined from two devices by union, on the client, the Node server and the Worker, since all three use `progress.js`. The Daf Yomi page lists up to five dapim learned a week or more ago and never gone over again, oldest first, as a suggestion that can be switched off (`iyun.review.suggest`). Asked for by learners of other apps (a review counter, turning things off); nothing is shown to teachers or groups. Limits: taking a review back on one device does not remove it from another that already synced it (union merge); the review list is not part of the flashcards. 14 unit and browser checks in `test:progress`, 6 on the Daf Yomi page, 1 API check.
- **A page for learning Rashi script (`letters.html`)**: every Hebrew letter (22 and 5 final forms) in print (Frank Ruhl Libre) and in Rashi script (Noto Rashi Hebrew, both SIL OFL and already shipped with their licenses) side by side in an accessible table, a line to practice on (the first line of Mishnah Berakhot) that can be checked in print, a link to Berakhot 2a, and a link from the About page. Beginners name Rashi script among the first barriers to a Gemara page (Hidabroot, the Koren starter pack). Layout checks: 27 rows, the same letter in both columns, both fonts actually loaded, no sideways scroll on a phone; axe and overflow tests cover the page. Not done: a reading drill that quizzes letters, and a toggle to show Rashi in print letters inside the reader (many learners ask for it, and it needs the commentary text re-rendered, not a font swap, so it is its own piece of work).
- **Offline copy note**: once a tractate is saved for offline, the Offline block says plainly that a browser can clear saved files when the device runs low on space and that Safari on iPhone and iPad may clear them after about a week without use, and to save it again if a copy goes missing (WebKit's storage policy; whether an installed home-screen app is exempt is disputed, so the wording says "may"). The site already asks the browser to keep the storage. One check in `test:packs`.
- **My words (a beginner's notebook)**: the dictionary card has a "Save to my words" button (once per headword and tapped form; the card then says "In my words"), and the Notes page lists the saved words, newest first, with how each was seen and the start of its meaning, a Remove button on each, and a CSV download whose cells cannot run as spreadsheet formulas. Kept in this browser only (`iyun.words.v1`, up to 500, left out of the account sync like the zmanim place), and the page says so. The JSON notes export includes the list. Beginners are repeatedly advised to keep a notebook of the Aramaic words that keep coming back. 15 unit checks (`test:words`, CI), 2 card checks in `test:lexicon`, 5 Notes-page checks in `test:layout`. Not done: syncing the list between devices (it would need the deletion handling the bookmarks got), importing it back, and a drill that quizzes the words.
- **Sheet templates (hevruta worksheet, shiur outline)**: on the Notes page, "Start from a template" adds study prompts as text blocks to the source-sheet draft: eight for a hevruta worksheet (before you read, first read, translate, the question, the answer or proof, challenge, summary, for next time) and six for a teacher's shiur outline. They are prompts to write under, not claims about any text, so the author fills in every answer; an empty title is set, an existing one is kept, a template is refused when the sheet has no room for it, and the draft keeps them across a reload. Teachers asked for hevruta sheets that scaffold a pair through a page and for a way to close a sugya with a check (Lookstein's block method). 5 checks in `test:layout`. Not done: templates written with a teacher, one per kind of sugya.
- **Deploy gap closed:** the Deploy workflow did not run `build:search` or `build:packs`, so a deploy would have had no cross-tractate search and no offline downloads. It does now.

Still not built, with the real reason:

- **Audio shiurim and Steinsaltz-style explanations:** licensing decision.
- **Classroom depth** (per-student or per-group assignments, co-teachers, roster import, grades and attendance): not a data problem; each changes what is stored about students and needs the owner's lawyer first.
- **"Who has not done it" list:** decided against for now (students opt in).
- **Smaller ideas:** ask a teacher outside a group, bookmark and recents sync, dedications and yahrzeit learning, a zmanim, chagim and omer calendar, private class-only source sheets.

### Always on (Me)

Keep STATUS.md current after each merged round; keep CI green; no AI-checked work labeled human-reviewed; no new paid services; nothing shipped to the public repo that should not be there.
