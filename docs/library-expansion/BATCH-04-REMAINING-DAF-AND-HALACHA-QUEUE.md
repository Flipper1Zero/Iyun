# Expansion batch 04 — remaining daf and daily-halacha acquisition queue

Date: 2026-12-29  
Branch: `library/rate-limit-and-next-batch`

This is the next research queue after the five priority commentaries added in Batch 03. These titles are deliberately not inserted into the production catalog until the exact Hebrew edition and its version-level reuse license are established. The point is to identify the useful texts without creating misleading "available" entries.

## Daf-side commentary candidates

| Work | Sefaria coverage found | Current rights evidence | Next action |
|---|---|---|---|
| Penei Yehoshua | Sefaria's Acharonim on Talmud collection lists Berakhot, Shabbat, Pesachim, Rosh Hashanah, Yoma, Sukkah, Beitzah, Megillah, Ketubot, Gittin, Kiddushin, Bava Kamma, Bava Metzia, Makkot, Shevuot, and Chullin | Exact Hebrew version/license not verified in this pass | Check each tractate/version; import only cleared tractates |
| Meiri | Sefaria's Rishonim on Talmud collection has a broad tractate list; Meiri on Berakhot has a Hebrew Wikisource version marked unknown | Unknown is not permission | Hold; seek explicit permission or a separately verified public-domain source |
| Netivot HaMishpat | Exact standalone Sefaria index/version not confirmed | Not verified | Hold pending index and license evidence |
| Pri Megadim | Exact standalone Sefaria index/version not confirmed | Not verified | Hold pending index and license evidence |

## Practical halacha candidates

| Work | Source evidence | Current rights evidence | Next action |
|---|---|---|---|
| Chayei Adam | Sefaria's digitized-text list identifies editions from Vilna 1844 and Warsaw 1888 | The list identifies editions but does not itself expose the exact version license | Inspect exact Sefaria version record before import |
| Kaf HaChaim | Important modern halachic work | Exact reusable version not established | Seek publisher/author permission or an explicitly cleared edition |
| Piskei Teshuvot | Modern work | No reuse license established | Permission required before import |
| Shemirat Shabbat Kehilchata | Modern work | No reuse license established | Permission required before import |

## References

- Penei Yehoshua collection and tractate coverage: https://www.sefaria.org/texts/Talmud/Bavli/Acharonim%20on%20Talmud/Penei%20Yehoshua
- Meiri on Berakhot, Wikisource version marked unknown: https://www.sefaria.org/Meiri_on_Berakhot.33b.2?lang=he&with=About
- Chayei Adam editions listed by Sefaria: https://www.sefaria.org/digitized-by-sefaria
- Sefaria's per-version licensing instructions: https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information
- Sefaria's versions API exposes `versionTitle`, `versionSource`, and `license`: https://developers.sefaria.org/reference/get-versions

## Import policy

- Never infer rights from a work's author date alone.
- Never infer a Hebrew edition's license from an English translation, or vice versa.
- A work with an unknown license remains out of the distributable corpus.
- A collection is split by tractate/volume when exact rights or source coverage differ.
- If no cleared translation exists, import the Hebrew original only; do not block it for lack of English.
