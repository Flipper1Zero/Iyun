# Sefaria source-index reconciliation — 2026-12-29

## Scope and provenance

- Source: `Sefaria/Sefaria-Export`, branch `master`, file `books.json`.
- Source index generated: 2026-12-02T06:04:40Z.
- Source bucket: `gs://sefaria-export`.
- Source rows: **19,875** (individual title/language/version rows).
- Distinct normalized title strings: **6,468**.
- Iyun comparison file: `docs/library-expansion/MASTER-INVENTORY.csv` on `library/10x-expansion-inventory`.
- Iyun title records compared: **2,214**.
- Exact normalized title matches: **NaN**.
- Candidate titles absent from the exact normalized Iyun title set: **4,254**.

## Candidate tiers

| Tier | Candidates | Meaning |
|---|---:|---|
| P1-curated | 49 | Explicit first-batch shortlist selected for common learning use |
| P2-corpus-review | 4191 | Major Torah categories requiring alias, work/volume and commentary reconciliation |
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

The first batch is now a separate 50-title shortlist in `SEFARIA-PRIORITY-BATCH-01.csv`. It spans Bavli Rishonim, major halachic commentaries, Chassidus, Kabbalah, Midrash, Musar, Jewish thought and Tanakh commentary. One additional desired work, Chayei Adam, was not found in this Sefaria index and remains a cross-source discovery task.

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
