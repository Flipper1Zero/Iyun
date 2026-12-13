# Nikud pilot (RDR-03) — Berakhot

Status: **measurement only. Nothing from the vocalized source is stored in or shipped by this repo.**

## Method
`scripts/nikud-pilot.mjs` aligns a locally cloned copy of the Dicta vocalized Bavli (read-only, outside the repo)
with Iyun's canonical Berakhot text word by word (`scripts/nikud-align-lib.mjs`: strip vowels/punctuation,
LCS alignment per amud). Parenthetical verse citations are excluded from comparison and counted separately.
Output goes to `.cache/` (git-ignored). `scripts/nikud-sample.mjs` prints a seeded sample of unmatched
canonical words with Iyun's own context for human inspection.

## Results (Berakhot, "maleh" file)
- 65,696 of 68,598 canonical words matched (95.77%); exact-spelling matches 65,215 (maleh) / 60,322 (haser).
- 125 amudim; 1 below 90% (52b, 84.5%); 0 vocalized-only amudim; 2,902 unmatched words.
- Sampled unmatched words are mostly abbreviations/expansions (ר', ת"ר, א"ל, א"ר, ע"י, הקב"ה, ק"ש) and
  censorship/spelling substitutions (e.g. כוכבים) where the two editions differ.

## Rules for any future display layer
- Alternate, clearly labelled edition; canonical text never mutated; show original where alignment fails.
- Gemara vowels are never applied to Rashi/Tosafot. Copy/share carries attribution.
- Abbreviation-aware matching is a possible improvement; reviewer inspection of low-match amudim is required
  before any overlay is considered.

## Licensing (blocks shipping)
Source README states "CC BY-SA" without a version; reuse terms, attribution form and share-alike effect on the
combined work are unconfirmed. Owner decision: contact Dicta. Until cleared nothing is copied or published.
