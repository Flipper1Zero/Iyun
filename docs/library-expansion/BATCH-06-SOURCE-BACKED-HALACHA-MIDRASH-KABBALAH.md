# Expansion batch 06 — source-backed practical halacha and classic commentary

Date: 2026-12-29
Branch: `library/next-sefarim-expansion`

## Catalog additions in this batch

This batch adds discovery entries for texts on Sefaria's official "Texts Digitized by Sefaria" list. Sefaria states that listed works are public-domain or freely licensed and may be copied, shared, printed, or adapted. Iyun still treats the exact Hebrew version record as the final import gate.

### Choshen Mishpat and Shulchan Arukh commentaries

- Chayyei Adam (Sefaria canonical title; the user-facing spelling is commonly Chayei Adam).
- Netivot HaMishpat, Beurim on Shulchan Arukh, Choshen Mishpat.
- Netivot HaMishpat, Hidushim on Shulchan Arukh, Choshen Mishpat.
- Beur HaGra on Shulchan Arukh, Choshen Mishpat.
- Chatam Sofer on Shulchan Arukh, Choshen Mishpat.
- Haggahot Imrei Barukh on Shulchan Arukh, Choshen Mishpat.
- Me'irat Einayim on Shulchan Arukh, Choshen Mishpat.
- Kessef HaKodashim on Shulchan Arukh, Choshen Mishpat.
- Pitchei Teshuva on Shulchan Arukh, Choshen Mishpat, Even HaEzer, and Yoreh De'ah.
- Rabbi Akiva Eiger on Shulchan Arukh, Orach Chayim, Yoreh De'ah, Even HaEzer, and Choshen Mishpat.
- Kaf HaChayim on Shulchan Arukh, Yoreh De'ah.

These are separate Sefaria indexes and should remain separate rather than collapsed into a generic "commentaries" title. The existing Orach Chayim Kaf HaChayim entry is retained; this batch adds the distinct Yoreh De'ah work.

### Midrash

- Beur HaRadal on Pirkei DeRabbi Eliezer.
- Matnot Kehunah on Bereshit Rabbah, Shemot Rabbah, Vayikra Rabbah, Bamidbar Rabbah, Devarim Rabbah, Ruth Rabbah, Esther Rabbah, Eichah Rabbah, Kohelet Rabbah, and Shir HaShirim Rabbah.
- Notes and Corrections on Midrash Lekach Tov.
- Notes and Corrections on Midrash Lekach Tov on Esther.

The Matnot Kehunah tractate/collection titles are separate entries in the source catalog and should not be represented as a single complete Midrash Rabbah edition.

### Kabbalah

- Ketem Paz on Zohar.

## What this batch does not claim

- A catalog entry is not proof that a complete text was imported.
- The digitized-by-Sefaria list is a strong reuse lead, but the exact Hebrew version's `versionTitle`, `versionSource`, and `license` remain authoritative in the build.
- If the source version is absent, empty, incomplete, or has an unknown license, the work must be shown as unavailable/withheld rather than silently substituted.
- Modern works such as Piskei Teshuvot and Shemirat Shabbat Kehilchata remain outside the public corpus until explicit permission or a clearly reusable edition is established.
- English translations are independent editions with independent licenses; do not infer translation rights from the Hebrew edition.

## Verification required in CI

1. Resolve each canonical Sefaria index and collection child.
2. Verify non-empty Hebrew sections and stable references.
3. Record exact version metadata and apply the rights policy.
4. Verify no duplicate canonical titles and no incorrect short-name aliases.
5. Verify search, navigation, section counts, and reader loading.
6. Verify the public production build with unknown-license material withheld.
7. Verify service-worker fingerprint and cache version after catalog changes.

## Sources

- Sefaria's official free-use digitized-text list: https://www.sefaria.org/digitized-by-sefaria
- Chayei Adam / Chayyei Adam: https://www.sefaria.org/Chayyei_Adam
- Netivot HaMishpat, Beurim: https://www.sefaria.org/Netivot_HaMishpat%2C_Beurim_on_Shulchan_Arukh%2C_Choshen_Mishpat
- Netivot HaMishpat, Hidushim: https://www.sefaria.org/Netivot_HaMishpat%2C_Hidushim_on_Shulchan_Arukh%2C_Choshen_Mishpat
- Sefaria's version-level licensing instructions: https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information
- Sefaria Versions API: https://developers.sefaria.org/reference/get-versions
