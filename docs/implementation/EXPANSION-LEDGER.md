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
| Radak on Nach, 23 books | Evidence written, nothing changed. The words match the site, one letter in Isaiah apart | [Licensing](LICENSING-UNKNOWN-EDITIONS.md) | **Owner decides** |
| Other held books, 147 | Held | No whole license found in the export or on the site | Ask the publisher or find another edition |
| Ein Mishpat, 23 tractates we have | #364 at `96c35719`, eleven of 23 rebuilt | 9 of 9 passed at `32b608f7`. Every earlier link is the same except five wrong ones on Eruvin 75b (**wrong on the live site now**) and four notes with a question mark | Run `import-wikisource-margins.mjs` for each other tractate (the page cache is in the worktree, not in git), compare with main, commit |
| Ein Mishpat, 14 tractates | Same importer and branch | None yet | After the 23 |
| Rashi, Rashbam and Tosafot gaps | 184 pages listed as candidates in #338 | In the first four tractates checked against Hebrew Wikisource, 10 of 12 pages without Tosafot have none there either, and on two the last comment runs over from the page before | Check the other tractates the same way, then list the real gaps |
| Masoret HaShas, Torah Or, Hagahos HaBach and HaGra | Not started | | Find a licensed source |
| Golem, model on the same computer | #362 at `321aed31`, in #366, off by default | 9 of 9 passed. 77 checks with a stand-in, no real model asked | Owner review. A page and more tractates later |
| Shiur player, made-up sample only | #365 at `6e9aa9c2`, in #366, off by default | 9 of 9 passed. The sample's word keys match a full build. [Evaluation](SHIUR-EVALUATION.md) | Owner review. Upload, queue and storage wait for permission, consent and review rules |
| All of the above joined | #366 at `ec21d75a` | 2,214 books ship, library built from this branch | Hosted checks, then add #364 when it is finished |

The conflicts between these drafts are resolved in #366. #364 and #363 both change the margin importer.

## Library drafts compared on 2026-12-31

| Draft | Hosted checks | Against main and #338 |
| --- | --- | --- |
| #338 at `1e11aa31` | 9 of 9 passed | The widest one. Adds seven pinned titles, the commentary rights fix and the gap lists |
| #334 at `364d88d8` | `unit` and `build` failed | Its other titles are in #338. Chafetz Chaim and Chayyei Adam are not |
| #331 at `0bab0c92` | 9 of 9 passed | Same titles in large part. Abudarham and Abarbanel on Torah are already in main's catalog. Only Beit Yosef is missing there, it needs several editions |
| #337 at `51f566ed` | `library` and `build` failed | Nearly all already in main. Missing there: Beit Yosef, and the Taz, Shach and Chokhmat Shlomo on Choshen Mishpat |
