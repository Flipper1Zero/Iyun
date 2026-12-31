# Expansion ledger

Where the work after the 30 December release stands: the library, the daf margins, Golem and shiur processing. Read this first when picking the work up again, then check the branch heads named here against GitHub. Update it with every checkpoint. It records drafts, not releases.

## Rules that hold for every row

- Each piece starts from current main on its own `claude/` branch and is a draft. Merging, deploying, flags, real recordings, spending and closing drafts need the owner.
- A text ships only from an exact edition with a license the build accepts. Unknown or mixed editions are held, not guessed.
- Nothing is called reviewed unless a person reviewed it.
- Other branches (`library/`, `codex/`, `freebuff/`) are read, never pushed to.

## Baseline

Main `7f6988d3`, live 2026-12-31. Local build: 2,161 books shipped, 217 withheld, one English text withheld. Ein Mishpat covers 23 tractates.

## Work

| Item | State | Evidence | Next step |
| --- | --- | --- | --- |
| Live status and backlog | #360, this draft | 9 of 9 passed at `d8fa57ac`, [status](../STATUS.md) | Owner review |
| Licenses lost to shortened edition names | #361 at `83798e7b`, in #366 | 9 of 9 passed. 31 books come back, 2,192 ship | Owner review |
| Ready library work of #338 and held books from exact editions | #363 at `1f58dadf`, in #366 | 9 of 9 passed. 22 more books than main, 2,183 ship | Owner review |
| Radak on Nach, 23 books | #367 at `7a742ac6`, in #366. The owner cleared the license | 9 of 9 passed. The words match the site, one letter in Isaiah apart. 2,184 books ship from this branch | Owner review |
| Other held books, 147 | Held | No whole license found in the export or on the site | Ask the publisher or find another edition |
| Ein Mishpat, 23 tractates we have | #364, all rebuilt, in #366 | 17,657 notes on 2,974 of 3,518 pages, before 4,436 on 1,226. 9 of 9 passed at `ae2bc931`. **Wrong on the live site now:** Eruvin 75b and Pesachim 76b. These two and Pesachim 69a, Shabbat 109b and Shevuot 27b are held | Owner review |
| Ein Mishpat, 14 tractates | No source | Wikisource has none for Arakhin and none on three sampled pages of twelve others. Nedarim has notes without letters in the text | Another licensed edition |
| Rashi, Rashbam and Tosafot gaps | Tosafot checked in 20 tractates, nothing missing | A page without Tosafot has none in Wikisource either, or its comment runs over from a neighbouring page and is stored there. On 2026-12-31 Wikisource answered 429 to the rest | Ask again later, a few pages at a time: the pages without Tosafot in Sotah, Horayot, Zevachim, Chullin, Bekhorot, Arakhin, Temurah, Keritot and Nedarim, Rashi on Makkot 24b, Zevachim 51b and 71a, and Tamid |
| Masoret HaShas, Torah Or, Hagahos HaBach and HaGra | Not started | | Find a licensed source |
| Golem, model on the same computer | #362 at `321aed31`, in #366, off by default | 9 of 9 passed. 77 checks with a stand-in, no real model asked | Owner review. A page and more tractates later |
| Shiur player, made-up sample only | #365 at `6e9aa9c2`, in #366, off by default | 9 of 9 passed. The sample's word keys match a full build. [Evaluation](SHIUR-EVALUATION.md) | Owner review. Upload, queue and storage wait for permission, consent and review rules |
| All drafts #361 to #379 joined, with the ledger and the registry | #366 | The new suites and a production build pass locally: 2,237 books, 10,057 files. A second agent checked the joining of the study drafts, no faults. The hosted checks run on the head of the pull request | Owner review |
| Golem evaluation | #368 at `686d4816`, in #366 | 9 of 9 passed. No real model measured | A model on a tester's computer |
| Study sets kept at sign-in | #369 at `ffaa8dd3`, in #366 | 9 of 9 passed. **The live site loses sets made signed out** | Owner review |
| Research registry and task queue | #370, in #366 | 9 of 9 passed at `c09ea78e`, only the queue changed since. 2,188 candidates, each with a disposition | Owner review |
| Study backup | #371 at `d2367677`, in #366 | 9 of 9 passed | Owner review |
| Search without nikud | #372 at `a0b5d375`, in #366 | A second agent found no faults. Invisible characters inside a word are left out since. 9 of 9 passed before that at `849b067c`. **The live site drops the maqaf with Nikud off** | Owner review |
| Group passages and discussion | #373 at `cab01d38`, in #366 | A second agent found faults, all fixed. Hosted checks running | Owner review |
| Collections list | #374 at `49b25126`, in #366 | A second agent found faults, all fixed. Hosted checks running | Owner review |
| Deleted old cards, account deletion told to groups | #375 at `ea2ebe36`, in #366 | A second agent found one rare case, accepted: an old card deleted, then made again by hand, can go once more when a second device moves its old copy. Hosted checks running | Owner review |
| Chumash and Mishnah offline | #376, in #366 | A second agent found that a page saved before a release could be shown after it, fixed. Hosted checks running | Owner review. Safari and a real phone not checked |
| Copies set aside at sign-in | #377 at `66118b0b`, on top of #369, in #366 | A second agent found that a set open in another tab could save over the copy, fixed. 105 account and 15 browser checks pass locally | Owner review |
| Learned chapters | #378 at `973e8db5`, on top of #376, in #366 | A second agent found no fault in it. 7 unit and 13 browser checks pass locally. **The live site can set the pages of Brachot to 9** when Mishnah Brachot loads late, fixed here | Owner review |
| Search in Tanach and Mishnah | #379 at `f0dbcf47`, in #366 | A second agent found two faults, both fixed: an invisible character hid ירושלם and לא תרצח, and a lost connection lost matches. 22 unit, 20 browser and 91 Talmud search checks pass locally | Owner review. English translations not done |

The conflicts between these drafts are resolved in #366. #364 and #363 both change the margin importer.

## Library drafts compared on 2026-12-31

| Draft | Hosted checks | Against main and #338 |
| --- | --- | --- |
| #338 at `1e11aa31` | 9 of 9 passed | The widest one. Adds seven pinned titles, the commentary rights fix and the gap lists |
| #334 at `364d88d8` | `unit` and `build` failed | Its other titles are in #338. Chafetz Chaim and Chayyei Adam are not |
| #331 at `0bab0c92` | 9 of 9 passed | Same titles in large part. Abudarham and Abarbanel on Torah are already in main's catalog. Only Beit Yosef is missing there, it needs several editions |
| #337 at `51f566ed` | `library` and `build` failed | Nearly all already in main. Missing there: Beit Yosef, and the Taz, Shach and Chokhmat Shlomo on Choshen Mishpat |
