# Category coverage audit

**Baseline:** generated library build at 2026-12-29 04:23:39 UTC, from the CI artifact for PR #330. Counts below are menu entries, not unique works or generated text counts.

| Catalog category | Menu entries | Generated coverage join | Notes |
|---|---:|---|---|
| Tanach | 39 | Pending exact join | Includes Torah, Prophets and Writings |
| Mishnah | 63 | Pending exact join | Match base Mishnah separately from commentaries |
| Talmud | 38 | Pending exact join | Daf index currently contains 36 tractates |
| Halacha | 28 | Pending exact join | Includes major halachic works and collections |
| Midrash | 15 | Pending exact join | Distinguish aggadic and halachic Midrash |
| Tosefta | 61 | Pending exact join | Volume/tractate resolution needed |
| Kabbalah | 16 | Pending exact join | Zohar and later works need edition checks |
| Tefilla | 26 | Pending exact join | Siddur, machzor, piyut and minhag coverage |
| Machshava | 12 | Pending exact join | Hashkafa and Jewish philosophy |
| Chasidut | 37 | Pending exact join | Preserve distinct schools and editions |
| Musar | 22 | Pending exact join | Classic and later Mussar |
| Responsa | 22 | Pending exact join | Geonim through contemporary responsa |
| Tannaim | 15 | Pending exact join | Minor tractates and early rabbinic sources |
| Reference | 1 | Pending exact join | Dictionaries and research aids |
| Commentaries | 106 | Pending exact join | Link to exact base work/section; avoid counting as base works |
| **Total** | **501** | **Not additive to generated titles** | Catalog counts are menu entries |

## Generated-library-wide measurements

| Measure | Count |
|---|---:|
| Generated title-index entries | 2,210 |
| Generated book JSON files, including split parts | 2,212 |
| Titles with Hebrew text | 2,203 |
| Titles with English text | 975 |
| Titles with both | 969 |
| Titles with Hebrew only | 1,234 |
| Titles with English only | 6 |
| Titles with neither | 1 |
| Daf tractates | 36 |
| Daf/amud records | 5,224 |
| Catalog entries explicitly unavailable | 13 |

## Next coverage work

1. Build a deterministic mapping from each catalog key (category/group/title) to its resolved title, collection children and generated slug.
2. Join that mapping to `texts/names.json` and the title inventory.
3. Report, per category, complete/partial/unavailable/missing entries and separate base works from commentary volumes.
4. For each tractate, report expected amudim, actual amudim, missing amudim and layer-level coverage (Gemara, Rashi, Tosafot, translations).
5. For Tanach, report chapter/verse coverage per base text and each commentary, not just whether a book file exists.
6. Keep unknown-license and withheld texts visible in the internal gap report; do not silently remove them from coverage counts.

## Counting rules

- Catalog entry ≠ work.
- Generated title record ≠ unique authored work.
- Volume ≠ independent work unless it has its own distinct bibliographic identity.
- Translation and commentary are separate editions/layers, not duplicates to delete.
- A file with an outline but no usable text is not complete coverage.
- A title that is present but withheld for rights is “present, not publishable,” not “missing.”
