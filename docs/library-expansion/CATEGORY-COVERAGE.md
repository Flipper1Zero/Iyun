# Category coverage audit

**Baseline:** generated library build at 2026-12-29 04:23:39 UTC, from the CI artifact for PR #330. Counts below are menu entries, not unique works or generated text counts.

| Catalog category | Menu entries | Generated coverage join | Notes |
|---|---:|---|---|
| Tanach | 39 | Pending exact join | Includes Torah, Prophets and Writings |
| Mishnah | 63 | 62 generated Mishnah base titles plus Mishnah Berurah | Separate base Mishnah from Mishnah Berurah and commentary volumes; verify all chapters/tractates |
| Talmud | 38 | 36 Bavli tractates in daf index; 39 Yerushalmi base-text titles | 36 Bavli tractates have daf data; Shekalim is handled in the book corpus |
| Halacha | 28 | Pending exact join | Includes major halachic works and collections |
| Midrash | 15 | Pending exact join | Distinguish aggadic and halachic Midrash |
| Tosefta | 61 | 61 generated Tosefta title records | Index-level title coverage matches the current 61-entry menu; section completeness and edition identity still need validation |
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

## Specific corpus findings from the generated title index

| Corpus | Current index result | Gap / next check |
|---|---:|---|
| Jerusalem Talmud base text | 39 titles | All 39 standard tractate titles are present in the generated index; verify actual section completeness and rights per edition |
| Yerushalmi commentaries | 41 titles (80 total titles containing “Jerusalem Talmud” including base text) | Coverage is not uniform by tractate; map each commentary to its actual tractate/chapter coverage |
| Tosefta base text | 61 titles | All 61 menu titles resolve to generated title records; verify every section and edition |
| Mishnah base text | 62 titles | One additional “Mishnah Berurah” title is not a Mishnah tractate; separate base text from commentary |
| Mekhilta | 1 title: Mekhilta DeRabbi Shimon Ben Yochai | Mekhilta DeRabbi Yishmael remains a candidate gap |
| Sifra / Torat Kohanim | 0 exact title matches | Candidate gap; locate a redistributable edition |
| Sifrei Bamidbar / Devarim / Zuta | 0 exact title matches | Candidate gaps; edition-level rights and coverage research needed |
| Zohar | 0 exact title matches | Tikkunei Zohar is a distinct work and does not substitute for the Zohar corpus |
| Meiri | 0 generated title matches | Sefaria lists Meiri online across many tractates; check exact version license before import |
| Korban HaEdah | 0 generated title matches | Sefaria has tractate-level Yerushalmi commentary pages; check exact version license and coverage |

The counts above describe generated title-index records, not proof that every section is complete or legally publishable. “Present” still requires text coverage, rights, attribution and structural validation.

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
