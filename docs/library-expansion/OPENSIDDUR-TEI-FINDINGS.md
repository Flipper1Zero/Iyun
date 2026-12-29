# Open Siddur corpus audit — 2026-12-29

## Source snapshot

- Repository: https://github.com/opensiddur/opensiddur-projects.git
- Pinned commit: `aae0b6f3f6076f483ea97eaf2918cddfc71adcb6` (2026-12-23T23:26:11-05:00)
- Parsed TEI project headers: **5,750 projects**
- Canonical work identifiers after collapsing language/version URNs: **4,562**
- XML files inspected: **23,761** (177,229,676 bytes)
- Projects with local text content: **5,681**
- Core liturgy / Tanakh / prayer projects: **833**
- Exact title matches against Iyun: **24** (exact-title heuristic only)
- Shortlisted import leads for human review: **47**

## License screening

| TEI license class | Project count | Iyun treatment |
|---|---:|---|
| CC BY-SA | 4,090 | Candidate only; preserve attribution and ShareAlike; inspect underlying edition rights |
| CC BY | 90 | Candidate only; preserve attribution and inspect underlying edition rights |
| Public Domain / CC0 | 252 | Strongest candidates, but verify source edition, scan/editorial additions and provenance |
| Other / unclassified | 1,318 | Hold; never infer permission from public access |

The TEI license is not automatically a grant for every underlying source or edition. Modern editions, translations and editorial material require their own rights review. Composite/transclusion projects need their referenced content resolved before import.

## High-value leads from the 47-row shortlist

| Candidate | What it may add | Current decision |
|---|---|---|
| Asher Selichoth (Hebrew + English, 1912) | A substantial Selichot collection; approximately 360k Hebrew and 460k English characters in the source project | High-priority edition review; verify actual text, completeness, attribution and underlying 1912 edition |
| Expanded Siddur Ashkenaz | A large expanded Ashkenazi prayer-book edition (about 260k Hebrew characters) | Compare against Iyun's existing Siddur Ashkenaz before treating it as a distinct edition or import |
| Historic Haggadot (Heidenheim 1822; Sommerhausen 1842) | Additional historic Haggadah witnesses and commentary/ordering variants | Compare against existing Pesach Haggadah; treat as editions, not duplicate canonical works |
| JPS 1917 / “The Holy Scriptures” | Large English Tanakh translation (about 3.25m characters) | Iyun already has Tanakh book texts; check whether this is a missing translation/edition rather than a new work |
| Unicode/XML Leningrad Codex | Large Hebrew Masoretic base text (about 2.85m characters) | Compare against current Hebrew Tanakh text; likely an edition-level improvement, not a new work |
| Miqra al pi ha-Masorah | Large Hebrew Masoretic text (about 3.21m characters) | Compare segment coverage and exact edition rights; likely alternate edition |
| Chumash | A substantial Torah-only collection (about 71k characters) | Do not add as a new authored work until schema shows whether it is a collection/view over existing Torah books |
| Additional fast-day prayers, piyyutim and tehinot | Smaller historical liturgical texts in Hebrew, English, German, Yiddish and Latin | Keep as individual source records; import selectively after language, attribution and rights review |

The 47-row candidate extract was generated as a CI artifact. It includes source title, language, author, publication year, TEI license, text size and source slug. It is regenerated from the pinned source repository by the audit script.

## Important taxonomy correction

The first parser classified some projects as “siddur” because their source slugs contain the word `opensiddur` (for example `chumash-opensiddur-he`). The classifier now removes the repository-brand substring before assigning the work type. Regression tests cover Chumash, Asher Selichoth, a true siddur and a piyyut. This affects taxonomy and priority labels, not the raw source text or rights fields.

## Next actions

1. Add alias-aware matching for Tanakh/WLC/JPS/Miqra, Siddur Ashkenaz and Haggadah editions.
2. Inspect the seven highest-value text candidates against source structure and the Iyun equivalent; compare segment/chapter coverage rather than character counts alone.
3. Preserve exact per-project attribution, TEI license and source revision in Iyun's edition records.
4. Import only after rights, completeness and editorial checks pass. No automatic bulk import is authorized by this discovery report.
