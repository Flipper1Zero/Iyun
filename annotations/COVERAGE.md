# Shakla v'Tarya coverage

Every daf of the Babylonian Talmud (37 tractates, 5,349 dapim) has a draft of word ranges. Each range has one of six argument roles and a short explanation in our own words.

| Status   | Dapim |
| -------- | ----: |
| Draft    | 5,349 |
| Reviewed |     0 |
| Missing  |     0 |

All of these are machine-assisted drafts. No person has checked them yet, and a draft stays a draft until a named reviewer signs it off with `npm run annotations:signoff`. Expect wrong role labels and loose explanations, especially in long back-and-forth passages.

To see current counts, run `npm run annotations:worklist -- --all=1`. To check hashes, range validity and word coverage, run `npm run verify:annotations`.

## Quality passes brought in from the old review branch (2026-12-21)

The branch `codex/shakla-quality-review` (pull request 1, an unrelated history, never merged) held a range-by-range reading of the drafts. It was brought in as data only, with `node scripts/editorial/apply-review-uploads.mjs`, which takes the highest-version record per daf that still validates against the text the reader shows and never marks anything reviewed.

| What | Dapim |
| ---- | ----: |
| Taken from the review uploads (versions 2 to 4) | 5,223 |
| Taken from the branch's own annotation files (no upload for that daf) | 7 |
| Kept as on main (no newer version exists) | 119 |

Every record is still a draft. These are machine-assisted quality checks (a source-check of ranges and explanations against the Vilna Hebrew and the licensed English), not editorial approval: the two-reviewer requirement and the ledger are untouched and no record carries a reviewer. Berakhot 2a to 64a and Shabbat to 123b had the fullest passes; the other tractates were read from source in batches.

## Argument groups (derived, unreviewed)

Each range may carry an optional `arg` label so the reader can tint the rest of the exchange that is being read. `node scripts/editorial/derive-arguments.mjs` derives them from the sequence of roles alone: a statement after a non-statement, or a question after an answer or defense, opens a new group; groups of one range or of more than 12 ranges are left unlabelled. 115,626 of 124,994 ranges are labelled in 29,265 groups. The record says how they were made (`argSource`) and its version was raised. They are a machine rule, not a reading of the sugya, and a reviewer's sign-off covers them like the rest of the record.

## Yerushalmi

The Bavli coverage figures above do not include the Yerushalmi. Its source editions use a separate numbering scheme. Inventory built reader sections with `npm run annotations:worklist -- --corpus=yerushalmi --list=1`. This is a missing-work inventory only; it does not create drafts, infer perek/halachah mappings or record human approvals. Verify edition mapping and create a separate validated annotation schema and signed review workflow before publishing any Yerushalmi markup.
