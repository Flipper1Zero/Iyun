# Rights baseline and source policy

**Snapshot:** 2026-12-29 05:12:57 UTC. Counts come from the generated library and the current repository rights-classification rules. They are not legal advice and do not replace checking the exact edition.

## Current generated editions by rights class

| Language | Open / PD / CC0 / CC-BY / CC-BY-SA | Non-commercial | Unknown |
|---|---:|---:|---:|
| Hebrew | 1,674 | 341 | 192 |
| English | 842 | 136 | 0 |

Counts are edition-bearing title records with text. Mixed-source records are classified by their most restrictive component, as implemented in `rights-lib.mjs`.

## Current production policy outcome

The Deploy workflow explicitly uses `IYUN_RIGHTS_POLICY=allow-nc`. With the current rights rules and explicit holds:

- Book title records: 2,021 ship, 192 withheld, 1 English-only strip.
- The Arukh HaShulchan split into two part files; both inherit the parent decision.
- Daf records: 35 ship, 1 withheld (Tamid).
- Release-record total, including split parts: 2,058 ship, 193 withheld, 1 strip-English.

The 192 withheld book titles have Hebrew edition rights classified as unknown. The Tamid daf's source metadata leaves Rashi and Tosafot unknown. The English-only hold strips the Soncino English text for Tractate Derekh Eretz Rabbah. This is a computed production-policy result, not a direct check of the currently deployed host.

## First Halachic Midrash batch

| Work | Hebrew edition | English edition | Current rights treatment |
|---|---|---|---|
| Mekhilta DeRabbi Yishmael | CC-BY-NC | CC-BY | Allowed under current non-commercial policy; attribution required |
| Sifrei Bamidbar | CC-BY-SA | CC-BY | Allowed with attribution and ShareAlike compliance |
| Sifrei Devarim | CC0; Public Domain | CC-BY | Allowed with attribution for English |
| Sifrei Zuta | Public Domain | — | Allowed; retain edition credit |

Sifra / Torat Kohanim is not in the catalog. The sampled Hebrew source has unknown rights, and the first attempted build failed the strict alignment gate. It remains withheld pending a rights-cleared and aligned edition.

## Source-policy findings verified against provider documentation

### Sefaria

- Sefaria does not have one blanket text license. Every version has its own license; Hebrew and English are separate editions.
- Sefaria's export repository says the per-version license is in each JSON version's `license` field. The repository's code license does not license the texts.
- Sefaria says unknown-license texts should be treated with the same legal requirements as CC-BY-NC unless clarified.
- Sefaria's links dataset is separately licensed CC-BY and requires attribution.

Sources: [Sefaria licensing guide](https://help.sefaria.org/hc/en-us/articles/18490043237148-How-to-Find-and-Understand-Licensing-or-Copyright-Information), [Sefaria-Export LICENSE.md](https://github.com/Sefaria/Sefaria-Export/blob/master/LICENSE.md), [Sefaria Copyright and Data Use](https://developers.sefaria.org/docs/usage-of-our-name-and-logo).

### Wikisource

- User-contributed transcription/translation content is generally CC BY-SA 4.0 unless a page states otherwise.
- Underlying public-domain works can be reused, but the reuser must verify public-domain status; some pages contain licensed material.
- Preserve attribution and ShareAlike obligations where applicable; inspect the exact page and revision.

Sources: [Wikisource licensing policy](https://en.wikisource.org/wiki/Wikisource:Licensing), [Reusing Wikisource content](https://en.wikisource.org/wiki/Wikisource:Reusing_Wikisource_content).

### Open Siddur

- The project's default content license is CC BY-SA 4.0 unless a work says otherwise.
- CC BY and CC0 are also accepted; attribution is required for CC licenses.
- The project requires source text to be human-created and says machine translations/transcriptions must be carefully proofread.
- Open Siddur's service is described as non-commercial, but the content licenses it accepts allow commercial reuse when their terms are met. Do not confuse the project's organizational character with the license on a specific work.

Sources: [Open Siddur Terms of Use](https://opensiddur.org/about-this-project/policies/terms-of-use/), [Open Siddur policies](https://opensiddur.org/about-this-project/policies/).

### HebrewBooks and Internet Archive

- Both remain discovery leads only in this register. This pass did not establish a blanket redistribution license for their hosted scans or transcriptions.
- A public download, a scan of an old book, or the public-domain status of the underlying author does not by itself establish rights in the digitized edition, added notes, modern typesetting, or translation.
- For each candidate, record the exact scan/edition, source page, stated terms, rights holder and permission evidence. Withhold until verified.

## Required edition record

Every imported edition must preserve: canonical work ID; exact edition/version title; source provider and URL; source identifier/revision; language; license name and license URL; attribution text; source edition metadata; date checked; rights decision; reviewer/approver; import checksum; transformations; and links to the original source.

## Non-negotiable gates

1. No license metadata means unknown, not public domain.
2. A license on source code does not license the text, translation, scan, image, audio, model weights or dataset.
3. CC BY requires attribution; CC BY-SA requires compatible ShareAlike treatment; CC BY-NC is only accepted under Iyun's current non-commercial policy and must be re-evaluated if the business/use model changes.
4. Keep unlicensed candidates in the backlog as research leads, but withhold their content from publication.
5. Preserve source credit and license fields through search, offline packs, export, commentary linking and derivative study tools.
6. No generated Torah text, translation, punctuation or annotation becomes authoritative through automation. Human review gates remain separate from rights gates.
