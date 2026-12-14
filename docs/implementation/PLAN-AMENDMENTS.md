# Amendments to Master Plan v2.1 (local; the Google Doc has NOT been edited)

Paste these into the online document when convenient.

## 2026-12-13
- **C2 (account isolation):** current `cloud.js` already removes synced keys and device-only keys when a different account signs in and on sign-out. The surviving leak was the two never-synced keys `iyun.words.v1` and `iyun.verbs.score.v1`. Fixed (per-account stash). Plan statement "no production exploit proven" stands; not reproduced against production.
- **FND-02:** Worker limiter was check-then-insert; replaced by an atomic single-statement reservation, plus a site-wide daily budget and a 20 s provider timeout, in both Node and Worker. The old 2% cleanup (rows older than 1 h) would have erased any daily budget; cleanup now keeps 25 h.
- **FND-03:** annotation publication was a denylist (`status !== 'draft'`); now an allowlist requiring `status==='reviewed'` and a named reviewer.
- Corpus size: the 5,349 Bavli dapim figure is only the annotation set; the project corpus also includes Yerushalmi and ~2,000 books (see README, docs/LICENSES.md).

## 2026-12-13 (batch 2)
- **FND-02:** limits and money are separate controls (see AI-BUDGET.md). Defaults changed to 10 per user per hour and 200 per site per day. A limit of 0 disables the feature (a `||` fallback had turned 0 into the default). New table `ai_spend` (migration 0011). The Worker is now tested under `wrangler dev --local` with local D1.
- **FND-01:** the Golem conversation log and `recent.clearedAt` were device-only keys that sign-out never cleared; they are now handled like words and scores (set aside per account). Account deletion previously removed every `iyun.*` key including other accounts' set-aside data; now only the deleted account's.
- **FND-03 / F-appendix:** merged Hebrew texts name every source edition (eight of 354 Mishnah-subset records have two); the builder previously credited the first only. It now records all with their licenses. Edition rights are enforced in the public build; sign-off now carries a content checksum.
- **H3 licensing:** see LICENSING-RESEARCH.md for the first-pass findings (hebcal-core is GPL-2.0 vs "or later" ambiguity; Sefaria links dataset card says GPL-3.0 while Sefaria texts carry per-text licenses; Bekiut mapping data and Rabbinic Chunker have no stated license; no Waxman repository was found at the cited location).

## 2026-12-13 (batch 3)
- **F4 Dicta alignment:** 95.03% is the exact-token metric; re-run gives 95.07% exact and 95.77% spelling-tolerant. The plan's wording is kept, but "alignment" must not be read as vocalization accuracy (NIKUD-PILOT.md).
- **FND-03:** rights overrides are bound to edition title, source and text digest, not the book slug. Public builds regenerate search indexes and the pack list from the filtered files.
- **App. I gate:** machine punctuation ships only with a registered reviewer's signature, a source-text digest match and a ledger sign-off; revocation withdraws it.
- **H3 licensing:** per-edition research for unknown-license books is in LICENSING-UNKNOWN-EDITIONS.md.
(The Google Doc is not edited; these amendments live here.)
