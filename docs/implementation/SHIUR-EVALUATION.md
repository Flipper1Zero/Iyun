# Synthetic shiur evaluation

Run `npm run test:shiur-metrics` with Node 24. The test uses two slices of the bundled Berakhot text with an artificial pause in the reading for English words. Each source word has a known synthetic timestamp. The harness pairs direct matcher output to those input times. It excludes interpolation. The existing matcher suite separately checks decoys, corrections and unrelated speech.

Count coverage over all expected positions. Count wrong pages over assigned positions and wrong segments over assignments on the correct page. This fixture uses a page-local word index as its segment. Only correct locations contribute to absolute timing error. The 95th percentile uses nearest rank. An empty denominator yields null. Identical synthetic timestamps cannot establish audio timing accuracy. Use the separate shifted, missing and wrong-location cases to check the arithmetic.

For transcript metrics, compare pre-segmented cue pairs with an explicit language and numeric speaker slot. Use NFC and whitespace-separated words. Character error uses Unicode code points without whitespace, with punctuation and marks retained. Sum edit distances and reference lengths within each group before division. Insertion-only cues contribute errors even when the reference is empty. No grouping field implies an inferred language, identity or speaker. No transcript content is returned.

This is a synthetic harness. It never opens recordings, contacts a provider or changes review state. A real benchmark needs consent, separate rights for the source and derivatives, reviewed speaker and language labels, an independent timestamp reference, tests for accents, noise and interruptions, and human review. Keep private media out of this repository.
