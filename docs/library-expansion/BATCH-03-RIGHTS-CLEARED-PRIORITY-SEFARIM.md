# Expansion batch 03 — rights-cleared priority sefarim

Date: 2026-12-29  
Base: Iyun library expansion PR #330 and the generated Sefaria version-rights audit  
Release policy: `allow-nc` (non-commercial versions are explicitly marked and only shipped under that policy)

This batch adds eight high-priority works to the catalog and pins their exact Sefaria index references in `scripts/name-resolution.json`. The generated build, inventory, and production rights manifest remain the acceptance gates. A catalog entry is not proof that a text was successfully built or shipped.

## Added to the catalog

| Work | Hebrew edition/license observed in exact-version audit | English edition/license observed | Decision |
|---|---|---|---|
| Akeidat Yitzchak | Pressburg 1849 — Public Domain | Eliyahu Munk translation — CC-BY | Import; English edition is separately licensed |
| Beit Yosef | Vilna 1923 Tur volumes — Public Domain; one Orach Chaim segment/version is CC-BY-SA | Sefaria Community Translation — CC0; another volume-specific version is unknown | Import only allowed exact versions; validate split-file output and do not use unknown edition |
| Chayyei Adam | Warsaw 1888 / Vilna 1843–1844 — Public Domain | Sefaria Community Translation — CC0 | Import |
| Guide for the Perplexed | Moreh Nevuchim, Ibn Tibbon — Public Domain | Friedlander 1903 — Public Domain | Import |
| Likkutei Torah | Kehot Publication Society — CC-BY-NC | Sefaria Community Translation — CC0 | Import only under the repository's explicit `allow-nc` policy; mark NC |
| Sefer HaIkkarim | Sefer Ha-'ikkarim — CC-BY | JPS 1929 — CC-BY | Import |
| Sefer HaMiddot | Moghilev 1811 — Public Domain | The Book of Character — CC-BY-SA; alternative edition is CC-BY-NC | Prefer CC-BY-SA English; do not select NC unless explicitly flagged |
| Torah Ohr | Kehot Publication Society — CC-BY-NC | Sefaria Community Translation — CC0 | Import only under the repository's explicit `allow-nc` policy; mark NC |

## P1 candidates deliberately held back

| Work | Reason |
|---|---|
| Meiri on Berakhot, Shabbat, Bava Metzia, Bava Kamma, Avodah Zarah | Hebrew versions are marked unknown; English Community Translation is CC0 but does not clear the Hebrew text. Do not ship an English-only fragment as a complete bilingual commentary. |
| Likutei Halakhot | Several Hebrew version rows are unknown; one is CC-BY-NC. Need per-volume version selection and rights reconciliation before import. |
| Likutei Tefilot | Hebrew source version is unknown; hold. |
| Shemirat HaLashon | Hebrew source version is unknown; hold. |
| Sulam on Zohar | Hebrew Sulam version is unknown; English Sefaria Community Translation alone does not clear the Hebrew commentary. |
| Tze'enah Ure'enah | Hebrew editions in the audit are unknown; hold until a specifically cleared edition is selected. |
| Zohar | Hebrew versions are unknown; the public-domain 1933 Soncino English edition does not grant rights to the Hebrew versions. Hold Hebrew import. |

## Build and release gates

1. Resolve every added title to the exact Sefaria index reference; do not accept a fuzzy look-alike.
2. Build Hebrew and English independently, preserving version title, source, and license metadata.
3. Verify non-empty section coverage and inspect the generated outline.
4. Run Hebrew/English alignment checks; no new mismatch may be hidden by lowering the baseline.
5. Run the production rights manifest with `allow-nc`; unknown/restricted versions must be withheld.
6. Check Beit Yosef's generated file and any split parts against the CDN file-size limit.
7. Rebuild search, catalog, service worker fingerprints, and run all browser/unit tests.
8. Do not merge or deploy until all gates pass.

## Source of rights evidence

The repository CI workflow's Sefaria version-rights audit reads exact version metadata from the pinned Sefaria-Export `books.json` index and each selected version JSON header. It records version title, license, version source, actual language, primary flag, and whether the repository's `allow-nc` policy accepts the version. The audit is not a substitute for checking the final generated rights manifest.
