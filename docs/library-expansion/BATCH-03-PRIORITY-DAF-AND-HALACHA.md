# Expansion batch 03 — priority daf and practical halacha texts

Date: 2026-12-29  
Branch: `library/rate-limit-and-next-batch`

This batch adds five high-value titles to the catalog. They are not treated as successfully imported until the main library builder resolves their exact Sefaria index, downloads the Hebrew version, records its edition metadata, and passes the normal integrity and rights gates.

## Added catalog entries

| Catalog title | Reader location | Candidate Hebrew version evidence | Decision |
|---|---|---|---|
| Chidushei Agadot (Maharsha) | Commentaries → Talmud Bavli | Sefaria's Vilna Edition is marked Public Domain | Import if exact index/version metadata agrees |
| Chidushei Halachot (Maharsha) | Commentaries → Talmud Bavli | Sefaria's Vilna Edition is marked Public Domain | Import if exact index/version metadata agrees |
| Biur Halacha | Commentaries → Halacha | Sefaria's Hebrew Wikisource version is marked Public Domain | Import if exact index/version metadata agrees |
| Turei Zahav (Taz) | Commentaries → Halacha | Sefaria's Lemberg editions of Orach Chayim and Yoreh De'ah are marked Public Domain | Import each section/edition only when individually verified |
| Ben Ish Hai | Halacha → Acharonim | Sefaria's Hebrew Wikisource edition is marked Public Domain | Import if exact index/version metadata agrees |


| Siftei Kohen (Shach) | Commentaries → Halacha | Sefaria's Lemberg 1888 Yoreh De'ah and Lemberg 1898 Choshen Mishpat editions are marked Public Domain | Import only sections whose exact version metadata is Public Domain |

Additional reference: https://www.sefaria.org/Siftei_Kohen_on_Shulchan_Arukh%2C_Yoreh_De%27ah.246.6.1?lang=he&with=About

| Nishmat Adam | Commentaries → Halacha | Sefaria's source edition is Chayei Adam, Warsaw 1888, marked Public Domain | Import if the exact Nishmat Adam index/version metadata passes the rights gate |

Additional reference: https://www.sefaria.org/Nishmat_Adam.68.1?lang=he&with=About

## Why these are priorities

- Maharsha's Chidushei Agadot and Chidushei Halachot are frequently used alongside the Vilna Gemara. They materially improve the commentary layer rather than merely adding unrelated shelf titles.
- Biur Halacha adds the Chafetz Chaim's in-depth discussion alongside Mishnah Berurah.
- Turei Zahav is one of the standard commentaries printed with Shulchan Arukh.
- Ben Ish Hai adds a major Sephardi halachic work, broadening coverage beyond the Ashkenazi-focused daily-halacha core.

## Next acquisition queue

The following are valuable but are not being represented as cleared imports in this batch:

- Chayei Adam — confirm the exact standalone index/version and its license.
- Kaf HaChaim — identify a reusable edition; do not assume the underlying author's date makes a modern edition public domain.
- Piskei Teshuvot and Shemirat Shabbat Kehilchata — modern works; require explicit permission or a clearly reusable edition.
- Pnei Yehoshua, Netivot HaMishpat, Shach, Pri Megadim, and Meiri — confirm exact Sefaria index, volume coverage, and per-version rights before import.

## Source and license references

- Chidushei Agadot, Vilna Edition, Public Domain: https://www.sefaria.org/Chidushei_Agadot_on_Sanhedrin.22a.7?lang=he&with=About
- Chidushei Halachot, Vilna Edition, Public Domain: https://www.sefaria.org/Chidushei_Halachot_on_Bava_Metzia.118a.1?lang=he&with=About
- Biur Halacha, Public Domain: https://www.sefaria.org/Biur_Halacha.1.5.1?lang=he&with=About
- Turei Zahav on Shulchan Arukh, Public Domain: https://www.sefaria.org/Turei_Zahav_on_Shulchan_Arukh%2C_Orach_Chayim.1.5?lang=he&with=About
- Ben Ish Hai, Wikisource version, Public Domain: https://www.sefaria.org/Ben_Ish_Hai%2C_Halachot_1st_Year%2C_Balak%2C_Introduction.3?lang=he&with=About
- Sefaria's current license guidance: https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information

## Build and release requirements

1. Resolve the canonical Sefaria index, including collection children where applicable.
2. Confirm the exact Hebrew version's `versionTitle`, `versionSource`, and `license`.
3. Import only permitted versions; unknown licenses remain withheld.
4. Confirm Hebrew text is non-empty and structurally valid.
5. Check section coverage and alignment. English is optional; a Hebrew work must not be rejected solely because no reusable English translation exists.
6. Run library verification, alignment, marks, rights manifest, search-index, and reader browser tests.
7. Do not merge or deploy while any required gate is red.

A catalog entry is a discovery pointer, not proof that a text has been imported.
