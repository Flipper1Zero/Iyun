# Feature matrix

The 87 capabilities of the 2026-12-28 research, checked in the code of main at `7f6988d3` on 2026-12-31. 65 work, 13 are partial and 9 are gated.

- Works: the code is there and a page reaches it. It is not a review of the Torah content, and nobody tested it on a real phone.
- Partial: a part a learner would expect is missing.
- Gated: built, and off until the named gate opens.

A machine made this list. `RESEARCH-COVERAGE.md` has the older baseline and the test suites, and `TASK-QUEUE.json` has the work that follows from it.

| ID | Capability | State | Where | Missing |
|---|---|---|---|---|
| 1 | Ask Leviathan | Gated | `worker/index.js:1465`, `src/js/study-tools.js:773` | Gate: OPENAI_API_KEY unset. No verified answer pipeline; search part works. |
| 2 | Chipus | Partial | `src/js/book.js:941`, `src/js/study-tools.js:724` | Book search compares raw text: unpointed Hebrew misses pointed words. Daf search normalizes. |
| 3 | Writer | Works | `src/js/study-tools.js:429`, `src/js/write.js:763` |  |
| 4 | Punctuation | Works | `src/js/study-tools.js:297`, `src/js/book.js:878` |  |
| 5 | Markup | Gated | `scripts/build/build-site.mjs:96`, `annotations/reviewers.json:2` | Gate: two reviewer signatures; no reviewers. Only drafts, labelled unreviewed; personal marking works. |
| 6 | Flowcharts | Works | `src/js/personal-flow.js:12,479` |  |
| 7 | Audio Sync | Gated | `src/js/shiur-sync.js:372`, `worker/index.js:1459` | Gate: LISTEN_ENABLED for automatic listening. Transcript import and hand cues work. |
| 8 | Rashi & Tosafos | Works | `src/js/study-tools.js:562`, `src/js/comment-compare.js:25` |  |
| 9 | TouchQuiz | Works | `src/js/study-tools.js:475`, `src/js/book.js:1006` |  |
| 10 | Collections | Partial | `src/js/study-tools.js:598,618`, `src/js/book.js:1092` | Only current daf/section listed; no remove, rename or all-collections view. |
| 11 | Chavruta | Partial | `src/js/cloud.js:1148`, `worker/index.js:1397` | Passage thread omits ref parameter, so messages older than newest 100 in group disappear. |
| 12 | Media | Works | `src/js/media-manager.js:14,143` |  |
| 13 | Live | Works | `src/js/daf-live.js:38`, `src/js/book.js:584`, `src/js/study-tools.js:843` |  |
| 14 | Chaburahs | Partial | `src/js/study-tools.js:890-898` | Local group stores passage index without daf; wrong passage elsewhere; no remove. Shared groups work. |
| 15 | Aramaic dictionary | Works | `.github/workflows/deploy.yml:55`, `src/js/lexicon.js:322` | - (Jastrow built at deploy; book reader only, daf card removed on owner request) |
| 16 | Hebrew dictionary | Partial | `.github/workflows/deploy.yml:57`, `src/js/lexicon.js:74` | Only Jastrow is built; no dedicated Biblical Hebrew dictionary (needs source choice). |
| 17 | Word Lab | Works | `src/js/wordlab-page.js:40,236` |  |
| 18 | Gemara glossary | Works | `src/js/glossary.js:4` |  |
| 19 | Glossary quizzes | Works | `src/js/glossary-quiz.js:61` |  |
| 20 | Rashi script trainer | Works | `src/js/letters.js:44` |  |
| 21 | Dikduk trainer | Partial | `src/js/verb-drill.js:25` | Verb stem/form recognition on Tanach only; no nouns, Aramaic or other grammar. |
| 22 | Binyanim trainer | Works | `src/js/verb-page.js:126`, `src/js/verb-drill.js:25` |  |
| 23 | Root finder | Works | `src/js/lexicon-roots.js:13`, `src/js/lexicon.js:81` | - (labelled guesses) |
| 24 | Biblical morphology | Works | `src/js/oshb-card.js:19`, `src/js/oshb-align.js:20` | - (Tanach only by design) |
| 25 | Phrase translation | Works | `src/js/gemara.js:1878`, `src/js/book.js:603` | - (edition dependent) |
| 26 | Nikud | Gated | `src/js/gemara.js:404-420`, `nikud/index.json:1` | Gate: signed vocalization layers; none shipped. Printed nikud toggle works where the text has it. |
| 27 | Suggested punctuation | Gated | `punctuation/berachot.json:1`, `scripts/build/build-site.mjs:195` | Gate: reviewed=false, needs signed review. |
| 28 | Chazarah | Partial | `src/js/progress.js:324`, `src/js/chazarah.js:450` | Deleted legacy card can return after another device migrates it and the two merge. |
| 29 | Study Sets | Works | `src/js/study-sets.js:4`, `src/js/study-sets-page.js:31` | - (device only) |
| 30 | Flashcards | Works | `src/js/study-sets-page.js:130` |  |
| 31 | Learn Mode | Works | `src/js/study-sets-page.js:209` |  |
| 32 | Test Mode | Works | `src/js/study-sets-page.js:266` |  |
| 33 | Match Mode | Works | `src/js/study-sets-page.js:366` |  |
| 34 | Test Yourself | Works | `src/js/selftest.js:10`, `src/js/selftest-page.js:1` |  |
| 35 | Bechina Prep | Works | `src/js/bechina-page.js:119` |  |
| 36 | Practice Bechina | Works | `src/js/bechina.js:148` |  |
| 37 | Review History | Works | `src/js/chazarah-page.js:37`, `src/js/bechina-page.js:99` | - (separate per tool; no unified ledger) |
| 38 | Notes | Works | `src/js/notes.js:493` |  |
| 39 | Phrase Notes | Works | `src/js/phrase-notes.js:1` |  |
| 40 | Highlighter | Works | `src/js/gemara.js:1438` |  |
| 41 | Bookmarks | Works | `src/js/gemara.js:2724`, `src/js/book.js:722` |  |
| 42 | Source Sheet Builder | Works | `src/js/write.js:1,763` |  |
| 43 | Source Sheet Publishing | Works | `src/js/notes.js:878`, `src/js/sheet.js:112` | - (needs server and account) |
| 44 | Chiddush Builder | Works | `src/js/chiddush-page.js:104,159` |  |
| 45 | Learning Journal | Works | `src/js/journal-page.js:194` | - (no restore; see 47) |
| 46 | Personal Flowcharts | Works | `src/js/flowchart-page.js:58`, `src/js/personal-flow.js:133` |  |
| 47 | Export Tools | Partial | `src/js/cloud.js:261`, `src/js/notes.js:425`, `src/js/lesson-page.js:269` | No backup/restore for device-only journal, lessons, worksheets, chiddushim, sets, plans, charts. |
| 48 | Global Torah Search | Partial | `scripts/build/build-search-index.mjs:21-36`, `src/js/site.js:1042` | Full text covers Bavli only; Tanach, Mishnah and other books are title search only. |
| 49 | Reference Resolver | Works | `src/js/ref-resolver.js:136` | - (alias list is finite) |
| 50 | Compare Sefarim | Works | `src/js/compare.js:27`, `src/js/compare.js:175` | - (pasted readings; no manuscript data) |
| 51 | Reference Checker | Works | `src/js/refcheck.js:95`, `src/js/refcheck-page.js:66` |  |
| 52 | Mareh Mekomos | Gated | `scripts/links-source.json:1`, `scripts/build/build-related.mjs:63` | Gate: links source approved=false; no data shipped. |
| 53 | Mefarshim Explorer | Works | `src/js/reader-more-commentaries.js:19`, `src/js/reader-extras.js:255` |  |
| 54 | Masoret HaShas | Gated | `src/js/related.js:166`, `scripts/links-source.json:1` | Gate: same unapproved links source. |
| 55 | Ein Mishpat Ner Mitzvah | Partial | `src/js/daf-ein-mishpat.js:26`, `margins/ein-mishpat` | 23 tractate files; other tractates and mismatched pages draw nothing (strict import). |
| 56 | Gilyon HaShas | Works | `src/js/daf-gilyon.js:18` | - (where library has the book) |
| 57 | Citation Generator | Works | `src/js/book-quote.js:25`, `src/js/share-daf.js:40` |  |
| 58 | Shiur Builder | Works | `src/js/lesson-page.js:277`, `src/js/lesson.js:117` |  |
| 59 | Worksheet Builder | Works | `src/js/worksheet-page.js:1` |  |
| 60 | Test Builder | Works | `src/js/worksheet.js:14` |  |
| 61 | Answer Key Builder | Works | `src/js/worksheet.js:115`, `src/js/worksheet-page.js:126` |  |
| 62 | Teaching Board | Works | `src/js/board-page.js:98,121` | - (one board; multi-board is separate pending work) |
| 63 | Presentation Mode | Works | `src/js/present-page.js:1` |  |
| 64 | Classroom Management | Works | `wrangler.jsonc:19`, `worker/index.js:933` | - (CLASSROOMS_ENABLED=1; account needed) |
| 65 | Assignments | Works | `src/js/shiur-room.js:364` |  |
| 66 | Assignment Progress | Works | `src/js/shiur-room.js:375` |  |
| 67 | Passage Questions | Works | `src/js/shiur-room.js:186`, `worker/index.js:744` | - (classroom queue; sheet questions gated by SHEET_QUESTIONS_ENABLED) |
| 68 | Teacher Announcements | Works | `src/js/chavruta.js:265,445` |  |
| 69 | Grading | Gated | `src/js/shiur-room.js:432`, `worker/index.js:1199` | Gate: GRADES_ENABLED off. |
| 70 | Co-teachers | Gated | `src/js/chavruta.js:309`, `worker/index.js:1322` | Gate: CO_TEACHERS_ENABLED off. |
| 71 | Live Shiur Pointer | Works | `src/js/shiur-pointer.js:35` |  |
| 72 | Session Recaps | Works | `src/js/shiur-room.js:464` |  |
| 73 | Learning Plans | Works | `src/js/plans-page.js:1`, `src/js/plans.js:65` | - (Bavli tractates only) |
| 74 | Daily Learning Hub | Partial | `src/js/limud-yomi.js:212`, `docs/implementation/TODO.md:12` | Daf Yomi calendar ends 2027-06-07; needs source or owner-approved rule. |
| 75 | Learning Progress | Partial | `src/js/progress.js:9`, `src/js/book.js:543` | Learned marks exist only for Bavli amudim; book chapters record visits only. |
| 76 | Catch-up Calculator | Works | `src/js/plans.js:136` |  |
| 77 | Siyum Planner | Works | `src/js/plans.js:1` |  |
| 78 | Hebrew Calendar | Works | `src/js/jewish-calendar.js:47` |  |
| 79 | Recent Learning | Works | `src/js/site.js:88,80` |  |
| 80 | Offline Library | Partial | `scripts/build/build-pack-list.mjs:35-45`, `src/js/daf-loader.js:383` | Explicit downloads only for Bavli tractates; other books cached only after opening. |
| 81 | Traditional Daf Layout | Works | `src/js/gemara.js:772` | - (opt-in) |
| 82 | Reading Mode | Works | `src/js/reader-workspace.js:1`, `src/js/reader-panes.js:1` | - (real phone check pending) |
| 83 | Bilingual Text Viewer | Works | `src/js/book.js:603` | - (edition dependent) |
| 84 | Commentary Panes | Works | `src/js/reader-panes.js:1` |  |
| 85 | Reading Position | Works | `src/js/reader-keep-place.js:136` |  |
| 86 | Print Mode | Works | `src/js/daf-print.js:147` |  |
| 87 | Guided Learning Tour | Works | `src/js/tour.js:8,183` |  |
