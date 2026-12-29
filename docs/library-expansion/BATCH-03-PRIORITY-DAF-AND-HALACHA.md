# Expansion batch 03 — priority daf and practical halacha texts

Date: 2026-12-29  
Branch: `library/rate-limit-and-next-batch`

## Catalog changes in this batch

This batch adds three distinct titles to the catalog:

| New title | Reader location | Source/version evidence to verify | Import rule |
|---|---|---|---|
| Biur Halacha | Commentaries → Halacha | Sefaria's Hebrew Wikisource version is described as Public Domain | Import only if the resolved version record confirms the license |
| Nishmat Adam | Commentaries → Halacha | Sefaria page cites Chayei Adam, Warsaw 1888 | Verify the exact index and exact version license; edition date alone is not sufficient |
| Ben Ish Hai | Halacha → Acharonim | Sefaria's Hebrew Wikisource version is described as Public Domain | Import only if the resolved version record confirms the license |

## Existing works confirmed; do not add duplicate aliases

These were already present in the catalog before this batch. They are included in the research because they are high-priority side-of-daf or practical-halacha works, but this batch does not add duplicate short-name aliases:

- Chidushei Agadot (Maharsha) — existing Talmud Bavli commentary entry.
- Chidushei Halachot (Maharsha) — existing Talmud Bavli commentary entry.
- Siftei Kohen on Shulchan Arukh, Yoreh De'ah — existing full-title commentary entry (Shach).
- Turei Zahav on Shulchan Arukh, Orach Chayim — existing full-title commentary entry (Taz).

The catalog must use one canonical display entry per work/index. Do not add a shorthand alias beside an existing full-title index unless it is a genuinely distinct Sefaria index.

## Why these matter

- Maharsha's two commentaries are standard companions to the Vilna Gemara.
- Biur Halacha adds the Chafetz Chaim's in-depth discussion alongside Mishnah Berurah.
- Shach and Taz are foundational commentaries printed with Shulchan Arukh.
- Nishmat Adam adds a major halachic work by the Chayei Adam.
- Ben Ish Hai adds a major Sephardi halachic work, broadening coverage beyond the Ashkenazi-focused daily-halacha core.

## Next acquisition queue

The following are valuable but must not be represented as cleared imports until the exact source/version record is checked:

- Chayei Adam — confirm exact standalone index/version and license.
- Kaf HaChaim — existing catalog coverage is on Orach Chayim; verify tractate/section completeness and the precise version license before expanding.
- Piskei Teshuvot and Shemirat Shabbat Kehilchata — modern works; require explicit permission or a clearly reusable edition.
- Pnei Yehoshua, Netivot HaMishpat, Pri Megadim, and Meiri — confirm exact index, volume/tractate coverage, and per-version rights before import.

## Source references

- Biur Halacha: https://www.sefaria.org/Biur_Halacha.1.5.1?lang=he&with=About
- Nishmat Adam: https://www.sefaria.org/Nishmat_Adam.68.1?lang=he&with=About
- Ben Ish Hai: https://www.sefaria.org/Ben_Ish_Hai%2C_Halachot_1st_Year%2C_Balak%2C_Introduction.3?lang=he&with=About
- Chidushei Agadot, Vilna Edition: https://www.sefaria.org/Chidushei_Agadot_on_Sanhedrin.22a.7?lang=he&with=About
- Chidushei Halachot, Vilna Edition: https://www.sefaria.org/Chidushei_Halachot_on_Bava_Metzia.118a.1?lang=he&with=About
- Turei Zahav: https://www.sefaria.org/Turei_Zahav_on_Shulchan_Arukh%2C_Orach_Chayim.1.5?lang=he&with=About
- Siftei Kohen: https://www.sefaria.org/Siftei_Kohen_on_Shulchan_Arukh%2C_Yoreh_De%27ah.246.6.1?lang=he&with=About
- Sefaria licensing guidance: https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information

## Build and release requirements

1. Resolve the canonical Sefaria index, including collection children where applicable.
2. Confirm the exact Hebrew version's `versionTitle`, `versionSource`, and `license`.
3. Import only permitted versions; unknown licenses remain withheld.
4. Confirm Hebrew text is non-empty and structurally valid.
5. Check section coverage and alignment. English is optional; a Hebrew work must not be rejected solely because no reusable English translation exists.
6. Run library verification, alignment, marks, rights manifest, search-index, and reader browser tests.
7. Do not merge or deploy while any required gate is red.

A catalog entry is a discovery pointer, not proof that a text has been imported.
