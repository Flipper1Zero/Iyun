# Library expansion — batch 02 rights decisions and implementation plan

Generated from the Sefaria version-rights audit artifact produced by successful CI run #1250 on 2026-12-29.

## Audit scope

- 50 curated priority titles checked against the pinned Sefaria-Export books index.
- 340 distinct version JSON files inspected for exact version metadata.
- 50/50 titles had index entries; 0 metadata-fetch errors.
- 131 versions carried an open license, 7 carried a non-commercial license, and 202 were unknown or restricted.
- The audit establishes only version metadata. It does not prove text completeness, edition identity, translation alignment, or that a title is a unique work.

Unknown and restricted editions remain excluded. A license on an English translation does not grant rights to the Hebrew text, or vice versa.

## Batch 02 catalog additions

These ten works have at least one Hebrew version whose exact Sefaria version metadata is marked Public Domain, CC-BY, CC-BY-SA, or CC-BY-NC. The production release policy is `allow-nc`; non-commercial editions remain flagged and are not cleared for commercial redistribution.

| Work | Hebrew edition/version identified | License | Decision |
|---|---|---|---|
| Chayyei Adam | Vilna 1843 / 1844; Warsaw 1888 | Public Domain | Add |
| Likkutei Torah | Kehot Publication Society | CC-BY-NC | Add; non-commercial only |
| Torah Ohr | Kehot Publication Society | CC-BY-NC | Add; non-commercial only |
| Sefer HaMiddot | rabenubook; Moghilev 1811 | Public Domain | Add |
| Likutei Halakhot | Breslov Research Institute, Jerusalem–New York, 2019 | CC-BY-NC | Add; non-commercial only |
| Guide for the Perplexed | Moreh Nevuchim, Ibn Tibbon Hebrew translation | Public Domain | Add Hebrew edition |
| Akeidat Yitzchak | Pressburg 1849 | Public Domain | Add |
| Sefer HaIkkarim | Sefer Ha-'ikkarim | CC-BY | Add |
| Targum Jonathan on Leviticus | Exact Hebrew Targum Jonathan version | Public Domain | Add |
| Targum Jonathan on Numbers | Exact Hebrew Targum Jonathan version | Public Domain | Add |

The catalog now contains these ten titles in their relevant Halacha, Chassidut, Machshava, and Tanach/Targum collections. They count as imported only after the generated inventory confirms Hebrew text, the rights manifest allows the exact selected edition, and the reader opens each title successfully.

## Explicit holds

| Candidate | Why it is not in this import |
|---|---|
| Meiri on Berakhot, Bava Metzia, Bava Kamma, Shabbat, Avodah Zarah | No Hebrew version in this audit was cleared by the exact-version license policy. Do not import English-only versions as a substitute for Hebrew. |
| Beit Yosef | Multiple public-domain volume editions exist, but the previous monolithic build exceeded the CDN file-size budget. Import only after volume-level segmentation is implemented and verified. |
| Tze'enah Ure'enah | No Hebrew version in this audit was cleared. |
| Gur Aryeh on Bereishit | Sefaria metadata labels the Machon Yerushalayim 1989–1995 edition Public Domain, but the modern edition date requires independent edition-rights review before importing that exact edition. |
| Sulam on Zohar | Modern commentary; exact Hebrew edition rights are not cleared by this audit. |
| Zohar (base text) | Review the exact version and textual layer independently; do not infer rights from Zohar Chadash. |

## Rights-aware edition selection

The builder now checks the exact version metadata for a merged Hebrew text. If the merged text contains any unknown/restricted component, it prefers a separately licensed Hebrew version when one is available. If no cleared alternative exists, the prior record remains subject to the rights manifest, which withholds it under the production policy.

The builder continues to fail closed on unresolved source lookups. Sefaria 429 and transient 5xx responses are retried with bounded backoff and the `Retry-After` header; name lookups are limited to two concurrent requests.

## Next implementation passes

1. **Bavli Rishonim:** resolve Meiri rights first; import only titles with cleared Hebrew editions. Retain Ran on Nedarim and the Ramban tractate volumes as separately audited works.
2. **Halacha:** add the already-cleared Tur commentaries in discrete work/volume units; split Beit Yosef by actual source volume before any import.
3. **Chassidut:** complete Chabad and Breslov collections, preserving the non-commercial license labels.
4. **Midrash and Kabbalah:** add exact-version-cleared works only; keep modern Zohar commentaries on hold unless separately licensed.
5. **Mussar, Machshava, Tanach:** continue with public-domain Hebrew editions and volume-level Targum coverage.
6. **Every pass:** rebuild, inventory, rights manifest, alignment, marks, reader-resolution, and browser tests before merge or deploy.

## Source and audit references

- Pinned Sefaria-Export books index: https://raw.githubusercontent.com/Sefaria/Sefaria-Export/b271cadec2cb978599a7742a7626eefc37a41cfa/books.json
- Sefaria version API documentation: https://developers.sefaria.org/reference/get-versions
- Sefaria reuse/license FAQ: https://developers.sefaria.org/docs/general-faq
- The exact per-version audit is retained in GitHub Actions artifact `iyun-sefaria-version-rights` from run #1250.
- The index-wide candidate audit is retained in artifact `iyun-sefaria-index-audit` from run #1250.


## Exact selected Hebrew version JSON files

These are the specific Hebrew version files whose metadata was cleared for this batch:

- Chayyei Adam — Public Domain, Vilna 1843: https://storage.googleapis.com/sefaria-export/json/Halakhah/Chayyei%20Adam/Hebrew/Chayei%20Adam%2C%20Vilna%2C%201843.json
- Likkutei Torah — CC-BY-NC, Kehot Publication Society: https://storage.googleapis.com/sefaria-export/json/Chasidut/Chabad/Likkutei%20Torah/Hebrew/Kehot%20Publication%20Society.json
- Torah Ohr — CC-BY-NC, Kehot Publication Society: https://storage.googleapis.com/sefaria-export/json/Chasidut/Chabad/Torah%20Ohr/Hebrew/Kehot%20Publication%20Society.json
- Sefer HaMiddot — Public Domain, Sefer HaMidot / rabenubook: https://storage.googleapis.com/sefaria-export/json/Chasidut/Breslov/Sefer%20HaMiddot/Hebrew/Sefer%20HaMidot%20--%20rabenubook.json
- Likutei Halakhot — CC-BY-NC, Breslov Research Institute 2019: https://storage.googleapis.com/sefaria-export/json/Chasidut/Breslov/Likutei%20Halakhot/Hebrew/Likutey%20Halakhot%2C%20Breslov%20Research%20Institute.%20Jerusalem-New%20York%2C%202019.json
- Guide for the Perplexed — Public Domain, Ibn Tibbon Hebrew translation: https://storage.googleapis.com/sefaria-export/json/Jewish%20Thought/Rishonim/Guide%20for%20the%20Perplexed/Hebrew/Moreh%20Nevuchim%2C%20translated%20by%20Ibn%20Tibon.json
- Akeidat Yitzchak — Public Domain, Pressburg 1849: https://storage.googleapis.com/sefaria-export/json/Jewish%20Thought/Rishonim/Akeidat%20Yitzchak/Hebrew/Akeidat%20Yitzchak%2C%20Pressburg%201849.json
- Sefer HaIkkarim — CC-BY: https://storage.googleapis.com/sefaria-export/json/Jewish%20Thought/Rishonim/Sefer%20HaIkkarim/Hebrew/Sefer%20Ha-%27ikkarim.json
- Targum Jonathan on Leviticus — Public Domain: https://storage.googleapis.com/sefaria-export/json/Tanakh/Targum/Targum%20Jonathan/Torah/Targum%20Jonathan%20on%20Leviticus/Hebrew/Targum%20Jonathan%20on%20Leviticus.json
- Targum Jonathan on Numbers — Public Domain: https://storage.googleapis.com/sefaria-export/json/Tanakh/Targum/Targum%20Jonathan/Torah/Targum%20Jonathan%20on%20Numbers/Hebrew/Targum%20Jonathan%20on%20Numbers.json

## Index-wide expansion queue

The same successful run's pinned Sefaria index audit found 6,468 distinct normalized Sefaria titles, compared with 2,267 Iyun inventory titles. It produced 4,201 unmatched candidates: 19 curated P1 candidates, 4,168 P2 corpus-review candidates, and 14 P3 specialist candidates. These are not 4,201 confirmed missing works; aliases, editions, parent/volume structures, and duplicate works still need reconciliation.

The next passes should start with the 19 curated P1 candidates, then review major corpus families (Bavli and Yerushalmi commentaries, Mishnah/Tosefta, Halacha, Tanach commentaries, Midrash, Chassidut, Kabbalah, and liturgy) in grouped batches. Do not bulk-add all P2 candidates: many are commentaries, volume records, edition variants, or narrow specialist works.

## Translation completeness holds

The Hebrew imports are not a promise that an English translation is complete. The public build now strips English for these works until coverage is reviewed or a better licensed edition is found:

- Chayyei Adam: 93 English segments vs 3,109 Hebrew.
- Likkutei Torah: 5 vs 5,166.
- Torah Ohr: 94 vs 2,983.
- Likutei Halakhot: 568 vs 10,588.
- Akeidat Yitzchak: 1,212 vs 1,728.

Guide for the Perplexed, Sefer HaIkkarim, Sefer HaMiddot, and the two new Targum Jonathan volumes have much closer source coverage and remain eligible for normal alignment and rights verification. The holds remove only English; they do not block the cleared Hebrew edition.
