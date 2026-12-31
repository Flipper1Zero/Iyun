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
| Licenses lost to shortened edition names | #361 at `83798e7b` | 31 books come back, 2,192 ship. Eleven opened in the reader | Hosted checks, owner review |
| Ready library work of #338 and held books from exact editions | #363 at `1f58dadf` | 22 more books than main, 2,183 ship. Library built from empty, all 22 opened | Hosted checks, owner review |
| Radak on Nach, 23 books | Evidence written, nothing changed. The words match the site, one letter in Isaiah apart | [Licensing](LICENSING-UNKNOWN-EDITIONS.md) | **Owner decides** |
| Other held books, 147 | Held | No whole license found in the export or on the site | Ask the publisher or find another edition |
| Ein Mishpat, 23 tractates we have | #364 at `32b608f7`, two of 23 rebuilt | Berakhot 151 notes to 667, Bava Batra 299 to 1,893, Bava Metzia 217 to 1,737 (local, not pushed yet). Six notes with the typist's question mark are held | Run `import-wikisource-margins.mjs` for each other tractate (the page cache is in the worktree, not in git), compare with main, commit |
| Ein Mishpat, 14 tractates | Same importer and branch | None yet | After the 23 |
| Rashi, Rashbam and Tosafot gaps | 184 pages listed as candidates in #338 | Coverage artifact 18176933149 | Sort real gaps from pages that have none in print |
| Masoret HaShas, Torah Or, Hagahos HaBach and HaGra | Not started | | Find a licensed source |
| Golem, model on the same computer | #362 at `321aed31`, off by default | 77 checks with a stand-in, no real model asked | Hosted checks. A page and more tractates later |
| Shiur player, made-up sample only | #365 at `6e9aa9c2`, off by default | #327 joined with main, sources link to the daf. The sample's word keys match a full build. [Evaluation](SHIUR-EVALUATION.md) | Hosted checks. Upload, queue and storage wait for permission, consent and review rules |

#361 and #363 both change `scripts/build/build-texts.mjs` and `docs/BACKLOG.md`. #363 and the Ein Mishpat branch both change the margin importer. Expect small conflicts when they are joined.

## Library drafts compared on 2026-12-31

| Draft | Hosted checks | Against main and #338 |
| --- | --- | --- |
| #338 at `1e11aa31` | 9 of 9 passed | The widest one. Adds seven pinned titles, the commentary rights fix and the gap lists |
| #334 at `364d88d8` | `unit` and `build` failed | Its other titles are in #338. Chafetz Chaim and Chayyei Adam are not |
| #331 at `0bab0c92` | 9 of 9 passed | Same titles in large part. Abudarham and Abarbanel on Torah are already in main's catalog. Only Beit Yosef is missing there, it needs several editions |
| #337 at `51f566ed` | `library` and `build` failed | Nearly all already in main. Missing there: Beit Yosef, and the Taz, Shach and Chokhmat Shlomo on Choshen Mishpat |
