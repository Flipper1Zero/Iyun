# Research coverage and order of work

Baseline bf06a98. This is a source audit of the 87 historical capabilities in the December 28 research snapshot. Paths below are relative to `src/js`. A matching entry point establishes where to investigate. It does not establish acceptance, approval, production coverage or a passing end-to-end test. The two reader arrays have 14 entries each and share 13. The daf reader offers Rashi and Tosafot where the book reader offers related sources. The Tools and Reference pages link to 20 and 19 entries respectively. The same implementation can serve several capabilities.

## Order and risk review

1. Reconcile both historical inventories offline, retain negative findings and group repeated links. The seven research passes overlap. Record unverified claims as leads. Require separate evidence for code, dependency chain, weights, originals and derivatives. No new dependency or corpus import follows from this inventory.
2. Work from the existing resolver and normalizer. Test actual reader numbering, named commentary, missing editions, abbreviation marks, Unicode offsets, repeated phrases and adjacent entries. Show the edition, scope and evidence before interpreting a match. A chapter cannot verify a verse in a commentary. Keep language hypotheses separate from exact retrieval.
3. Add roles to the learner's existing passage tree and link to it from an exact daf. Keep old saves readable. Detect stale writes and preserve the open draft. Test keyboard navigation, mixed scripts, mobile width, undo and exports. Only a qualified reviewer may approve public markup, punctuation, question banks or dictionary additions. Retain FSRS, calendar skips and learner data.
4. Evaluate synthetic timing, transcript and wrong-source metrics separately from the frozen preview in Flipper1Zero/Iyun#327 and the matcher work in Flipper1Zero/Iyun#325. No recordings, ASR services or publication. Real evaluation depends on consent, recording and derivative rights, language and speaker labels and reviewed timestamps.
5. Require distinct edition and witness identifiers before collation. Separate observed differences from corrections. A typed relation needs traceable evidence and review. No authority scores. External links, scans and manuscripts remain held.
6. Reuse account isolation, opt-in progress and the conflict engine. Check stale edits, recovery, sign-out, access and data deletion. No new shared state or flag changes. Avoid the saved-board, Study Sets and library work already in review.
7. Start with read-only local source checks and abstention. Keep internet retrieval, providers and generated answers out until scope, licensing, privacy, latency, cost and reviewer evaluation gates are met. Never infer support for an assertion from matching words.
8. After the research work, review the separately supplied annotated UI archive against the then-current readers in a separate branch. Keep the archive and private identifiers outside this public repository.

Flipper1Zero/Iyun#335 and Flipper1Zero/Iyun#336 are in the baseline. Flipper1Zero/Iyun#338 owns expansion and production rights measurement. Do not change the catalog, corpus, reviewed records, holds or the 11,248 held source pairs here. Recheck shared service worker assets and regenerate fingerprints after integrating any concurrent changes. Roll back client changes together with their cache record, using a fresh cache version. Preserve saved data and avoid destructive migrations.

## Entry points at baseline

| ID | Capability | Module | Related suite | Observed scope or limit |
|---|---|---|---|---|
| 1 | Ask / Golem | `study-tools.js`, `book.js` | `browser/tools-test.mjs` | Local passage search and conditional account service. No verified answer pipeline. |
| 2 | Chipus | `study-tools.js`, `book.js` | `browser/search-test.mjs` | Daf and book search. Keep exact and approximate results distinct. |
| 3 | Writer | `study-tools.js`, `write.js` | `browser/write-test.mjs` | Reader writing and sheet editor. |
| 4 | Punctuation | `study-tools.js`, `book.js` | `browser/sync-merge-test.mjs` | Personal marks. No automatic source edits. |
| 5 | Markup | `annotation-data.js`, `study-tools.js` | `browser/unreviewed-channel-test.mjs` | Editorial layers use separate review gates. |
| 6 | Flowcharts | `personal-flow.js` | `browser/tools-test.mjs` | Personal trees and reader passage links. Roles missing. |
| 7 | Audio Sync | `shiur-sync.js`, `shiur-match.js` | `browser/shiur-sync-test.mjs` | Local player and alignment. Keep external listening disabled. |
| 8 | Rashi & Tosafos | `comment-compare.js`, `study-tools.js` | `browser/tools-test.mjs` | Opening words on the daf. No manuscript identity. |
| 9 | TouchQuiz | `study-tools.js`, `book.js` | `browser/chazarah-page-test.mjs` | Learner cards. No reviewed generated question bank. |
| 10 | Collections | `study-tools.js`, `book.js` | `browser/sync-merge-test.mjs` | Saved passage lists. |
| 11 | Chavruta | `chavruta.js` | `browser/smoke.mjs` | Private groups and discussion. |
| 12 | Media | `media-manager.js` | `browser/tools-test.mjs` | Links. No permission to ingest recordings. |
| 13 | Live | `daf-live.js`, `book.js` | `browser/smoke.mjs` | Follow a reading position. |
| 14 | Chaburahs | `chavruta.js` | `browser/smoke.mjs` | Group interface. Keep membership private. |
| 15 | Aramaic dictionary | `lexicon.js` | `browser/lexicon-test.mjs` | Jastrow lookup depends on shards. |
| 16 | Hebrew dictionary | `lexicon.js` | `browser/lexicon-test.mjs` | Dictionary coverage depends on the built edition. No general sense inference. |
| 17 | Word Lab | `wordlab-page.js`, `words.js` | `browser/wordlab-test.mjs` | Saved senses and cards. |
| 18 | Gemara glossary | `glossary.js` | `browser/glossary-quiz-test.mjs` | Existing entries only. |
| 19 | Glossary quizzes | `glossary-quiz.js` | `browser/glossary-quiz-test.mjs` | Practice on glossary entries. |
| 20 | Rashi script trainer | `letters.js` | `browser/letters-test.mjs` | Script recognition. |
| 21 | Dikduk trainer | `verb-drill.js` | `browser/verbs-test.mjs` | Limited exercises. |
| 22 | Binyanim trainer | `verb-page.js` | `browser/verbs-test.mjs` | Stem practice. |
| 23 | Root finder | `lexicon-roots.js` | `unit/lexicon-roots-test.mjs` | Candidate roots are guesses. |
| 24 | Biblical morphology | `oshb-card.js`, `oshb-align.js` | `unit/oshb-morph-test.mjs` | Tanakh data only. |
| 25 | Phrase translation | `gemara.js`, `book.js` | `browser/phrase-translation-test.mjs` | Availability and alignment vary by text. |
| 26 | Nikud | `text-layers.js` | `browser/layers-ui-test.mjs` | Coverage and review dependent. |
| 27 | Suggested punctuation | `text-layers.js` | `browser/punctuation-test.mjs` | Do not promote drafts. |
| 28 | Chazarah | `chazarah.js` | `browser/chazarah-page-test.mjs` | Existing scheduler and fallback. Preserve due dates. |
| 29 | Study Sets | `study-sets.js` | `browser/study-sets-test.mjs` | Separate stale-tab work in Flipper1Zero/Iyun#326. |
| 30 | Flashcards | `study-sets-page.js` | `browser/study-sets-test.mjs` | Cards mode. |
| 31 | Learn Mode | `study-sets-page.js` | `browser/study-sets-test.mjs` | Learn mode. |
| 32 | Test Mode | `study-sets-page.js` | `browser/study-sets-test.mjs` | Test mode. |
| 33 | Match Mode | `study-sets-page.js` | `browser/study-sets-test.mjs` | Match mode. |
| 34 | Test Yourself | `selftest.js` | `browser/selftest-ui-test.mjs` | Learner cards and self-marking. |
| 35 | Bechina Prep | `bechina-page.js` | `browser/bechina-ui-test.mjs` | Readiness and dates. |
| 36 | Practice Bechina | `bechina.js` | `browser/bechina-ui-test.mjs` | Own questions and answers. |
| 37 | Review History | `bechina.js`, `selftest.js`, `chazarah.js` | `browser/chazarah-page-test.mjs` | Per-question and test history. No unified review ledger established. |
| 38 | Notes | `notes.js`, `notes-sync.js` | `browser/notes-sync-ui-test.mjs` | Personal notes and conflict handling. |
| 39 | Phrase Notes | `phrase-notes.js` | `browser/pnotes-test.mjs` | Anchored notes. Re-segmentation risk. |
| 40 | Highlighter | `gemara.js`, `book.js` | `browser/sync-merge-test.mjs` | Reader selections and marks. |
| 41 | Bookmarks | `reader-keep-place.js`, `book.js` | `browser/reader-position-bookmarks-test.mjs` | Saved positions. |
| 42 | Source Sheet Builder | `write.js`, `sheet-draft.js` | `browser/write-test.mjs` | Compose a draft. |
| 43 | Source Sheet Publishing | `sheet.js`, `write.js` | `browser/smoke.mjs` | Explicit sharing. Keep private drafts separate. |
| 44 | Chiddush Builder | `chiddush-page.js` | `browser/chiddush-ui-test.mjs` | Place and answers, no direct chart handoff. |
| 45 | Learning Journal | `journal-page.js` | `browser/journal-ui-test.mjs` | Dated personal entries. |
| 46 | Personal Flowcharts | `flowchart-page.js`, `personal-flow.js` | `browser/flowchart-ui-test.mjs` | Device-local full-page editor. |
| 47 | Export Tools | `open-export.js` | `unit/open-export-test.mjs` | Formats depend on tool. |
| 48 | Global Torah Search | `daf-search.js`, `search-list.js` | `browser/search-test.mjs` | Index and library coverage dependent. |
| 49 | Reference Resolver | `ref-resolver.js` | `browser/ref-nav-test.mjs` | Edition checks for books. Incomplete aliases. |
| 50 | Compare Sefarim | `compare.js` | `browser/compare-test.mjs` | Two panes. No manuscript collation. |
| 51 | Reference Checker | `refcheck-page.js`, `refcheck.js` | `browser/refcheck-ui-test.mjs` | Comment boundaries and layer resolution need repair. |
| 52 | Mareh Mekomos | `related-panel.js` | `browser/related-ui-test.mjs` | Data approval required. |
| 53 | Mefarshim Explorer | `reader-more-commentaries.js` | `browser/layout-test.mjs` | Availability varies by work. |
| 54 | Masoret HaShas | `related.js` | `unit/related-test.mjs` | Link type supported. Coverage unverified. |
| 55 | Ein Mishpat Ner Mitzvah | `daf-ein-mishpat.js` | `browser/traditional-ein-mishpat-test.mjs` | Available margin files only. Acquisition belongs to Flipper1Zero/Iyun#338. |
| 56 | Gilyon HaShas | `daf-gilyon.js` | `browser/traditional-gilyon-test.mjs` | Available margin files only. |
| 57 | Citation Generator | `book-quote.js`, `share-daf.js` | `browser/audit-pages-test.mjs` | Reader links and source attribution. |
| 58 | Shiur Builder | `lesson-page.js` | `browser/lesson-ui-test.mjs` | Lesson composition. |
| 59 | Worksheet Builder | `worksheet-page.js` | `browser/worksheet-ui-test.mjs` | Printable material. |
| 60 | Test Builder | `worksheet.js` | `browser/worksheet-ui-test.mjs` | Learner or teacher content. |
| 61 | Answer Key Builder | `worksheet.js` | `browser/worksheet-ui-test.mjs` | Teacher-entered keys. |
| 62 | Teaching Board | `board-page.js` | `browser/board-ui-test.mjs` | Separate multi-board work in Flipper1Zero/Iyun#280. |
| 63 | Presentation Mode | `present-page.js` | `browser/present-ui-test.mjs` | Presentation view. |
| 64 | Classroom Management | `chavruta.js` | `browser/classroom-test.mjs` | Closed classes. No live access check. |
| 65 | Assignments | `shiur-room.js` | `browser/shiur-test.mjs` | Assignment UI. |
| 66 | Assignment Progress | `shiur-room.js` | `browser/shiur-test.mjs` | Opt-in progress only. |
| 67 | Passage Questions | `shiur-room.js` | `browser/shiur-test.mjs` | Private classroom queue. Sheet questions separately gated. |
| 68 | Teacher Announcements | `chavruta.js` | `integration/api-test.mjs` | Teacher posts. |
| 69 | Grading | `shiur-room.js` | `browser/classroom-test.mjs` | Grades flag off in checked configuration. |
| 70 | Co-teachers | `chavruta.js` | `browser/classroom-test.mjs` | Co-teacher flag off in checked configuration. |
| 71 | Live Shiur Pointer | `shiur-pointer.js` | `browser/shiur-test.mjs` | Follow controls. |
| 72 | Session Recaps | `shiur-room.js` | `browser/shiur-test.mjs` | Recap UI. |
| 73 | Learning Plans | `plans-page.js` | `browser/plans-ui-test.mjs` | Tractate plans. |
| 74 | Daily Learning Hub | `limud-yomi.js` | `browser/limud-yomi-test.mjs` | Daily programs depend on verified schedules. |
| 75 | Learning Progress | `progress.js` | `browser/progress-test.mjs` | Learned state separate from opens. |
| 76 | Catch-up Calculator | `plans.js` | `unit/plans-test.mjs` | Catch-up pace uses eligible days. |
| 77 | Siyum Planner | `plans.js` | `unit/plans-test.mjs` | Projected finish date. |
| 78 | Hebrew Calendar | `jewish-calendar.js` | `unit/calendar-test.mjs` | Region and holiday handling already present. |
| 79 | Recent Learning | `reading-progress.js` | `browser/progress-test.mjs` | Recent reading. |
| 80 | Offline Library | `offline-packs.js` | `browser/packs-ui-test.mjs` | Explicit downloads. Cold and warm caches differ. |
| 81 | Traditional Daf Layout | `gemara.js` | `browser/traditional-daf-layout-test.mjs` | Traditional layout. No scan coordinates. |
| 82 | Reading Mode | `reader-workspace.js` | `browser/panes-test.mjs` | Responsive controls. Real phone check pending. |
| 83 | Bilingual Text Viewer | `book.js` | `browser/section-pairing-test.mjs` | Edition-dependent translations. |
| 84 | Commentary Panes | `reader-panes.js` | `browser/panes-test.mjs` | Separate panes. |
| 85 | Reading Position | `reader-keep-place.js` | `browser/reader-place-test.mjs` | Restoration by reader. |
| 86 | Print Mode | `daf-print.js` | `browser/traditional-print-test.mjs` | Daf print layout. |
| 87 | Guided Learning Tour | `tour.js` | `browser/home-test.mjs` | Guided navigation. |

## Regression evidence and remaining limits

The suite column points to the closest check under `tests`. Run the named suite with the prerequisites in its header. An adjacent test is useful for regressions but cannot establish complete behavior. For example, the lexicon browser test uses fixtures, the morphology check tests parsing, and a graph type check cannot establish the truth of an edge. Tool availability in a menu does not demonstrate a complete learning session.

On the hosted run [52707583599](https://github.com/Flipper1Zero/Iyun/actions/runs/52707583599), all nine jobs passed on the TouchQuiz draft. Its browser jobs exercised reader navigation, both card paths, settings, focus, layout, private groups, local classroom accounts, source sheets, export, offline use and synchronization. That run tested one draft on the baseline. The projects below have separate review and integration gates.

- Flipper1Zero/Iyun#340 and Flipper1Zero/Iyun#353 cover exact source checks and typed link destinations. Relationship review remains independent of destination checks.
- Flipper1Zero/Iyun#341, Flipper1Zero/Iyun#344 and Flipper1Zero/Iyun#345 cover personal charts, saved word senses and private reading comparison. A supplied edition ID is a label, not a verified witness.
- Flipper1Zero/Iyun#342, Flipper1Zero/Iyun#349 and Flipper1Zero/Iyun#352 cover local review history, catch-up, reader passage retention and retrying missed questions. Existing due dates remain in charge.
- Flipper1Zero/Iyun#343 covers synthetic metrics. The reviewed timestamp corpus, consent and real end-to-end ASR evaluations are outstanding.
- Flipper1Zero/Iyun#346 and Flipper1Zero/Iyun#350 cover conflicting note decisions and moved phrases. Manual cross-device recovery and assistive technology trials remain release gates.
- Flipper1Zero/Iyun#347 searches literal evidence within one bundled tractate. Outside retrieval, models and qualified evaluation of conclusions remain out of scope for release.
- Flipper1Zero/Iyun#348 and Flipper1Zero/Iyun#351 cover sheet credit checks, abbreviation access and layer mismatch notices. Neither supplies new editorial content.

In a disposable checkout, apply only the intended changes, reconcile additions to the precache list and regenerate the version record. Run the combined suites again after each base change. A green individual draft does not establish a green combined release.

## Reconcile the saved research locally

Run `node scripts/research/report-register.mjs /path/to/report.md` with Node 24. Redirect standard output to a private file outside the checkout. This creates a fresh register, so keep any later human decisions in separate records. Never commit the original report or private working files. The tool uses Markdown links and headings only. It never visits the links or approves anything.

The local run on the snapshot's link index matched 1,534 unique GitHub rows in each appendix in different orders. The expanded groups are 151 deeper checks, 22 prior reviews, 222 initial candidates, 392 broad matches, 192 forks, 119 empty and 436 uncertain. Across all sections, 4,023 link occurrences became 2,197 URL and revision records, including other sites, directory and project references. All were held. These are neither install counts nor a current audit of upstream licenses. Historical measurements remain unverified.

GitHub repository names are case-insensitive. The same project at a full commit stays separate from an unpinned record. Original links and line numbers preserve path details and pass context. Other hosts retain their full URLs. No URL is inferred for a name without a link. An empty field means unknown. Before considering any reuse, check the actual revision, license text, holder and every relevant term independently, record test results and obtain the required permission and review. The register has no release or approval function.
