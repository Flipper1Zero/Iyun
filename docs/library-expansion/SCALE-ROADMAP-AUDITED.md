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
