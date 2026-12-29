# Expansion batch 08 — Penei Yehoshua coverage and remaining Bavli acquisition decisions

Date: 2026-12-29
Branch: `library/next-sefarim-expansion`

## Penei Yehoshua — completed tractate audit

The Sefaria Acharonim-on-Talmud directory lists Penei Yehoshua for 16 Bavli tractates. Iyun's reproducible master inventory contains all 16 corresponding generated title records.

| Measure | Result |
|---|---:|
| Sefaria tractates in the checked collection | 16 |
| Iyun generated tractate titles | 16 |
| Hebrew text present | 16/16 |
| Hebrew segments in inventory | 9,999 |
| English text marked present | 4/16 |
| English segments across those four records | 11 |

The four English records are only tiny fragments (1, 1, 1 and 8 segments). They must not be presented as complete translations. The Hebrew edition recorded in the inventory is **Penei Yehoshua, Warsaw 1861**, Public Domain. Iyun should keep this Hebrew corpus and make the language availability clear rather than treating the fragmentary English as a full translation.

### Tractates found

Bava Kamma, Bava Metzia, Beitzah, Berakhot, Chullin, Gittin, Ketubot, Kiddushin, Makkot, Megillah, Pesachim, Rosh Hashanah, Shabbat, Shevuot, Sukkah and Yoma.

No duplicate catalog entry is needed. The existing Penei Yehoshua collection entry already expands to the 16 generated works.

## Meiri — hold Hebrew; do not add as distributable text yet

- Sefaria has a broad Meiri-on-Bavli directory and tractate-specific indexes.
- The audited priority-batch rights findings show that the sampled Hebrew versions for Meiri on Berakhot, Shabbat, Bava Metzia, Bava Kamma and Avodah Zarah have no sampled open Hebrew edition.
- Meiri on Berakhot's current Hebrew version is Wikisource with license **unknown**. Unknown is not permission.
- The TorahLM mirror reports 108,138 Hebrew words but only 1,258 English words for Meiri on Berakhot. The English is incomplete and cannot be labeled a full translation.
- Decision: keep Meiri as a high-priority research candidate; do not publish the Hebrew Wikisource version until its exact rights are cleared. Any English-only release would need its own completeness and edition review.

## Pri Megadim — source-backed Yoreh De'ah index

Sefaria's digitized-text list includes **Peri Megadim on Yoreh De'ah**, using the Ashlei Ravrevei Lemberg 1888 edition. The index exists and the catalog now includes the exact title. The version-level builder gate must still verify the actual selected Hebrew version metadata and text coverage.

The Shulchan Arukh commentary batch also adds the remaining source-listed Beur HaGra sections, all four Be'er HaGolah sections, Chiddushei Hilkhot Niddah, Kereti, Mateh Yehonatan and Ateret Zekenim as distinct indexes. They are discovery pointers until the generated library inventory confirms the exact imported editions.

## Sources

- Penei Yehoshua Sefaria collection: https://www.sefaria.org/texts/Talmud/Bavli/Acharonim%20on%20Talmud/Penei%20Yehoshua
- Iyun master inventory snapshot: `docs/library-expansion/MASTER-INVENTORY.csv` (2026-12-29)
- Meiri on Berakhot, Sefaria: https://www.sefaria.org/Meiri_on_Berakhot
- Meiri on Berakhot About/version rights: https://www.sefaria.org/Meiri_on_Berakhot.33b.2?lang=bi&with=About
- Meiri on Berakhot TorahLM text/coverage view: https://torahlm.org/web/book/Meiri%20on%20Berakhot
- Peri Megadim on Yoreh De'ah: https://www.sefaria.org/Peri_Megadim_on_Yoreh_De%27ah
- Sefaria digitized-text list: https://www.sefaria.org/digitized-by-sefaria
- Sefaria version-level licensing guide: https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information

## Acceptance gate

CI must confirm the newly added canonical titles resolve, exact Hebrew versions and licenses are recorded, withheld editions stay out of the public distribution, and the reader/search/offline indexes remain valid. This audit does not authorize a release by itself.
