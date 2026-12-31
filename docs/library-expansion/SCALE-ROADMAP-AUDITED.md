# Library scale roadmap — 2026-12-29

Baseline: PR #336 merged at bf06a98b3b61e350b87b8bb40def3cb4f3f8af40; CI 1324 passed all nine jobs. Use its inventory artifact 18177905604 and production daf coverage artifact 18176933149; do not substitute the older committed inventory for the new baseline. Live deployment is separate.

## Execution order
1. Record unique readable canonical works, Hebrew/English coverage, segments, and production rights-filtered counts from the generated artifacts. Target ten times the baseline unique readable works, not ten times catalog entries; report feasibility rather than promising a number.
2. Reconcile the pinned Sefaria index with existing canonical IDs, aliases, parent/child works and editions. Prioritize missing core daf commentary, then Halacha, Tanakh, Mishnah, Yerushalmi, Midrash, Mussar, Chassidus, Kabbalah, Responsa and liturgy.
3. Resolve exact source editions for 181 reported Tosafot gaps, three Rashi/Rashbam gaps, and 14 missing Ein Mishpat tractate files. Recheck against latest coverage; distinguish legitimate printed absences from ingestion defects.
4. Audit version rights and attribution before importing; stage unknown or restricted editions separately. Never infer a license from merged files, a repository license, or another language.
5. Import small batches with stable references, source hashes, completeness checks, and explicit partial-language status. Preserve existing annotations, bookmarks, and citations.
6. Run existing library, rights, alignment, marks, commentary, search, offline, browser and release tests; compare production coverage and asset sizes. Publish only after gates pass.
7. Expand other source adapters only after source-specific rights and structural tests; no unapproved spending or changes to deployment configuration.

## Plan audit
- P0: title inflation and duplicate editions: count stable canonical IDs with actual segments, not catalog rows. Report language and completeness separately.
- P0: mixed-license merged exports: use exact version records and preserve attribution; unknown stays withheld.
- P0: false daf gaps: verify printed/source coverage before claiming missing text; no fabricated Torah.
- P1: normalization collisions: exact title and source ID reconciliation; fuzzy matches require review.
- P1: rate limits and storage: use pinned bulk export, bounded batches, cache, retry/backoff and resumable checkpoints; do not fetch entire 26GB export blindly.
- P1: production size and offline regression: measure bytes and latency; retain lazy loading and rollback.
- P1: stale baseline: require artifact commit and policy provenance.
- P1: deployment: manual approved workflow, verify live version and smoke tests; do not bypass release controls.

Source: https://github.com/Sefaria/Sefaria-Export/blob/master/LICENSE.md and https://github.com/Sefaria/Sefaria-Export . The tenfold goal is conditional on lawful source availability and infrastructure capacity.

## Measured baseline and feasibility
Post-336 generated artifact 18177905604 (CI 1324): 2,341 stable readable book IDs, 2,341 with Hebrew, 1,024 with any English, 1,317 Hebrew-only; 1,512,495 Hebrew and 334,049 English segments. These are **build-tree**, not production, counts. The build-tree arithmetic target is 23,410 records; the production target must be recalculated from a production distribution. Pinned source index (artifact 18177656981) has 6,468 normalized titles and 4,127 unmatched candidates: even importing all would not meet the build-tree tenfold target, and alias/rights filtering reduces that ceiling further. More lawful sources and a capacity plan are essential.

Rights audit 18175938642: 340 exact version headers across 50 priority titles, 131 open, 7 noncommercial, 202 unknown/restricted. A license header is an eligibility screen, not proof of text completeness. New CI artifacts include a production-dist inventory and scale report, generated after applying the existing allow-nc publication gate. No policy is relaxed.

Production daf coverage artifact 18176933149 confirms 5,332 amud records; 5,329 with Rashi/Rashbam, 5,151 with Tosafot. The 184 gaps are investigation candidates rather than confirmed omissions. 

## First exact-edition implementation batch
The following seven titles are absent from the post-336 inventory (also checked normalized Hebrew title candidates). They have exact Hebrew editions with allow-nc-eligible headers. Add only these seven, using pinned exact URLs and rechecking full source metadata, language, nonempty text, and source-text SHA-256 on every build. No merged fallback. English remains optional and subject to existing alignment/rights gates. A passed full production build and production inventory are necessary before claiming the additions are shipped.
- Likkutei Torah — Kehot Publication Society; CC-BY-NC.
- Torah Ohr — Kehot Publication Society; CC-BY-NC.
- Sefer HaMiddot — Sefer HaMidot, Moghilev, 1811; Public Domain.
- Likutei Halakhot — Likutey Halakhot, Breslov Research Institute. Jerusalem-New York, 2019; CC-BY-NC.
- Guide for the Perplexed — Moreh Nevuchim, translated by Ibn Tibon; Public Domain.
- Akeidat Yitzchak — Akeidat Yitzchak, Pressburg 1849; Public Domain.
- Sefer HaIkkarim — Sefer Ha-'ikkarim; CC-BY.

Beit Yosef consists of multiple separately licensed component editions; defer until coverage and merge provenance can be verified. The ten remaining missing priority works have no allow-nc-eligible Hebrew edition in the audited headers; keep them in the acquisition queue, not public imports. No assumption that English-only coverage substitutes for a Hebrew edition.

## Daf gap implementation
The 184 observed missing-layer pages now get an automated triage comparing identical amud slots in the prefilter source book and public rights-filtered book. It labels reader-layer candidates, rights-withheld sources, missing source/index candidates, unexpected source shapes, or empty-source pages that require printed-edition review. A positive source match is not a license to reconstruct a page; fix only after checking intended edition, structure and actual output. The triage is exported as DAF-GAP-TRIAGE.csv in the existing artifact.

## Second acquisition batch
Forty exact unmatched titles from artifact 18177656981 in five major Bavli commentary families: Piskei Tosafot, Chiddushei Ramban, Tosafot Rid, Shita Mekubetzet, Meiri. The selection prioritizes frequently studied tractates and excludes the already audited priority titles. The next CI audit reads bounded version headers, excludes merged and non-Hebrew editions, rejects ambiguous normalized title matching and language/edition mismatches, and generates a separate artifact. These are candidates, not imported titles. The margin titles Ein Mishpat / Ner Mitzvah and Mesorat HaShas are not present as unmatched exact candidate titles in this index; investigate other licensed margin sources separately.

## Missing margin acquisition
Existing importer `scripts/build/import-wikisource-margins.mjs` uses Hebrew Wikisource's CC BY-SA digitization and the existing NOTICE attribution. A bounded pilot stages the first 12 amudim each of Bava Kamma, Nedarim and Chullin (three of the 14 lacking files). New strict mode requires a unique matching context, withholds partial pages, records hashes of exact downloaded page and chapter wikitext, and prevents limited runs overwriting public data. Staged candidates are an artifact only; an editorial anchor check and complete legal provenance review are required before publication. Failed source retrieval is reported separately and does not block unrelated build tests.

## Critical audit correction: copied daf commentary rights
The post-336 inventory attributes Tosafot on Shabbat to a mixed unknown/Public Domain edition; Sanhedrin Rashi and Tosafot use CC BY-SA digitizations. The daf generator copied those book records while presenting a generic public-domain Vilna credit. Production now applies the actual copied book's rights decision to each Rashi/Rashbam/Tosafot layer, removes unapproved commentary without removing the Gemara, strips unapproved English, emits the actual edition/license attribution and records the per-book decision in the public manifest. This may reduce displayed Tosafot coverage for Shabbat until a complete permitted exact edition is independently verified. The transition build and existing canonical Gemara word keys are unchanged. Berakhot's hand-built reader is separate and needs a separate provenance audit.

Add Tosafot on Shabbat as an existing-title rights-repair target to batch 02 (40 missing candidates plus one repair). Do not substitute a new edition until the exact full text and coverage are inspected.
