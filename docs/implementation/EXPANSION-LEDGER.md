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
| Live status and backlog | This draft | [Status](../STATUS.md) | Owner review |
| Existing library drafts | Compared by title | See below | Join what is ready on current main |
| Daf commentary rights and credits | Written in #338 | #338 passed all nine jobs at `1e11aa31` | Join, then measure what changes on the page |
| Rashi, Rashbam and Tosafot gaps | 184 pages listed as candidates in #338 | Coverage artifact 18176933149 | Sort real gaps from pages that have none in print |
| Ein Mishpat, 14 tractates | Importer in #338 has a review-only pilot | None yet | Run the strict check on each tractate |
| Masoret HaShas, Torah Or, Hagahos HaBach and HaGra | Not started | | Find a licensed source |
| Golem exact sources | Literal search in Berakhot is live | `test:golem-evidence` | Read the open requirements |
| Shiur processing | Synthetic metrics are on main, player preview is #327 | [Evaluation](SHIUR-EVALUATION.md) | Compare #327 with main |

## Library drafts compared on 2026-12-31

| Draft | Hosted checks | Against main and #338 |
| --- | --- | --- |
| #338 at `1e11aa31` | 9 of 9 passed | The widest one. Adds seven pinned titles, the commentary rights fix and the gap lists |
| #334 at `364d88d8` | `unit` and `build` failed | Its other titles are in #338. Chafetz Chaim and Chayyei Adam are not |
| #331 at `0bab0c92` | 9 of 9 passed | Same titles in large part. Abudarham, Beit Yosef and Abarbanel on Torah are only here |
| #337 at `51f566ed` | `library` and `build` failed | Choshen Mishpat and halacha titles, to compare with main one by one |
