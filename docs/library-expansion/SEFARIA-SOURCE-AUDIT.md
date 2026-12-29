# Sefaria source-index reconciliation — 2026-12-29

## Scope and provenance

- Source: `Sefaria/Sefaria-Export`, branch `master`, file `books.json`.
- Source index generated: 2026-12-02T06:04:40Z.
- Source bucket: `gs://sefaria-export`.
- Source rows: **19,875** (individual title/language/version rows).
- Distinct normalized title strings: **6,468**.
- Iyun comparison file: `docs/library-expansion/MASTER-INVENTORY.csv` on `library/10x-expansion-inventory`.
- Iyun title records compared: **2,214**.
- Exact normalized title matches: **2,214**.
- Candidate titles absent from the exact normalized Iyun title set: **4,254**.

## Candidate tiers

| Tier | Candidates | Meaning |
|---|---:|---|
| P1-curated | 50 | Explicit first-batch shortlist selected for common learning use |
| P2-corpus-review | 4,190 | Major Torah categories requiring alias, work/volume and commentary reconciliation |
| P3-specialist | 14 | Remaining specialist or less common categories |

## Important limitations

1. This is a **title-level discovery comparison**, not a definitive missing-text list. A title absent by exact normalized name may already exist under an alias, Hebrew title, alternate transliteration, or parent/child structure.
2. The Sefaria index contains multiple versions per title and language. Rows are not unique works.
3. The index exposes source URLs and version titles but does **not** establish redistribution rights. Every candidate requires exact version/license review.
4. Some English entries may be partial, machine-generated, user-contributed, or in a different language despite the index's English field. Inspect the actual text before import.
5. Candidate category assignments are source metadata, not Iyun's final taxonomy.
6. This index snapshot is dated 2026-12-02T06:04:40Z; check for a newer export before final acquisition.

## Largest source categories among unmatched title strings

- Commentary: 2657
- Halakhah: 1919
- Mishneh Torah: 1724
- Talmud: 1048
- Bavli: 640
- Yerushalmi: 408
- Mishnah: 380
- Rishonim on Talmud: 365
- Seder Moed: 340
- Sefer Zemanim: 255
- Tanakh: 254
- Seder Zeraim: 239
- Modern Commentary on Mishnah: 218
- Acharonim on Talmud: 213
- Seder Nezikin: 212
- Rif: 210
- Seder Nashim: 203
- Sefer Avodah: 174
- Tosefta: 165
- Lieberman Edition: 165
- Acharonim on Mishnah: 158
- Sefer Madda: 152
- Sefer Ahavah: 144
- Acharonim on Tanakh: 128
- Sefer Nashim: 124
- Sefer Zeraim: 122
- Seder Kodashim: 120
- Sefer Taharah: 114
- Sefer Korbanot: 112
- Modern: 109
- Jewish Thought: 101
- Sefer Shoftim: 99
- Sefer Nezikim: 90
- Midrash: 89
- Hasagot HaRa'avad: 89
- Sefer Kinyan: 89
- Seder Tahorot: 86
- Ohr Sameach: 85
- Kessef Mishneh: 83
- Sefer Haflaah: 83
- Aggadah: 82
- Acharonim: 82
- Kiryat Sefer: 82
- Mishneh LaMelech: 82
- Tziunei Maharan: 81

## Recommended next actions

1. Resolve aliases and likely duplicates against Iyun's canonical index.
2. Split parent works and individual commentary/tractate volumes into canonical works and subordinate parts.
3. Prioritize P1 candidates using active learning demand and completeness.
4. Query version metadata for Hebrew and English separately; record license and attribution.
5. Acquire only rights-cleared, complete versions, then run alignment and structure validation.
6. Keep all other candidates in the acquisition backlog with explicit hold reasons.

The accompanying CSV preserves every unmatched normalized title candidate, source categories, available languages, version count, sample URLs, and an explicit unreviewed rights state.


## Curated first batch

The first batch is now a separate 50-title shortlist in `SEFARIA-PRIORITY-BATCH-01.csv`. The CI artifact from run 1204 confirms 2,214 exact normalized matches and 4,254 unmatched title candidates; the earlier `NaN` in this narrative was a stale report-generation defect, not the computed audit result. It spans Bavli Rishonim, major halachic commentaries, Chassidus, Kabbalah, Midrash, Musar, Jewish thought and Tanakh commentary. One additional desired work, Chayei Adam, was not found in this Sefaria index and remains a cross-source discovery task.

The broader candidate tiers are intentionally not a claim that every candidate is a missing independent sefer. P2 includes many individual commentary volumes and subdivisions; these must be canonicalized before they contribute to unique-work counts.


## Second index cross-check: TorahLM downloadable library

The public `TorahApp/TorahLM-download` repository was also inspected. Its README states that the text files are generated from Sefaria, Halachipedia, Dicta and other upstream sources, and that the upstream licenses continue to apply.

- The public TorahLM website lists **6,243 books** across its categories.
- Its GitHub download repository contains **6,116 Markdown book files** in `books/<category>/<title>.md`.
- Exact normalized comparison against the current Iyun inventory found **2,208 matches** and **3,908 unmatched title candidates**.
- Six Iyun inventory entries were not present as book files in that download repository; they are listed in the source audit notes and are not missing from Iyun.
- The 3,908 candidates are preserved in `TORAHLM-DOWNLOAD-UNMATCHED-CANDIDATES.csv`.

This is a second index/format cross-check, not an independent corpus: TorahLM states its text library is sourced from Sefaria. It is useful because individual Markdown files expose upstream edition names, segment counts and license labels in a readable format. It does not grant new rights.

A concrete alias correction: **Chayei Adam** appears in the sources as **Chayyei Adam**. The Hebrew edition is reported as Public Domain, but the edition year is inconsistent between metadata views (1843 vs. 1844) and must be confirmed against Sefaria's version API. Its English community translation has only 93 segments and must not be represented as a complete translation.


## First-batch edition-rights audit (CI run 1204)

The exact Sefaria export commit `b271cadec2cb978599a7742a7626eefc37a41cfa` was used to inspect the first 50 curated titles. The audit fetched 340 distinct Hebrew/English version JSON headers:

- 131 versions classified Public Domain / CC0 / CC-BY / CC-BY-SA (open classes).
- 7 versions classified CC-BY-NC.
- 202 versions classified unknown or restricted.
- 50/50 candidate titles had at least one version record in the source index.
- 0 metadata-fetch errors.

This is an edition-level screening result, not blanket permission for all versions of a work. The source build must select a specific version, preserve its exact license and attribution, and withhold unknown/restricted editions. The two Kehot Hebrew versions (Likkutei Torah and Torah Ohr) are CC-BY-NC in the sampled metadata; they are not automatically cleared for commercial use. Several modern translations are also NC or have unknown rights. Full version-level detail is available in the `iyun-sefaria-version-rights` CI artifact.

## Daf-side and margin coverage audit (CI run 1204)

The post-rights-filter production build contains 5,332 daf/amud records across 37 tractates:

- Rashi or Rashbam: 5,329/5,332 records.
- Tosafot: 5,151/5,332 records.
- 181 records lack Tosafot.
- 3 records lack both Rashi and Rashbam.
- 184 records lack at least one of those two expected core commentaries.

The 181 Tosafot gaps are distributed across Berakhot (12), Shabbat (9), Eruvin (1), Pesachim (5), Yoma (12), Sukkah (1), Beitzah (4), Taanit (3), Megillah (2), Moed Katan (2), Ketubot (1), Nedarim (19), Sotah (14), Gittin (3), Kiddushin (4), Bava Kamma (2), Bava Batra (8), Sanhedrin (50), Makkot (3), Horayot (11), Zevachim (4), Chullin (2), Bekhorot (1), Arakhin (1), Temurah (1) and Keritot (6). The three Rashi/Rashbam gaps are Makkot (1) and Zevachim (2).

Ein Mishpat margin coverage had a normalization defect in the first report: it emitted duplicate case variants (60 rows for 37 tractates), incorrectly marking existing lowercase files as missing when the tractate key differed in case. The audit helper has now been fixed to normalize canonical tractate IDs and deduplicate. A regression test covers mixed-case duplicate files. The next CI run must regenerate the corrected margin report before we publish its final coverage count.

The margin report's absence means no imported Iyun margin file was found, not that the printed Vilna page lacks those references.


## Current reproducible priority edition-rights audit — CI run 52538127291

The corrected workflow reads `books.json` from the Sefaria-Export repository at pinned commit `b271cadec2cb978599a7742a7626eefc37a41cfa`; text JSON files continue to be downloaded from the public GCS bucket. The earlier GCS `books.json` URL returned HTTP 404 and has been replaced with the repository's documented raw GitHub index URL.

The run fetched 340 exact Hebrew/English version JSON headers for the 50 curated titles, with zero metadata errors:
- 131 Public Domain / CC0 / CC BY / CC BY-SA versions.
- 7 CC BY-NC versions.
- 202 unknown/restricted versions.
- 37 titles have at least one sampled open Hebrew and English edition.
- 13 titles have an indexed Hebrew version but no sampled open Hebrew edition; all 13 have an open English version. They remain English-only candidates pending text completeness review, with Hebrew withheld.

See `SEFARIA-PRIORITY-BATCH-01-RIGHTS-FINDINGS.md` for the title-level decision summary. This metadata audit does not establish completeness, edition fidelity or Hebrew/English alignment.
