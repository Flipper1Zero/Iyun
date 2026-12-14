# Punctuation evaluation (Appendix I)

Status: a rule-based baseline and the comparison tools exist. No punctuation model has been run, and nothing here is shipped.

## What was built
- `scripts/editorial/punct-lib.mjs`: a rule-based baseline for sentence ends, question marks, quotation spans and paragraph breaks. The cue lists were written for this project and are not copied from any model. It does not predict commas.
- `scripts/editorial/punct-eval.mjs`: compares the baseline with the existing punctuation layer for Berakhot. Bavli and Yerushalmi are reported separately.
- `scripts/editorial/punct-compare.mjs`: makes a decision sheet of the places where two layers disagree, with the canonical words around each one, and builds a candidate layer from a reviewer's decisions. The candidate stays unreviewed until it is signed with `scripts/editorial/review-layer.mjs`.
- `text-layers.js`: the display layers in the reader (alternate vocalized edition, independent punctuation parts, abbreviation help). Words are anchored by their key plus a short hash of their letters, so a layer made for older text never attaches to a different word.

## Results (Berakhot, 125 amudim, 71,366 words, run locally)
The reference is the Waxman-projected layer in `punctuation/berachot.json`, which is itself machine-made. These numbers are agreement with another machine layer, not accuracy.

| Mark | Baseline marks | Reference marks | F1 exact | F1 within 1 word |
|---|---|---|---|---|
| Sentence end | 2,683 | 8,433 | 0.197 | 0.277 |
| Question | 458 | 909 | 0.083 | 0.105 |
| Quote open | 1,095 | 2,327 | 0.011 | 0.027 |
| Quote close | 1,095 | 2,193 | 0.070 | 0.086 |

The baseline is cautious (precision 0.53 for sentence ends, recall 0.19) and is a starting point only. A real model, or a human-corrected sample, is needed before any of this is useful to readers.

## Yerushalmi
No reference punctuation exists for the Yerushalmi. Only structure was measured (Jerusalem Talmud Berakhot: 40,286 words, 1,284 suggested sentence ends, 31.4 words per sentence). The cue lists were written for Bavli Aramaic, so these numbers say nothing about correctness. The Yerushalmi needs its own cue lists and a checked sample first.

## Not done
- No specialized punctuation model (Talmud Punctuator and similar) was run. Their training-data and model terms are not established.
- No paragraph reference exists, so paragraph breaks have no score.
- No abbreviation expansion beyond a small hand-made list that appears on hover.
- No reviewer has been registered, so no layer can ship.
