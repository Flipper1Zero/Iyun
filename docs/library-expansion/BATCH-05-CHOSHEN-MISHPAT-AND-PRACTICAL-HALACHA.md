# Expansion batch 05 — Choshen Mishpat and practical-halacha acquisition

Date: 2026-12-29
Branch: `library/choshen-mishpat-and-daily-halacha`

## Findings from the next source pass

Sefaria's official "Texts Digitized by Sefaria" page states that works on the list are public-domain or freely licensed, and may be copied, shared, printed, or adapted without use restrictions. This is stronger evidence than relying on an author's death date or an edition's age. The exact Sefaria version metadata still needs to be checked by the library build before import.

### High-priority Hebrew candidates with Sefaria digitization evidence

| Work / index | Edition shown by Sefaria | Research result | Import decision |
|---|---|---|---|
| Chayyei Adam | Vilna, 1844; Warsaw, 1888 | Listed on Sefaria's free-use digitized-text page | Added to Halacha → Acharonim under the exact Sefaria spelling Chayyei Adam; exact version/license and non-empty text are still build gates |
| Netivot HaMishpat, Beurim on Shulchan Arukh, Choshen Mishpat | Lemberg, 1898 | Listed on the same free-use page; exact Sefaria index page exists | Add as a distinct Choshen Mishpat commentary after exact version/license and text validation |
| Netivot HaMishpat, Hidushim on Shulchan Arukh, Choshen Mishpat | Lemberg, 1898 | Listed on the same free-use page; exact Sefaria index page exists | Add as a distinct Choshen Mishpat commentary after exact version/license and text validation |

The two Netivot works are separate indexes/sections and should not be collapsed into one generic Netivot entry.

### Existing candidates — avoid duplicates or hold pending rights

| Work | Finding | Decision |
|---|---|---|
| Penei Yehoshua | Already present in Iyun's Talmud commentary catalog; Sefaria's Acharonim-on-Talmud collection lists multiple tractates | Do not add a duplicate title. Audit each tractate's Hebrew coverage and exact version license independently |
| Nishmat Adam | Already added in Batch 03; Sefaria's digitized-text page lists the 1888 Warsaw source | Keep the existing entry; verify build inventory and version-level license |
| Pri Megadim / Peri Megadim | Sefaria has a commentary collection and an index for Peri Megadim on Yoreh De'ah, but it was not found on the official free-use digitized-text list in this pass | Hold out of the distributable corpus until the exact Hebrew version license is confirmed |
| Meiri on Berakhot | Sefaria index and Hebrew reader exist, but the earlier version inspection reported an unknown license | Hold; unknown is not permission |
| Piskei Teshuvot | Modern work; no reusable edition/permission established in this pass | Permission required |
| Shemirat Shabbat Kehilchata | Modern work; no reusable edition/permission established in this pass | Permission required |
| Kaf HaChayim | Existing catalog coverage is not proof of full work/edition coverage | Audit completeness and exact version rights before adding more |

## Sources

- Sefaria's official free-use/digitized-text statement and list: https://www.sefaria.org/digitized-by-sefaria
- Chayei Adam and Nishmat Adam source listings appear in the official list.
- Netivot HaMishpat, Beurim index: https://www.sefaria.org/Netivot_HaMishpat%2C_Beurim_on_Shulchan_Arukh%2C_Choshen_Mishpat
- Netivot HaMishpat, Hidushim index: https://www.sefaria.org/Netivot_HaMishpat%2C_Hidushim_on_Shulchan_Arukh%2C_Choshen_Mishpat
- Pri Megadim collection: https://www.sefaria.org/texts/Halakhah/Shulchan%20Arukh/Commentary/Pri%20Megadim
- Meiri on Berakhot: https://www.sefaria.org/Meiri_on_Berakhot?lang=he
- Penei Yehoshua collection: https://www.sefaria.org/texts/Talmud/Bavli/Acharonim%20on%20Talmud/Penei%20Yehoshua
- Sefaria version-level licensing guidance: https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information

## Implementation gate

1. Do not add a title to the production catalog until the canonical Sefaria index is confirmed.
2. Require non-empty Hebrew text and exact version metadata (`versionTitle`, `versionSource`, and `license`).
3. Use the official digitized-text list as a strong rights lead, but keep the builder's exact version-level rights gate authoritative.
4. Build Chayei Adam and both Netivot indexes as separate candidate entries.
5. Check section/volume coverage and reader search before treating an import as complete.
6. Hebrew-only is acceptable; do not invent or import an unlicensed English translation.
7. Keep unknown/uncleared candidates out of public distribution.
