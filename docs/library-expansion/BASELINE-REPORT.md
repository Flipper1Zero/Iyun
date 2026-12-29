# Iyun generated library baseline

**Snapshot:** 2026-12-29 05:12:57 UTC  
**Source:** GitHub Actions CI library artifact for PR #330, after the first four-work Halachic Midrash batch. This is a reproducible CI build snapshot, not a direct live-host capture.

## Counts

| Measure | Count |
|---|---:|
| Top-level catalog entries | 505 |
| Expanded catalog entries including collection/volume children | 544 |
| Name-resolution queries | 1,860 |
| Generated title-index entries | 2,214 |
| Generated book JSON files (includes split parts) | 2,216 |
| Bavli tractates in daf index | 36 |
| Daf/amud records | 5,224 |
| Catalog entries marked unavailable | 13 |
| Commentary index | 346 commentaries across 37 tractates |
| Titles with Hebrew text | 2,208 |
| Titles with English text | 979 |
| Titles with both languages | 973 |
| Hebrew only | 1,235 |
| English only | 6 |
| Neither language has text | 0 |
| Hebrew text segments | 1,221,453 |
| English text segments | 331,932 |
| Expansion candidates in acquisition backlog | 181 |
| Resource-register references from seven-pass report | 875 |
| Distinct exact URLs in resource register | 769 |
| GitHub discovery repositories | 1,534 |

The build processed 2,215 candidate book entries, wrote 2,214 generated title records, skipped one title with no text (`Gray Matter IV`), and reported zero build errors.

## First Halachic Midrash batch

Four new works now resolve in the generated index:

| Work | Hebrew edition license | English edition license | Text segments (Hebrew / English) |
|---|---|---|---:|
| Mekhilta DeRabbi Yishmael | CC-BY-NC | CC-BY | 2,043 / 1,945 |
| Sifrei Bamidbar | CC-BY-SA | CC-BY | 295 / 291 |
| Sifrei Devarim | CC0; Public Domain | CC-BY | 2,357 / 2,292 |
| Sifrei Zuta | Public Domain | — | 726 / 0 |

All four passed catalog resolution, alignment, mark-cleanup and annotation validation. Sifra / Torat Kohanim remains outside the catalog: the sampled Hebrew source has unknown rights and failed the strict alignment check by one English-without-Hebrew slot.

## Daf layer coverage

| Layer | Amud records with data | Missing |
|---|---:|---:|
| Mishnah at the head of the amud | 216 | 5,008 |
| Gemara | 5,212 | 12 |
| Rashi | 5,204 | 20 |
| Tosafot | 5,038 | 186 |
| Translation entries | 5,224 | 0 |

189 amud records lack at least one of Rashi or Tosafot. These are source-coverage gaps, not permission to synthesize replacement commentary.

## Production rights policy calculation

The deployment workflow uses `IYUN_PRODUCTION=1` and `IYUN_RIGHTS_POLICY=allow-nc`. Applying the repository's current rights rules and explicit holds to this generated snapshot gives:

| Unit | Ship | Withhold | Strip English |
|---|---:|---:|---:|
| Indexed book titles | 2,021 | 192 | 1 |
| Split book-part files (inherited from parent edition) | 2 | 0 | 0 |
| Daf/tractate files | 35 | 1 | 0 |
| **Total release records** | **2,058** | **193** | **1** |

The 192 withheld book titles have Hebrew edition rights classified as unknown under the current policy. The withheld daf is Tamid: its Rashi and Tosafot source fields are absent/unknown. One English layer is stripped by an explicit hold. These are computed production-policy outcomes, not a direct live-site observation.

The CI artifact's own rights manifest is a non-production `transition` build: it records 2,251 ship, 1 English layer withheld, and 0 books withheld across 2,252 release records. Do not confuse that CI manifest with the production `allow-nc` calculation above.

## Important interpretation

- 2,214 generated title-index entries are not automatically 2,214 unique authored works. A title can represent a volume, commentary, translation, or edition. The master CSV is an edition/title inventory; canonical work deduplication is still required.
- 979 titles have English text; 973 have both Hebrew and English; 1,235 have no English segments. This is title coverage, not a word-level alignment quality score.
- The 505 catalog entries are menu entries; the build expands them to 544 resolved entries when collection/volume children are included. Neither count is a count of unique authored works.
- The build reports 13 unavailable catalog entries. Keep them in the gap backlog.
- The initial 181 candidates are a seed list. Exact/alias matching is preliminary; “not found” is not proof of absence until title variants, collections, volumes, and commentaries are reconciled.
- The 875 research-register rows include repeated references across passes; there are 769 distinct exact URLs. They are not 875 approved integrations.
- The GitHub discovery inventory preserves all 1,534 repositories from the December 28 search snapshot, including empty, forked, abandoned, unlicensed, uncertain, and off-topic results. This is not a census of GitHub or a code/security audit.

## Files in this folder

- `MASTER-INVENTORY.csv`: 2,214 generated title records with language, segment, edition and license metadata, including split-book parts.
- `ACQUISITION-BACKLOG.csv`: 181 candidate works, preliminary title matching, source and rights status.
- `RESEARCH-RESOURCE-REGISTER.csv`: 875 tool/dataset/platform references from the seven-pass report.
- `GITHUB-RESEARCH-INVENTORY.csv`: all 1,534 repository discovery rows.
- `RIGHTS-HOLD-INVENTORY.csv`: 192 Hebrew edition records withheld because their license is unknown under the production policy.
- `KNOWN-GAPS.csv`: 18 known/unresolved catalog, daf and core-corpus gaps.
- `RIGHTS-BASELINE.md`: rights-class and source-policy detail.
- `VERIFIED-SOURCE-LEADS.md`: source availability and licensing checks for priority candidates.
- `IMPORT-PLAN.md`: staged import and validation sequence.
- `scripts/research/build-library-inventory.mjs`: reproducible inventory generator that includes split book parts.
- CI artifact `iyun-library-inventory`: generated CSV and summary for the exact build.

## Limits

- This is a reproducible CI build, not a direct production R2 capture.
- Category-level generated coverage still needs a deterministic catalog-to-title join; do not infer exact category completeness from broad Sefaria tags.
- The generated index has 39 Jerusalem Talmud base titles and 61 Tosefta base titles, but section-level completeness still needs checking.
- Candidate matching is preliminary and must be manually reconciled.
- The rights-policy totals above are computed using the current rights implementation and holds; run the production build before any deployment to regenerate the authoritative release manifest.
- No live deployment has occurred. The four new Halachic Midrash entries are on the PR branch only.
