# Expansion ledger

Where the work after the 30 December release stands: the library, the daf margins, Golem and shiur processing. Read this first when picking the work up again, then check the branch heads named here against GitHub. Update it with every checkpoint. It records drafts, not releases.

## Rules that hold for every row

- Each piece starts from current main on its own `claude/` branch and is a draft. Merging, deploying, flags, real recordings, spending and closing drafts need the owner.
- A text ships only from an exact edition with a license the build accepts. Unknown or mixed editions are held, not guessed.
- Nothing is called reviewed unless a person reviewed it.
- Other branches (`library/`, `codex/`, `freebuff/`) are read, never pushed to.

## Baseline

Live and main: `0fc8facc`, the merge of #366, deployed 2026-12-31 with run 53054677471 after the owner approved it. Release `9b4850ca9234`, service worker v529, 10,252 files. Before it: `7f6988d3`.

- The rights manifest ships 2,410 records, 147 books and Tamid's daf texts are withheld and one English text. The library lists 2,374 titles, 2,125 before.
- Checked on the live site: every title file answers, flags as before with the AI off, the upload route is closed, the pages at desktop and phone width, offline reading, and the opening words of eight commentaries on their lines.
- Not done: nobody who knows the texts has looked at the new books or the placed comments, and no real phone was used.

Faults marked below as live were on `7f6988d3` and this release fixes them. New work starts from this main, "in #366" below means merged and live.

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
| Bavli margins: Masoret HaShas, Torah Or, the Bach's and the Gra's glosses | No source | The Sefaria export has none for the Bavli, and a web search on 2026-12-31 found none with a license. Its Mesorat HaShas is on the minor tractates only, already in the library. Haggahot Ya'avetz has an unknown license | Another licensed edition |
| Glosses on the Rif (Bach, Chavot Yair, MeAlfas Yashan) and the Gra on Yerushalmi Zeraim | #381 at `381ad7f8`, in #366 | 77 books, Public Domain in every file. The glosses are shown for a page, only some have a marked line. A second agent found two faults, both fixed | Owner review |
| Lieberman's Tosefta with two sets of notes | #382 at `129603c2`, on top of #381, in #366 | 96 books, CC-BY in every file. 13,579 of 13,662 opening words are in their halacha. A second agent found 32 chapters of notes set some halachot off, fixed. The production build has 2,410 books and 10,230 files | Owner review. Tosefta Kifshutah and the Variants are held, the build would lose footnotes and the manuscripts' letters |
| Golem, model on the same computer | #362 at `321aed31`, in #366, off by default | 9 of 9 passed. 77 checks with a stand-in, no real model asked | Owner review. A page later |
| Numbered comments beside the right line, Magen Avraham and Mishnah Berurah in the panel | #384 at `d892be54`, in #366 | 27 commentaries placed by the marks in the export. 6,858 of 8,383 of the Sma's opening words are in the line they stand beside, 533 before. **The live site has the Yachin and the Boaz on wrong lines.** 29 unit and 11 browser checks pass locally. A second agent found five faults in two rounds, all fixed. The production build has no Mishnah Berurah, its license is not settled | Owner review. The comments on Seder HaGet are not done |
| Talmud commentaries on their own daf | #385 at `6336349f`, on top of #384, in #366 | **The live daf reader offers the Rosh on Shevuot and the Korban Netanel on three tractates by daf, though they follow chapters and simanim.** In the book reader the Ritva, the Rashba and others stood on wrong lines. 38 unit and 15 browser checks pass locally, 112 of the layout and 45 of the build before the last fix. A second agent found three faults, all fixed | Owner review. The Rosh is not matched to dapim |
| The same for all 37 tractates | #383 at `5eaf3992`, in #366, off by default | 340 checks with a stand-in, no real model asked | Owner review |
| The assistant is called Leviathan | #380 at `6c13aa52`, in #366. The owner decided the name | 9 of 9 passed. A second agent found no faults. Routes, storage keys, settings and file names keep the old word | Owner review |
| Shiur player, made-up sample only | #365 at `6e9aa9c2`, in #366, off by default | 9 of 9 passed. The sample's word keys match a full build. [Evaluation](SHIUR-EVALUATION.md) | Owner review. Upload, queue and storage wait for permission, consent and review rules |
| All drafts #360 to #385 joined | #366. The owner asked for #380 to #385 to be joined on 2026-12-31 | 2,410 books and 10,230 files in the production build. The suites of each draft pass on the joined branch. Joining showed that 43 volumes of glosses on the Rif would have gone back beside single lines, fixed there and now tested | Deployed. A look by someone who knows the texts and a real phone. The single drafts are still open, the owner decides about closing them |
| Golem evaluation | #368 at `686d4816`, in #366 | 9 of 9 passed. No real model measured | A model on a tester's computer |
| Study sets kept at sign-in | #369 at `ffaa8dd3`, in #366 | 9 of 9 passed. **The live site loses sets made signed out** | Owner review |
| Research registry and task queue | #370, in #366 | 9 of 9 passed at `c09ea78e`, only the queue changed since. 2,188 candidates, each with a disposition | Owner review |
| Study backup | #371 at `d2367677`, in #366 | 9 of 9 passed | Owner review |
| Search without nikud | #372 at `a0b5d375`, in #366 | A second agent found no faults. Invisible characters inside a word are left out since. 9 of 9 passed before that at `849b067c`. **The live site drops the maqaf with Nikud off** | Owner review |
| Group passages and discussion | #373 at `cab01d38`, in #366 | A second agent found faults, all fixed. 9 of 9 passed | Owner review |
| Collections list | #374 at `49b25126`, in #366 | A second agent found faults, all fixed. 9 of 9 passed | Owner review |
| Deleted old cards, account deletion told to groups | #375 at `ea2ebe36`, in #366 | A second agent found one rare case, accepted: an old card deleted, then made again by hand, can go once more when a second device moves its old copy. 9 of 9 passed | Owner review |
| Chumash and Mishnah offline | #376, in #366 | A second agent found that a page saved before a release could be shown after it, fixed. 9 of 9 passed | Owner review. Safari and a real phone not checked |
| Copies set aside at sign-in | #377 at `66118b0b`, on top of #369, in #366 | A second agent found that a set open in another tab could save over the copy, fixed. 105 account and 15 browser checks pass locally, 9 of 9 hosted | Owner review |
| Learned chapters | #378 at `973e8db5`, on top of #376, in #366 | A second agent found no fault in it. 7 unit and 13 browser checks pass locally, 9 of 9 hosted. **The live site can set the pages of Brachot to 9** when Mishnah Brachot loads late, fixed here | Owner review |
| Search in Tanach and Mishnah | #379 at `6d380937`, in #366 | A second agent found two faults, both fixed: an invisible character hid ירושלם and לא תרצח, and a lost connection lost matches. 22 unit, 20 browser and 91 Talmud search checks pass locally, 9 of 9 hosted | Owner review. English translations not done |
| Strokes of two tabs, saved copies offline, words by keyboard | #386, merged as `cba01e8a` | A second agent found four faults, all fixed. 9 of 9 hosted | Not deployed |
| Shach, Taz, Beit Shmuel and Chelkat Mechokek | #387, merged as `0e9e7736` | 15,077 of 15,080 comments of five books stand at their marks. 9 of 9 hosted | Not deployed. No human text review |
| 17 more commentaries on the Shulchan Aruch | #388, draft | A second agent compared the Hebrew with the source editions word for word | Owner review. Some could still be placed by line, Q-40 |
| Drawings inside the editions | #389, draft, on #388 | A second agent matched 601 of 601 picture tags and found four faults, all fixed | Owner review. 104 drawings are not in the files |

The conflicts between these drafts are resolved in #366. #364 and #363 both change the margin importer.

## Library drafts compared on 2026-12-31

| Draft | Hosted checks | Against main and #338 |
| --- | --- | --- |
| #338 at `1e11aa31` | 9 of 9 passed | The widest one. Adds seven pinned titles, the commentary rights fix and the gap lists |
| #334 at `364d88d8` | `unit` and `build` failed | Its other titles are in #338. Chafetz Chaim and Chayyei Adam are not |
| #331 at `0bab0c92` | 9 of 9 passed | Same titles in large part. Abudarham and Abarbanel on Torah are already in main's catalog. Only Beit Yosef is missing there, it needs several editions |
| #337 at `51f566ed` | `library` and `build` failed | Nearly all already in main. Missing there: Beit Yosef, and the Taz, Shach and Chokhmat Shlomo on Choshen Mishpat |
