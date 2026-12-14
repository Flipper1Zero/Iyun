# Nikud pilot (RDR-03): Berakhot

Status: **measurement only. Nothing from the vocalized source is stored in or shipped by this repo.**

## Method
`scripts/editorial/nikud-pilot.mjs` aligns a locally cloned copy of the Dicta vocalized Bavli (read-only, outside the repo)
with Iyun's canonical Berakhot text word by word (`scripts/editorial/nikud-align-lib.mjs`: strip vowels/punctuation,
LCS alignment per amud). Parenthetical verse citations are excluded from comparison and counted separately.
Output goes to `.cache/` (git-ignored). `scripts/editorial/nikud-sample.mjs` prints a seeded sample of unmatched
canonical words with Iyun's own context for human inspection.

## Results (Berakhot, "maleh" file)
- 65,696 of 68,598 canonical words matched (95.77%); exact-spelling matches 65,215 (maleh) / 60,322 (haser).
- 125 amudim; 1 below 90% (52b, 84.5%); 0 vocalized-only amudim; 2,902 unmatched words.
- Unmatched words (recorded by `scripts/editorial/nikud-pilot.mjs`, run 2026-12-13): **2,670 carry abbreviation marks (׳ ״ ' ") and 232 do not** (92% / 8%). The marked ones are where the editions expand or spell abbreviations differently, so the remaining 232 are the real textual differences to inspect.
- Sampled unmatched words are mostly abbreviations/expansions (ר', ת"ר, א"ל, א"ר, ע"י, הקב"ה, ק"ש) and
  censorship/spelling substitutions (e.g. כוכבים) where the two editions differ.

## Comparison with the earlier 95.03% (Plan App. F4) and what the numbers mean
Both runs use the same Iyun side: 68,598 normalized words (parenthesized text removed). Differences:
| | App. F4 (95.03%) | This pilot (95.77%) |
|---|---|---|
| matching key | exact normalized word | exact **or** spelling-tolerant (yod/vav ignored) so full/defective spelling (maleh/haser) is not an error |
| Dicta parentheses | not removed on Dicta side (70,915 Dicta words) | verse citations removed on both sides, 2,771 citation words counted separately |
| exact-only count | 65,188 (95.03%) | 65,215 exact (95.07%): the replication; the extra 27 come from the Dicta-side citation removal |
| spelling-tolerant | not computed | +481 words (65,696 total, 95.77%) |
So the two agree on the exact measure; the higher figure is the same alignment counted more leniently, not a better result.

**Token alignment is not vocalization accuracy.** A matched word means only that Dicta's vocalized word sits at the same place in the same sequence. It says nothing about whether the vowels are right (Dicta's vocalization is itself machine-assisted and "edited" per its README) and nothing about whether a mismatch is an error in either edition. Vowel correctness would need a human reviewer's sample. The figures are used only to decide where an overlay could be offered.

## Rules for any future display layer
- Alternate, clearly labelled edition; canonical text never mutated; show original where alignment fails.
- Gemara vowels are never applied to Rashi/Tosafot. Copy/share carries attribution.
- Abbreviation-aware matching is a possible improvement; reviewer inspection of low-match amudim is required
  before any overlay is considered.

## Licensing (blocks shipping)
Source README states "CC BY-SA" without a version; reuse terms, attribution form and share-alike effect on the
combined work are unconfirmed. Owner decision: contact Dicta. Until cleared nothing is copied or published.
