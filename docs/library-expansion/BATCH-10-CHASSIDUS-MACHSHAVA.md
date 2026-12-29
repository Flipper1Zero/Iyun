# Expansion batch 10 — Chassidus and classic Jewish thought coverage audit

Date: 2026-12-29
Branch: `library/next-sefarim-expansion`

## Existing requested works verified — no duplicate catalog entries added

The current Iyun catalog already contains both works below. This pass verified their canonical titles and edition-level rights leads, and intentionally avoided adding duplicate aliases.

### Noam Elimelekh (Noam Elimelech)

- Existing canonical index: `Noam Elimelekh`, under Chassidus / Others.
- Sefaria's Versions panel identifies the Hebrew edition as `Noam Elimelech, Lvov, 1788`, sourced from Hebrew Wikisource and marked Public Domain.
- The English items currently listed are introductions in Portuguese, Spanish and French with unknown licenses. They must remain withheld; do not treat them as an English translation of the sefer.
- CI must verify that the selected Hebrew version is non-empty and that unknown-license English introductions are excluded from the public build.

### Chovos HaLevavos / Duties of the Heart

- Existing canonical index: `Duties of the Heart`, under Musar / Rishonim.
- The Hebrew work is also known as Chovot/Chovos HaLevavot.
- Source evidence identifies a Hebrew `Chovat Halevavot, Amsterdam 1768` edition as Public Domain and a Sefaria Vocalized Edition as CC0.
- English editions have separate licenses; available signals include Rabbi Yosef Sebag (CC BY) and Rabbi Moses Hyamson (1925, Public Domain). The builder must select a specific version and preserve its own attribution/license.
- Do not assume the English edition's rights from the Hebrew edition, or vice versa.

## Other requested works checked against Iyun's catalog

These were already present and were not duplicated in this pass:

- Kedushat Levi
- Sefat Emet
- Bnei Machshava Tova
- Zohar Chadash
- Sefer Etz Chaim
- Pri Etz Chaim
- Pirkei DeRabbi Eliezer
- Otzar Midrashim
- Tanna DeBei Eliyahu Zuta
- Yesod VeShoresh HaAvodah
- Shenei Luchot HaBerit
- Chizkuni
- Gur Aryeh
- Abarbanel on Torah

The requested transliterations may differ from the canonical display title. A single canonical entry is preferred over adding duplicate aliases.

## Sources

- Noam Elimelekh versions: https://www.sefaria.org/Noam_Elimelekh?tab=versions
- Noam Elimelekh About / Hebrew edition: https://www.sefaria.org/Noam_Elimelekh%2C_Introduction%2C_The_Tzetel_Katan.1?lang=bi&with=About
- Duties of the Heart index: https://www.sefaria.org/Duties_of_the_Heart
- Duties of the Heart Hebrew/English edition and license evidence: https://kvius.com/mussar/chovos-halevavos/
- Sefaria version-level licensing guide: https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information

## Release gate

The current catalog should resolve both canonical titles, select exact versions with reusable licenses, verify Hebrew structure and attribution, and keep unknown English introductions or translations withheld. No text should be added by transcription or AI generation to fill a source gap.
