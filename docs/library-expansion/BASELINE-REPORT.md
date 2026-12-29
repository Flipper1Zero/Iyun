# Iyun generated library baseline

**Snapshot:** 2026-12-29 04:23:39 UTC  
**Source:** GitHub Actions CI library artifact for PR #330 (documentation-only branch; application source inherited main). This is a reproducible build snapshot from before the four Halachic Midrash catalog additions, not a direct live-host capture. The latest branch now includes those additions and awaits a fresh CI rebuild.

## Counts

| Measure | Count |
|---|---:|
| Top-level catalog entries | 501 |
| Name-resolution queries | 1,856 |
| Generated title-index entries | 2,210 |
| Generated book JSON files (includes split parts) | 2,212 |
| Bavli tractates in daf index | 36 |
| Jerusalem Talmud base-title records | 39 |
| Tosefta base-title records | 61 |
| Yerushalmi commentary title records | 41 |
| Daf/amud records | 5,224 |
| Catalog entries marked unavailable | 13 |
| Commentary-index keys | 234 |
| Titles with Hebrew text | 2,204 |
| Titles with English text | 976 |
| Titles with both languages | 970 |
| Hebrew only | 1,234 |
| English only | 6 |
| Neither language has text | 0 |
| Hebrew text segments | 1,216,032 |
| English text segments | 327,404 |
| Expansion candidates in initial backlog | 181 |
| Resource-register references from the seven-pass report | 875 |
| Distinct exact URLs in resource register | 769 |
| GitHub discovery repositories | 1,534 |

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

The deployment workflow sets `IYUN_PRODUCTION=1` and `IYUN_RIGHTS_POLICY=allow-nc`. Applying the repository's current `rights-lib.mjs` rules and explicit `rights-holds.json` holds to this exact generated snapshot gives:

| Unit | Ship | Withhold | Strip English |
|---|---:|---:|---:|
| Indexed book titles | 2,017 | 192 | 1 |
| Split book-part files (inherited from parent edition) | 2 | 0 | 0 |
| Daf/tractate files | 35 | 1 | 0 |
| **Total release records** | **2,054** | **193** | **1** |

The 192 withheld book titles have Hebrew edition rights classified as unknown under the current policy. The withheld daf is Tamid: its Rashi and Tosafot source fields are absent/unknown. One English layer is stripped by an explicit hold. These are calculated release-policy outcomes, not a direct live-site observation.

The CI artifact's own rights manifest is a non-production `transition` build (production=false): it records 2,247 ship, 1 strip-en, 0 withhold across 2,248 release records. Do not confuse that CI manifest with the production `allow-nc` calculation above.

## Important interpretation

- 2,210 generated title-index entries are not automatically 2,210 unique authored works. A title can represent a volume, commentary, translation, or edition. The master CSV is an edition/title inventory; canonical work deduplication is still required.
- 976 titles have English text; 970 have both Hebrew and English; 1,234 have no English segments. This is title coverage, not a word-level alignment quality score.
- The 501 catalog entries are menu entries, while 2,210 is the generated title index. Neither is a count of unique authored works.
- The build reports 13 unavailable catalog entries. Keep them in the gap backlog.
- The initial 181 candidates are a seed list. Exact/alias matching finds 2 present, 13 possible matches, and 166 not found by the preliminary title matcher. “Not found” is not proof of absence until title variants, collections, volumes, and commentaries are reconciled.
- The 875 research-register rows include repeated references across passes; there are 769 distinct exact URLs. They are not 875 approved integrations.
- The GitHub discovery inventory preserves all 1,534 repositories from the December 28 search snapshot, including empty, forked, abandoned, unlicensed, uncertain, and off-topic results. This is not a census of GitHub or a code/security audit.

## Files in this folder

- `MASTER-INVENTORY.csv`: 2,210 generated title records with language, segment, edition and license metadata; split-book part files are included in segment counts.
- `ACQUISITION-BACKLOG.csv`: 181 candidate works, preliminary title matching, and unverified rights status.
- `RESEARCH-RESOURCE-REGISTER.csv`: 875 tool/dataset/platform references from the seven-pass report.
- `GITHUB-RESEARCH-INVENTORY.csv`: all 1,534 repository discovery rows.
- `RIGHTS-BASELINE.md`: rights-class and source-policy detail.
- `RIGHTS-HOLD-INVENTORY.csv`: 192 Hebrew edition records withheld because their license is unknown under the production policy.
- `KNOWN-GAPS.csv`: 18 known/unresolved catalog, daf and core-corpus gaps.
- `VERIFIED-SOURCE-LEADS.md`: source availability and licensing checks for priority candidates.
- `CATEGORY-COVERAGE.md`: menu category coverage and known limitations.
- `IMPORT-PLAN.md`: staged import and validation sequence.
- `scripts/research/build-library-inventory.mjs`: reproducible inventory generator that includes split book parts.
- CI artifact `iyun-library-inventory`: generated CSV and summary for the exact build.

## Limits

- This baseline was generated before the five Halachic Midrash catalog additions. The current PR branch contains those catalog changes and the reproducible inventory generator; its latest CI build is the new validation gate.
- Category-level generated coverage still needs a deterministic catalog-to-title join; do not infer exact category completeness from broad Sefaria tags.
- The generated index has 39 Jerusalem Talmud base titles and 61 Tosefta base titles, but section-level completeness still needs checking.
- Candidate matching is preliminary and must be manually reconciled.
- The rights-policy totals above are computed using the current rights implementation and holds; run the production build before any deployment to regenerate the authoritative release manifest.
- No live deployment has occurred. Four new Halachic Midrash catalog entries are on the branch and await CI build plus production rights filtering; Sifra remains a held research candidate.
