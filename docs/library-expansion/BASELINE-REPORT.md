# Iyun generated library baseline

**Snapshot:** 2026-12-29 04:23:39 UTC  
**Source:** GitHub Actions CI library artifact for PR #330 (docs-only branch; app source inherited main). This is a reproducible CI build snapshot, not a live-host capture.

## Counts

| Measure | Count |
|---|---:|
| Catalog Entries | 501 |
| Name Resolution Queries | 1,856 |
| Generated Title Index Entries | 2,210 |
| Generated Book Json Files | 2,212 |
| Bavli Tractates In Daf Index | 36 |
| Daf Amud Records | 5,224 |
| Catalog Entries Marked Unavailable | 13 |
| Commentary Index Keys | 234 |
| Titles With Hebrew | 2,203 |
| Titles With English | 975 |
| Titles With Both | 969 |
| Titles Hebrew Only | 1,234 |
| Titles English Only | 6 |
| Titles With Neither | 1 |
| Hebrew Text Segments | 1,190,767 |
| English Text Segments | 327,174 |
| Candidate Acquisition Works | 181 |
| Resource Register Rows | 875 |
| Github Discovery Rows | 1,534 |

## Daf layer coverage

| Layer | Amud records with data | Missing |
|---|---:|---:|
| Mishnah | 216 | 5,008 |
| Gemara | 5,212 | 12 |
| Rashi | 5,204 | 20 |
| Tosafot | 5,038 | 186 |
| Translations | 5,224 | 0 |

## Important interpretation

- 2,210 generated title-index entries are not automatically 2,210 unique authored works: a title can be a volume, commentary, translation or edition. The CSV preserves edition-level metadata and needs canonical work reconciliation.
- 975 titles have English text; 969 have both Hebrew and English; 1,234 have no English segments. This is title coverage, not a word-level alignment quality score.
- 189 amud records lack either Rashi or Tosafot; the layer counts above distinguish them. Missing material must be sourced and rights-checked, not filled by generation.
- The build reports 13 unavailable catalog entries; preserve these as known gaps and investigate exact sources.
- Rights are not inferred from raw license strings. Production publication must follow the repository rights manifest and exact edition policy.

## Limits

- This artifact is a CI build for the docs-only PR branch, not a fresh deployment or a direct live-host download.
- The rights manifest was not included in the CI artifact; raw source license labels do not equal publication decisions.
- Catalog title matches are preliminary; possible matches require human reconciliation.
- Resource-register rows preserve report leads; reported license signals are not independently reverified.
- The GitHub discovery inventory is the December 28 search snapshot and is not a census of GitHub.

## Files

- `MASTER-INVENTORY.csv`: 2,210 generated text titles with edition, language and segment metadata.
- `ACQUISITION-BACKLOG.csv`: 160 candidate works from the expansion taxonomy, with preliminary matching only.
- `RESEARCH-RESOURCE-REGISTER.csv`: linked tools, datasets and platforms retained from the seven-pass research report.
- `GITHUB-RESEARCH-INVENTORY.csv`: parsed expanded GitHub discovery inventory; check row count against the source report before treating it as complete.