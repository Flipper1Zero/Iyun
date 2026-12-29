# Expansion batch 02 — source and rights screening

Date: 2026-12-29  
Branch: `library/10x-expansion-inventory`

This is a research register, not a claim that every title has already been imported. Import status is determined by the reproducible library build and `verify-library.mjs`. The builder must select the exact Hebrew edition and retain its Sefaria version metadata. Do not infer rights from the age of the underlying work or from an English translation.

## Chassidut

| Requested work | Candidate source edition | Rights evidence | Decision |
|---|---|---|---|
| Noam Elimelekh | Noam Elimelekh, Lvov, 1788; Hebrew source identified as Wikisource | Sefaria version page identifies the Hebrew source; English translations have separate license entries and some are unknown | Hebrew candidate only; validate exact export-version license in CI |
| Kedushat Levi | Kedushat Levi — Munkatch 1939 | Sefaria identifies the Hebrew edition from NLI as Public Domain; Munk English translation is CC-BY | Hebrew import eligible; English only if selected CC-BY edition passes build metadata |
| Sefat Emet | Sefat emet, Piotrków, 1905–1908 | Sefaria identifies the Hebrew edition from NLI as Public Domain; 2024 translation is marked unknown | Hebrew import eligible; exclude unknown English |
| Bnei Machshava Tova | Sefaria index exists | Exact version/license not confirmed by this screening | Hold until the Hebrew edition's exact license is confirmed |

## Kabbalah

| Requested work | Candidate source edition | Rights evidence | Decision |
|---|---|---|---|
| Zohar Chadash | Zohar Chadash, Torat Emet Freeware source | Sefaria marks the Hebrew version Public Domain | Hebrew import eligible |
| Etz Chaim | Sefaria's canonical title is **Sefer Etz Chaim** | Exact Hebrew version/license not yet confirmed in this screening | Hold pending exact version metadata |
| Pri Etz Chaim | Pri Etz Chaim, hebrew.grimoar.cz | Sefaria marks the Hebrew version Public Domain | Hebrew import eligible |

## Midrash

| Requested work | Candidate source edition | Rights evidence | Decision |
|---|---|---|---|
| Pirkei DeRabbi Eliezer | Sefaria Vocalized Edition; alternate Wikisource version also appears | Sefaria marks the Vocalized Edition Public Domain; a separate Wikisource version is marked unknown | Use only the identified Public Domain edition |
| Otzar Midrashim | Otzar Midrashim, New York, 1915 | Sefaria identifies NLI source and marks it Public Domain | Import eligible |
| Tanna DeBei Eliyahu Zuta | Tanna DeBei Eliyahu Zuta | A public-domain license has not yet been confirmed for the exact Zuta version in this screening | Hold until exact version metadata is confirmed |

## Mussar and Machshava

| Requested work | Candidate source edition | Rights evidence | Decision |
|---|---|---|---|
| Chovos Halevavos | Sefaria title **Duties of the Heart**; Hebrew alternate edition Chovat Halevavot, Warsaw 1875 | Sefaria marks the Hebrew alternate edition Public Domain; some English versions have separate CC-BY or Public Domain licenses | Import Hebrew under the canonical Sefaria title; only use a separately cleared English edition |
| Yesod VeShoresh HaAvodah | Sefaria index exists | Exact Hebrew edition/license not yet confirmed in this screening | Hold pending exact version metadata |
| Shenei Luchot HaBerit (Shelah) | Shenei Luchot HaBrit, based on Amsterdam, 1698 editions | Sefaria identifies the NLI source edition as Public Domain; Eliyahu Munk translation is CC-BY | Hebrew import eligible; English only if the CC-BY version passes build metadata |

## Tanach commentaries and Targum

| Requested work | Candidate source edition | Rights evidence | Decision |
|---|---|---|---|
| Chizkuni | Chizkuni, Hebrew source | Sefaria marks Hebrew Public Domain; Eliyahu Munk translation is CC-BY | Hebrew import eligible |
| Gur Aryeh | Sefaria stores separate titles such as Gur Aryeh on Vayikra / Bereishit | At least the Machon Yerushalayim 1989–1995 edition for Vayikra is marked Public Domain; verify each volume individually | Treat as a collection of Torah volumes; import only volumes whose exact edition metadata is cleared |
| Abarbanel on Torah | Torah Commentary of Yitzchak Abarbanel, Warsaw 1862 | Sefaria identifies NLI source and marks Hebrew Public Domain; an English Yalkut/Metsudah item is CC-BY | Hebrew import eligible; English only if the selected CC-BY version passes build metadata |
| Targum Jonathan | Sefaria collection contains Jonathan on Genesis, Exodus, Leviticus, Numbers, Deuteronomy and Prophets | Sefaria marks the Hebrew Torah volumes from Torat Emet Freeware Public Domain; check every volume separately, especially Prophets | Import verified PD volumes; do not assume one volume's license covers all |

## References checked

- Noam Elimelekh: https://www.sefaria.org/Noam_Elimelekh?tab=versions
- Kedushat Levi: https://www.sefaria.org/Kedushat_Levi?tab=versions
- Sefat Emet: https://www.sefaria.org/Sefat_Emet?tab=versions
- Zohar Chadash: https://www.sefaria.org/Zohar_Chadash?tab=versions
- Pri Etz Chaim: https://www.sefaria.org/Pri_Etz_Chaim?tab=versions
- Pirkei DeRabbi Eliezer: https://www.sefaria.org/Pirkei_DeRabbi_Eliezer?tab=versions
- Otzar Midrashim: https://www.sefaria.org/Otzar_Midrashim?tab=versions
- Duties of the Heart: https://www.sefaria.org/Duties_of_the_Heart?tab=versions
- Shenei Luchot HaBerit: https://www.sefaria.org/Shenei_Luchot_HaBerit?tab=versions
- Chizkuni: https://www.sefaria.org/Chizkuni?tab=versions
- Gur Aryeh on Vayikra: https://www.sefaria.org/Gur_Aryeh_on_Vayikra?tab=versions
- Abarbanel on Torah: https://www.sefaria.org/Abarbanel_on_Torah?tab=versions
- Targum Jonathan on Genesis: https://www.sefaria.org/Targum_Jonathan_on_Genesis?tab=versions
- Sefaria explains that each version has its own reuse license: https://developers.sefaria.org/docs/general-faq
- Sefaria versions API documents the per-version `license`, `versionTitle`, and `versionSource` metadata: https://developers.sefaria.org/reference/get-versions

## Build gate

The repository's CI must confirm exact version metadata, non-empty text, section coverage, alignment, file-size limits, and reader resolution. A catalog listing by itself is not a successful import. Unknown or missing licenses remain excluded.
