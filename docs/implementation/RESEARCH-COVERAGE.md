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

| ID | Capability | Module | Observed scope or limit |
|---|---|---|---|
| 1 | Ask / Golem | `study-tools.js`, `book.js` | Local passage search and conditional account service. No verified answer pipeline. |
| 2 | Chipus | `study-tools.js`, `book.js` | Daf and book search. Keep exact and approximate results distinct. |
| 3 | Writer | `study-tools.js`, `write.js` | Reader writing and sheet editor. |
| 4 | Punctuation | `study-tools.js`, `book.js` | Personal marks. No automatic source edits. |
| 5 | Markup | `annotation-data.js`, `study-tools.js` | Editorial layers use separate review gates. |
| 6 | Flowcharts | `personal-flow.js` | Personal trees and reader passage links. Roles missing. |
| 7 | Audio Sync | `shiur-sync.js`, `shiur-match.js` | Local player and alignment. Keep external listening disabled. |
| 8 | Rashi & Tosafos | `comment-compare.js`, `study-tools.js` | Opening words on the daf. No manuscript identity. |
| 9 | TouchQuiz | `study-tools.js`, `book.js` | Learner cards. No reviewed generated question bank. |
| 10 | Collections | `study-tools.js`, `book.js` | Saved passage lists. |
| 11 | Chavruta | `chavruta.js` | Private groups and discussion. |
| 12 | Media | `media-manager.js` | Links. No permission to ingest recordings. |
| 13 | Live | `daf-live.js`, `book.js` | Follow a reading position. |
| 14 | Chaburahs | `chavruta.js` | Group interface. Keep membership private. |
| 15 | Aramaic dictionary | `lexicon.js` | Jastrow lookup depends on shards. |
| 16 | Hebrew dictionary | `lexicon.js` | Dictionary coverage depends on the built edition. No general sense inference. |
| 17 | Word Lab | `wordlab-page.js`, `words.js` | Saved senses and cards. |
| 18 | Gemara glossary | `glossary.js` | Existing entries only. |
| 19 | Glossary quizzes | `glossary-quiz.js` | Practice on glossary entries. |
| 20 | Rashi script trainer | `letters.js` | Script recognition. |
| 21 | Dikduk trainer | `verb-drill.js` | Limited exercises. |
| 22 | Binyanim trainer | `verb-page.js` | Stem practice. |
| 23 | Root finder | `lexicon-roots.js` | Candidate roots are guesses. |
| 24 | Biblical morphology | `oshb-card.js`, `oshb-align.js` | Tanakh data only. |
| 25 | Phrase translation | `gemara.js`, `book.js` | Availability and alignment vary by text. |
| 26 | Nikud | `text-layers.js` | Coverage and review dependent. |
| 27 | Suggested punctuation | `text-layers.js` | Do not promote drafts. |
| 28 | Chazarah | `chazarah.js` | Existing scheduler and fallback. Preserve due dates. |
| 29 | Study Sets | `study-sets.js` | Separate stale-tab work in Flipper1Zero/Iyun#326. |
| 30 | Flashcards | `study-sets-page.js` | Cards mode. |
| 31 | Learn Mode | `study-sets-page.js` | Learn mode. |
| 32 | Test Mode | `study-sets-page.js` | Test mode. |
| 33 | Match Mode | `study-sets-page.js` | Match mode. |
| 34 | Test Yourself | `selftest.js` | Learner cards and self-marking. |
| 35 | Bechina Prep | `bechina-page.js` | Readiness and dates. |
| 36 | Practice Bechina | `bechina.js` | Own questions and answers. |
| 37 | Review History | `bechina.js`, `selftest.js`, `chazarah.js` | Per-question and test history. No unified review ledger established. |
| 38 | Notes | `notes.js`, `notes-sync.js` | Personal notes and conflict handling. |
| 39 | Phrase Notes | `phrase-notes.js` | Anchored notes. Re-segmentation risk. |
| 40 | Highlighter | `gemara.js`, `book.js` | Reader selections and marks. |
| 41 | Bookmarks | `reader-keep-place.js`, `book.js` | Saved positions. |
| 42 | Source Sheet Builder | `write.js`, `sheet-draft.js` | Compose a draft. |
| 43 | Source Sheet Publishing | `sheet.js`, `write.js` | Explicit sharing. Keep private drafts separate. |
| 44 | Chiddush Builder | `chiddush-page.js` | Place and answers, no direct chart handoff. |
| 45 | Learning Journal | `journal-page.js` | Dated personal entries. |
| 46 | Personal Flowcharts | `flowchart-page.js`, `personal-flow.js` | Device-local full-page editor. |
| 47 | Export Tools | `open-export.js` | Formats depend on tool. |
| 48 | Global Torah Search | `daf-search.js`, `search-list.js` | Index and library coverage dependent. |
| 49 | Reference Resolver | `ref-resolver.js` | Edition checks for books. Incomplete aliases. |
| 50 | Compare Sefarim | `compare.js` | Two panes. No manuscript collation. |
| 51 | Reference Checker | `refcheck-page.js`, `refcheck.js` | Comment boundaries and layer resolution need repair. |
| 52 | Mareh Mekomos | `related-panel.js` | Data approval required. |
| 53 | Mefarshim Explorer | `reader-more-commentaries.js` | Availability varies by work. |
| 54 | Masoret HaShas | `related.js` | Link type supported. Coverage unverified. |
| 55 | Ein Mishpat Ner Mitzvah | `daf-ein-mishpat.js` | Available margin files only. Acquisition belongs to Flipper1Zero/Iyun#338. |
| 56 | Gilyon HaShas | `daf-gilyon.js` | Available margin files only. |
| 57 | Citation Generator | `book-quote.js`, `share-daf.js` | Reader links and source attribution. |
| 58 | Shiur Builder | `lesson-page.js` | Lesson composition. |
| 59 | Worksheet Builder | `worksheet-page.js` | Printable material. |
| 60 | Test Builder | `worksheet.js` | Learner or teacher content. |
| 61 | Answer Key Builder | `worksheet.js` | Teacher-entered keys. |
| 62 | Teaching Board | `board-page.js` | Separate multi-board work in Flipper1Zero/Iyun#280. |
| 63 | Presentation Mode | `present-page.js` | Presentation view. |
| 64 | Classroom Management | `chavruta.js` | Closed classes. No live access check. |
| 65 | Assignments | `shiur-room.js` | Assignment UI. |
| 66 | Assignment Progress | `shiur-room.js` | Opt-in progress only. |
| 67 | Passage Questions | `shiur-room.js` | Private classroom queue. Sheet questions separately gated. |
| 68 | Teacher Announcements | `chavruta.js` | Teacher posts. |
| 69 | Grading | `shiur-room.js` | Grades flag off in checked configuration. |
| 70 | Co-teachers | `chavruta.js` | Co-teacher flag off in checked configuration. |
| 71 | Live Shiur Pointer | `shiur-pointer.js` | Follow controls. |
| 72 | Session Recaps | `shiur-room.js` | Recap UI. |
| 73 | Learning Plans | `plans-page.js` | Tractate plans. |
| 74 | Daily Learning Hub | `limud-yomi.js` | Daily programs depend on verified schedules. |
| 75 | Learning Progress | `progress.js` | Learned state separate from opens. |
| 76 | Catch-up Calculator | `plans.js` | Catch-up pace uses eligible days. |
| 77 | Siyum Planner | `plans.js` | Projected finish date. |
| 78 | Hebrew Calendar | `jewish-calendar.js` | Region and holiday handling already present. |
| 79 | Recent Learning | `reading-progress.js` | Recent reading. |
| 80 | Offline Library | `offline-packs.js` | Explicit downloads. Cold and warm caches differ. |
| 81 | Traditional Daf Layout | `gemara.js` | Traditional layout. No scan coordinates. |
| 82 | Reading Mode | `reader-workspace.js` | Responsive controls. Real phone check pending. |
| 83 | Bilingual Text Viewer | `book.js` | Edition-dependent translations. |
| 84 | Commentary Panes | `reader-panes.js` | Separate panes. |
| 85 | Reading Position | `reader-keep-place.js` | Restoration by reader. |
| 86 | Print Mode | `daf-print.js` | Daf print layout. |
| 87 | Guided Learning Tour | `tour.js` | Guided navigation. |

## Reconcile the saved research locally

Run `node scripts/research/report-register.mjs /path/to/report.md` with Node 24. Redirect standard output to a private file outside the checkout. This creates a fresh register, so keep any later human decisions in separate records. Never commit the original report or private working files. The tool uses Markdown links and headings only. It never visits the links or approves anything.

The local run on the snapshot's link index matched 1,534 unique GitHub rows in each appendix in different orders. The expanded groups are 151 deeper checks, 22 prior reviews, 222 initial candidates, 392 broad matches, 192 forks, 119 empty and 436 uncertain. Across all sections, 4,023 link occurrences became 2,197 URL and revision records, including other sites, directory and project references. All were held. These are neither install counts nor a current audit of upstream licenses. Historical measurements remain unverified.

GitHub repository names are case-insensitive. The same project at a full commit stays separate from an unpinned record. Original links and line numbers preserve path details and pass context. Other hosts retain their full URLs. No URL is inferred for a name without a link. An empty field means unknown. Before considering any reuse, check the actual revision, license text, holder and every relevant term independently, record test results and obtain the required permission and review. The register has no release or approval function.
