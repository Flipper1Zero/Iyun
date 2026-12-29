# Expansion batch 06 — Choshen Mishpat and practical-halacha corpus

Date: 2026-12-29  
Branch: `library/choshen-mishpat-and-daily-halacha`

## Scope

This batch adds 14 distinct catalog entries to the Halacha and Commentaries → Halacha sections. It also adds two Urim VeTumim indexes to the exact-version rights audit only; those two are not in the catalog yet.

A catalog entry is a discovery pointer. It is not a claim that the source version is already distributable. The build must resolve the canonical Sefaria index, import non-empty Hebrew text, and apply the exact version-level rights policy before a text is available in the public build.

## New catalog entries

| Catalog title | Reader location | Source/coverage evidence | Rights gate |
|---|---|---|---|
| Chayyei Adam | Halacha → Acharonim | Sefaria lists Vilna 1844 and Warsaw 1888 editions. TorahLM reports 69 sections, 1,048 segments, and 258,501 Hebrew words for its Vilna 1844 Public Domain version. | Confirm exact imported version; English is partial and must not be presented as complete |
| Chokhmat Adam | Halacha → Acharonim | Sefaria lists Hokhmat Adam, Vilna 1844. TorahLM reports 172 sections, 2,982 segments, and 283,725 Hebrew words; Public Domain. | Confirm exact version metadata |
| Binat Adam | Commentaries → Halacha | Sefaria lists the Vilna 1844 source; TorahLM reports 145,097 Hebrew words and a Public Domain Hebrew version. | Confirm exact version metadata |
| Beit Yosef | Commentaries → Halacha | Sefaria has a canonical index; its Tur Orach Chayim, Yoreh De'ah, Even HaEzer, and Choshen Mishpat Hebrew versions are listed as Public Domain. | Keep English CC0 separate from any other English versions; verify each Hebrew section/version |
| Netivot HaMishpat, Beurim on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Lemberg 1898 edition is listed by Sefaria. TorahLM reports 295/375 simanim, 2,156 segments, and 509,789 Hebrew words. | Public Domain source metadata; preserve missing-siman coverage rather than implying completeness |
| Netivot HaMishpat, Hidushim on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Separate Lemberg 1898 index. TorahLM reports 238 simanim, 4,067 segments, and 141,636 Hebrew words. | Public Domain source metadata; separate from Beurim |
| Beur HaGra on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Sefaria lists the Lemberg 1898 edition. | Verify exact version metadata |
| Be'er HaGolah on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Sefaria lists the Lemberg 1898 edition; the index exposes a broad set of simanim. | Verify exact version metadata |
| Kessef HaKodashim on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Sefaria lists the Lemberg 1898 edition. | Verify exact version metadata |
| Me'irat Einayim on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Sefaria lists the Lemberg 1898 edition; the text is used as a commentary on Choshen Mishpat. | Verify exact version metadata |
| Turei Zahav on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Sefaria lists the Lemberg 1898 edition. | Verify exact version metadata; keep separate from Taz on Orach Chayim |
| Siftei Kohen on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Sefaria has readable text on Choshen Mishpat. | Exact Hebrew version license must be verified; do not infer from Shach on Yoreh De'ah |
| Chokhmat Shlomo on Shulchan Arukh, Choshen Mishpat | Commentaries → Halacha | Sefaria lists the commentary and readable Choshen Mishpat material. | Exact Hebrew version license must be verified |
| Kaf HaChayim on Shulchan Arukh, Yoreh De'ah | Commentaries → Halacha | Sefaria lists volumes from Jerusalem 1936–1957, distinct from the existing Orach Chayim entry. | Exact version license and full-volume coverage must be verified; do not infer Public Domain |

## Audit-only candidates — not in the catalog yet

- Urim VeTumim, Urim
- Urim VeTumim, Tumim

Sefaria has separate indexes for these two parts. They are useful Choshen Mishpat companions, but the official digitized-text evidence gathered in this pass did not establish a freely reusable Hebrew edition. They remain excluded from the catalog until exact version metadata confirms permission.

## Canonical-title and duplicate policy

- Chayyei Adam is the exact Sefaria spelling used for the catalog entry. The common spelling “Chayei Adam” is retained only as a lookup alias.
- Beit Yosef is one canonical index with distinct sections/versions; do not add four duplicate book tiles.
- Netivot Beurim and Netivot Hidushim are distinct indexes and must remain separate.
- Turei Zahav and Siftei Kohen on Choshen Mishpat are separate from their existing Orach Chayim/Yoreh De'ah entries.
- Kaf HaChayim on Yoreh De'ah is separate from the existing Orach Chayim entry.
- Unknown or incompatible version licenses remain withheld by the build's rights filter.

## Sources

- Sefaria's official digitized-text list and reuse statement: https://www.sefaria.org/digitized-by-sefaria
- Chayei Adam: https://torahlm.org/web/book/Chayyei%20Adam
- Chokhmat Adam: https://torahlm.org/web/book/Chokhmat%20Adam
- Binat Adam: https://torahlm.org/web/book/Binat%20Adam
- Netivot HaMishpat, Beurim: https://torahlm.org/web/book/Netivot%20HaMishpat%2C%20Beurim%20on%20Shulchan%20Arukh%2C%20Choshen%20Mishpat
- Netivot HaMishpat, Hidushim: https://torahlm.org/web/book/Netivot%20HaMishpat%2C%20Hidushim%20on%20Shulchan%20Arukh%2C%20Choshen%20Mishpat
- Beit Yosef versions: https://www.sefaria.org/Beit_Yosef?tab=versions
- Be'er HaGolah on Choshen Mishpat: https://www.sefaria.org/Be%27er_HaGolah_on_Shulchan_Arukh%2C_Choshen_Mishpat
- Choshen Mishpat commentary list: https://www.sefaria.org/texts/Halakhah/Shulchan%20Arukh/Commentary
- Kaf HaChayim and other Sefaria version details: https://www.sefaria.org/digitized-by-sefaria
- Sefaria version-level licensing guidance: https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information

## Validation required before merge

1. Run the exact Sefaria version metadata audit for every title in the priority CSV.
2. Check every imported Hebrew edition's version title, source, license, and actual language.
3. Confirm non-empty content and compare section coverage against Sefaria/TorahLM without treating another site's coverage as a rights grant.
4. Check all 14 new titles in the generated inventory; distinguish complete from partial collections.
5. Ensure public distribution excludes unknown or incompatible licenses.
6. Run library build, alignment, marks, rights, unit, and all browser shards.
7. Do not merge or deploy unless every required CI job passes.
