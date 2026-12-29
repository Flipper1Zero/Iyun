# Additional source audit — Open Siddur, NLI and Wikisource

Checked: 2026-12-29

This is a source-discovery and rights workflow audit. It does not authorize bulk imports by itself.

## 1. Open Siddur Project

### What exists
- Project website describes itself as a community-built, open-access archive of Jewish prayer and liturgical resources.
- The public GitHub repository `opensiddur/opensiddur` is primarily the platform/toolkit (TEI-based schema, backend and frontend), not a full text export. Its README says contributed texts are distributed through `opensiddur.org`.
- The repository's `PERMISSIVE` file applies to that repository's source-code distribution; it is not a blanket license for every liturgical text hosted on the website.
- The project copyright policy identifies CC BY-SA 4.0, CC BY 4.0 and CC0 as its content-license options. The Terms of Use require attribution, and modified CC BY-SA content must remain CC BY-SA 4.0 or later.
- The Terms of Use explicitly state that the project will not publish source content generated as the result of an AI/LLM prompt. Machine translations/transcriptions must be carefully proofread.

### Iyun decision
- Treat Open Siddur as a high-value source for siddurim, machzorim, haggadot, piyut, nuschaot, minhagim, translations and liturgical annotations.
- Do not import the code repository as if it were the text corpus.
- Enumerate the actual website content and capture each item's own license, contributor/author credits, source links, and revision/history link.
- Import only individual works whose displayed license and provenance are compatible with Iyun's distribution model. Preserve CC BY-SA share-alike where required.
- Do not ingest AI-generated source text from Open Siddur; retain the human-reviewed source and its history.

Sources:
- https://github.com/opensiddur/opensiddur
- https://opensiddur.org/about-this-project/policies/copyright-policy/
- https://opensiddur.org/about-this-project/policies/terms-of-use/
- https://app.opensiddur.org/v1/api-docs

## 2. National Library of Israel (NLI)

### What exists
- NLI provides a Search API for bibliographic discovery. It supports title/creator/language/date filters, book/manuscript material types, online-access filters, pagination (up to 50 results per page) and count mode.
- API use requires a key. The documentation describes a guest key with limited query permissions; production-scale discovery should use a registered key rather than relying on a shared guest quota.
- Search results expose a RecordId. The IIIF Presentation API manifest can then expose item metadata and page/image sequence; the IIIF Image API serves the digital page images.
- NLI explicitly says it does not own copyright in all collection items. Per-record "Possible uses" and rights/contract terms govern reuse. Manuscripts may have collection-owner restrictions; online visibility does not grant redistribution permission.

### Iyun decision
- Use NLI first for title/author/edition discovery, publication dates, manuscript witnesses, stable record IDs and links to digitized scans.
- Build a metadata-only NLI crosswalk for the high-priority backlog. Capture NLI RecordId, title, creator, date, language, material type, availability, rights statement, credit line and IIIF manifest URL.
- Do not download/import page images or OCR/transcriptions into Iyun unless the item-level terms permit that exact use.
- Where rights are unclear, retain only bibliographic metadata and a link to the NLI viewer; request permission from the actual rights holder/collection owner if needed.

Sources:
- https://www.nli.org.il/en/research-and-teach/open-library/search-api
- https://www.nli.org.il/en/research-and-teach/open-library/search-api/user-help
- https://www.nli.org.il/en/research-and-teach/open-library/presentation-api
- https://www.nli.org.il/en/research-and-teach/open-library
- https://www.nli.org.il/en/at-your-service/copyright-service
- https://www.nli.org.il/en/discover/manuscripts/hebrew-manuscripts/terms-of-use

## 3. Wikisource

### What exists
- Wikisource content can be reused, but each work/page must be checked for whether the underlying work is public domain or the transcription is separately licensed.
- Wikisource's reuse guidance says public-domain works may be reused, while licensed works require compliance with the specific license; many user-contributed works use CC BY-SA/GFDL terms.
- A public-domain author does not automatically make every modern edition, translation, introduction, notes apparatus or editorial contribution public domain.

### Iyun decision
- Use Hebrew Wikisource as a major discovery and acquisition source for older Hebrew editions and transcriptions.
- Record the exact page/revision, source scan/edition, author/editor, license, attribution and any ShareAlike requirement.
- Prefer verified PD texts where available; use CC BY-SA transcriptions only when Iyun can preserve the required attribution and compatible share-alike terms.
- Do not assume the Wikisource project-wide license overrides an individual page's stated status.

Source:
- https://en.wikisource.org/wiki/Wikisource:REUSE

## 4. Source acquisition order

1. Sefaria-Export: canonical index, version metadata and existing Iyun build source.
2. TorahLM download: secondary text/segment cross-check only; its upstream licenses remain in force.
3. Open Siddur: liturgical corpus and item-level CC/PD metadata.
4. Wikisource: PD/open Hebrew text editions with page-level provenance.
5. NLI: bibliographic/manuscript discovery and rights-aware links; metadata first.
6. HebrewBooks and commercial libraries: discovery and user-facing links unless the exact digitized edition has reuse permission.

## 5. Next engineering task

Implement an additional-source discovery register, not a bulk scraper:
- A provider adapter for Open Siddur that enumerates published items and extracts per-item license/author/history links.
- An NLI metadata-only adapter that requires `NLI_API_KEY` from the environment, paginates search results, and stores RecordId + rights/IIIF metadata; no API key is committed.
- A Wikisource discovery adapter that stores page title, revision ID, source edition and page-level license/PD status.
- A common source-record schema that links each discovered item to a canonical Iyun work without treating an edition or volume as a separate work.
- CI tests for fail-closed rights handling and attribution completeness.

No bulk text import should be enabled by these discovery adapters until exact rights, text completeness and editorial quality have been reviewed.


## 6. Executed Open Siddur TEI inventory — 2026-12-29

The first full TEI project inventory is complete. The pinned `opensiddur-projects` snapshot contains 5,750 project headers grouped into 4,562 canonical work identifiers. 5,681 projects contain local text; 833 are in core liturgy/Tanakh/prayer categories. The first candidate filter surfaced 47 unmatched leads for human review, and the title-only matcher found 24 exact Iyun matches. These are source projects and edition/language variants, not 5,750 unique sefarim.

The 47 leads include Asher Selichoth (Hebrew/English), an expanded Siddur Ashkenaz, two historic Haggadah editions, JPS 1917, the Leningrad Codex, Miqra al pi ha-Masorah and individual piyyutim/tehinot. They are not imported yet. The project-kind parser's repository-slug false positive has been fixed and regression-tested.

The complete findings are in `OPENSIDDUR-TEI-FINDINGS.md`; the 47-row extract is retained as a short-lived CI artifact and can be regenerated from the pinned source commit.

NLI metadata discovery has **not** been run yet: its Search API requires an API key. No key is stored in the repository or guessed. The adapter should use a user-provided `NLI_API_KEY` and store bibliographic metadata/rights links only, not manuscript images or OCR.
