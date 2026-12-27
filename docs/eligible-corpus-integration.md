# Eligible Bavli machine-review integration

This draft integration is based on `035f68127fe8b316c66bacc2ee30e50c2ba838e5` and only the eligible, previously reviewed uploads at `0563bcd928b884cb7596ebaf09d7c6a06d09a971`. It is not a human sign-off or a deployment.

- 4,749 unique eligible sides reconciled against their independent review evidence.
- 4,744 changed annotation drafts; 5 are already identical on the base.
- 600 unreviewed Bavli sides are deliberately excluded. Yerushalmi remains out of this PR.
- Each change requires the same baseline text hash, a strictly higher draft version, and preservation of human-review fields (none are added). Where the ledger provides original/proposal SHA-256 digests, they were checked against the base and the uploaded candidate. A key-order-only serialization normalization was accepted only when the original digest matched exactly.
- 125 Berakhot sides passed the repository's importer in dry-run mode against the hand-built canonical text. Other sides require the normal build/annotation validation against the canonical generated library before release.
- Raw translation-review records and commentary proposals are preserved on the original review branch; they are not blindly applied to the ordinary translation dataset. The imported annotations contain their own draft English range text. The separate ordinary English source and commentary corrections still require a dedicated source-aligned integration.
- All source gaps and noneligible records remain unchanged. The main branch and live site are unchanged.

The machine-readable reconciliation manifest is `eligible-corpus-integration.json`. It is documentation, not a site input. The existing production draft channel labels machine-assisted material unreviewed; keep the release gate and human sign-off requirements intact. Do not merge or deploy until canonical CI and reader/translation QA pass.

## Integration QA findings

The baseline-token-index coverage check passed for every one of the 4,744 changed drafts. The argument-group unit test initially failed: 265 optional labels on 204 sides violated its existing singleton, 12-range cap, contiguity, or provenance rules. The integration removes only these invalid optional labels, increments the affected draft versions, and records the before/after digests. All range boundaries, role categories, English fields, and valid argument labels remain unchanged. The argument-group test subsequently passed over all 5,349 records; publication-policy (74 assertions) and section-pairing tests passed.

This structural comparison is not a substitute for fresh canonical library validation. The normal source build and browser CI must run on the draft branch before release.
