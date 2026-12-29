# Verified source leads — December 2026

This is a source-availability check, not blanket permission to copy. Each candidate still needs an exact edition/version, language, license, attribution and coverage check.

| Candidate / corpus | Source evidence | Iyun generated index | Rights status | Next action |
|---|---|---|---|---|
| Meiri on Bavli | [Sefaria Meiri library directory](https://www.sefaria.org/texts/Talmud/Bavli/Rishonim%20on%20Talmud/Meiri) lists tractate sections including Berakhot, Shabbat, Eruvin, Pesachim, Rosh Hashanah, Yoma, Sukkah, Beitzah, Taanit, Megillah, Moed Katan, Chagigah, Yevamot, Ketubot, Nedarim, Nazir, Sotah, Gittin, Kiddushin, Bava Kamma, Bava Metzia, Bava Batra, Sanhedrin, Makkot, Shevuot, Avodah Zarah, Horayot, Chullin, Tamid and Niddah. | No exact generated title match | Unknown until each version is checked; not included in current Iyun generated title index | Retrieve exact Sefaria version metadata for each tractate; add only rights-cleared editions |
| Korban HaEdah on Yerushalmi | [Sefaria Korban HaEdah on Rosh Hashanah](https://www.sefaria.org/Korban_HaEdah_on_Jerusalem_Talmud_Rosh_Hashanah) shows tractate, chapter and segment structure. [Yerushalmi commentary directory](https://www.sefaria.org/texts/Talmud/Yerushalmi/Commentary) lists Korban HaEdah, Penei Moshe, Mareh HaPanim, Sheyarei Korban, Sirilio, Ridbaz and others. | No exact generated title match for Korban HaEdah / Penei Moshe | Per-version license not verified | Check exact version license and tractate coverage; do not treat the directory as proof of a complete commentary corpus |
| Tosefta base corpus | [Sefaria Tosefta library](https://www.sefaria.org/texts/Tosefta) lists the Vilna Lieberman Tosefta and tractates across the six sedarim. | 61 generated Tosefta title records; matches the current 61-entry Tosefta menu | Existing edition rights must be rechecked by language/version | Do not import a duplicate base corpus. Audit every tractate/section and research alternate editions/commentaries such as Tosefta Kifshutah |
| Likkutei Sichot | [Chabad.org Likkutei Sichot](https://www.chabad.org/torah-texts/6485325/Likkutei-Sichot) lists 39 Hebrew volumes and identifies Kehot Publication Society as publisher. | No generated title match | Publisher rights not established; permission required before redistribution | Keep as a high-priority Chabad candidate; contact Kehot or obtain a specific open license |
| Igrot Kodesh | [Chabad.org Torah Texts directory](https://www.chabad.org/torah-texts) lists 30 volumes. | No generated title match | Publisher rights not established; permission required | Request permission or find an explicitly reusable edition |
| Toras Menachem | [Chabad.org Torah Texts directory](https://www.chabad.org/torah-texts) lists 116 volumes. | No generated title match | Publisher rights not established; permission required | Request permission or find an explicitly reusable edition |
| Sifra / Torat Kohanim | Candidate identified in the research plan; not found as an exact title in the current generated inventory. | 0 exact title matches | Unverified | Search Sefaria, Wikisource and other editions; confirm exact recension and rights |
| Sifrei Bamidbar / Devarim / Zuta | Candidate identified in the research plan; not found as exact titles in the current generated inventory. | 0 exact title matches | Unverified | Find editions and confirm coverage/rights |
| Mekhilta DeRabbi Yishmael | Current inventory has Mekhilta DeRabbi Shimon Ben Yochai, which is a distinct work. | No exact title match for DeRabbi Yishmael | Unverified | Locate the correct recension; do not treat the Shimon ben Yochai text as a substitute |
| Zohar | Current inventory has Tikkunei Zohar, a distinct work, but no exact Zohar title match. | 0 exact title matches | Unverified by edition | Audit exact Zohar corpus/volumes and source rights |

## Source terms checked

### Sefaria

Sefaria states that each text version has its own license and that Hebrew and English versions are separate editions. Its Export repository says the per-version license appears in each JSON version's `license` field. Sefaria also says an unknown license should be treated with the same legal requirements as CC-BY-NC unless clarified. The Sefaria links dataset is separately CC-BY and requires attribution.

- [Sefaria licensing guide](https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information)
- [Sefaria-Export LICENSE.md](https://github.com/Sefaria/Sefaria-Export/blob/master/LICENSE.md)
- [Sefaria Copyright and Data Use](https://developers.sefaria.org/docs/usage-of-our-name-and-logo)

### Wikisource

Wikisource's user contributions are generally CC BY-SA 4.0 unless a page specifies otherwise. Its reuse guidance distinguishes underlying public-domain works from licensed transcriptions and warns that the reuser must verify the page's actual rights.

- [Wikisource licensing policy](https://en.wikisource.org/wiki/Wikisource:Licensing)
- [Reusing Wikisource content](https://en.wikisource.org/wiki/Wikisource:Reusing_Wikisource_content)

### Open Siddur

Open Siddur's default content license is CC BY-SA 4.0 unless a work states otherwise; it also accepts CC BY and CC0 contributions. Its terms require attribution for CC licenses and say machine translations/transcriptions must be carefully proofread.

- [Open Siddur Terms of Use](https://opensiddur.org/about-this-project/policies/terms-of-use/)
- [Open Siddur policies](https://opensiddur.org/about-this-project/policies/)

## Important caution

A source page proves that a text is available to read online, not that Iyun may redistribute it. Do not scrape, copy, or publish copyrighted publisher content without permission. Keep every candidate—including unlicensed, abandoned, incomplete or low-value leads—in the internal research backlog, but withhold its content until the exact rights are established.

## Additional halachic Midrash source checks

These findings correct the earlier gap assumption: the works are available through Sefaria, but they were absent from Iyun's generated title index at the baseline snapshot. Four have promising edition-level rights signals; Sifra remains excluded because its sampled Hebrew rights are unknown and it failed the alignment gate.

| Work | Source and edition evidence | Rights signal | Iyun action |
|---|---|---|---|
| Mekhilta DeRabbi Yishmael | [Sefaria text](https://www.sefaria.org/Mekhilta_DeRabbi_Yishmael); the About panel identifies the Beeri Edition, Koren, 2019 | Hebrew CC-BY-NC; Rabbi Shraga Silverstein translation CC-BY | Added to the Halachic Midrash catalog. Eligible under the current non-commercial `allow-nc` policy if the build selects those exact versions and preserves attribution |
| Sifra / Torat Kohanim | [Sefaria text](https://www.sefaria.org/Sifra); the sampled source is Venice 1545 via Wikisource | Hebrew license is inconsistent/unknown across sampled passages; Silverstein translation is CC-BY | **Not added to the catalog.** The first build also failed the strict alignment gate by one English-without-Hebrew slot. Keep withheld until exact rights and alignment are resolved |
| Sifrei Bamidbar | [Sefaria text](https://www.sefaria.org/Sifrei_Bamidbar) | Wikisource Hebrew CC-BY-SA; Silverstein translation CC-BY | Added to the catalog; retain ShareAlike and attribution if this is the selected source |
| Sifrei Devarim | [Sefaria text](https://www.sefaria.org/Sifrei_Devarim) | Available editions include a CC-BY-NC vocalized version, a CC-BY JTS 1969 edition, and a Public Domain Wikisource Hebrew version; translations vary | Added to the catalog; the exact edition must be pinned. Do not assume the merged version has the license of any one source |
| Sifrei Zuta | [Sefaria versions](https://www.sefaria.org/Sifrei_Zuta?tab=versions) | Leipzig 1917 Hebrew version is identified as Public Domain | Added to the catalog; verify the generated file selects this exact edition and preserves the edition credit |

Sefaria's own policy says version and language licenses are separate. The source pages above establish that the texts exist and expose version-specific signals; they do not authorize a blanket import of every version. The CI-generated rights manifest and production `allow-nc` policy remain the publication gate.


## Additional Midrash source reconciliation

Several important Midrashim from the seven-pass candidate list are already in Iyun's generated title index. Do not import duplicates:

| Work | Iyun status | Exact edition/license signal | Action |
|---|---|---|---|
| Yalkut Shimoni on Torah | Already present | Torat Emet Hebrew CC-BY-NC; Sefaria Community Translation CC0 | Keep; allowed under current non-commercial policy with attribution |
| Yalkut Shimoni on Nach | Already present | Hebrew version from Tsel has unknown license; English community translation CC0 | Keep in internal index but production rights gate withholds unknown Hebrew edition |
| Pesikta DeRav Kahana | Already present | Dov Mandelbaum, Oxford manuscript edition, 1987, CC-BY; English community translation CC0 | Keep; preserve attribution |
| Pesikta Rabbati | Already present | OYW Hebrew version identified as Public Domain; English translations vary by version | Keep; verify the exact translation version separately |
| Midrash Lekach Tov / Pesikta Zutarta | Already present | Vilna 1884 edition identified as Public Domain | Treat Pesikta Zutarta as an alternate name, not a second work |
| Midrash Aggadah | Not in current generated title index | Buber, Vienna 1894 edition identified as Public Domain by Sefaria/NLI | Added to the acquisition backlog for the next Midrash batch |

Sources: [Yalkut Shimoni on Torah](https://www.sefaria.org/Yalkut_Shimoni_on_Torah.41?lang=bi&with=About), [Yalkut Shimoni on Nach](https://www.sefaria.org/Yalkut_Shimoni_on_Nach.869.3?lang=bi&with=About), [Pesikta DeRav Kahana](https://www.sefaria.org/Pesikta_DeRav_Kahana.11.12?lang=bi&with=About), [Pesikta Rabbati](https://www.sefaria.org/Pesikta_Rabbati.20.1?lang=bi&with=About), [Midrash Lekach Tov](https://www.sefaria.org/Midrash_Lekach_Tov%2C_Genesis.19.21.1?lang=he&with=About), [Midrash Aggadah](https://www.sefaria.org/Midrash_Aggadah%2C_Genesis.22.10.1?lang=he&with=About).

