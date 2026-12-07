# Katz-student benchmark: findings and ranked backlog

Benchmark only: the Mercava audit was used to find gaps, nothing was copied from it, and unverified Mercava features (Katz Lessons, activation-gated Golem) are not requirements.
Status words follow docs/STATUS.md. Nothing here is human verified or production deployed. No real-device testing was possible (headless Chromium only).

## Verified this round (Auto-tested + Browser-tested at 390px phone and 1280px desktop)

| Area | Result |
| --- | --- |
| Citation search | "Berachos 46a", "Berakhot 46a", "Brachot 46a", "ברכות מו ע״א" all offer the same daf first; Hebrew tractate alone offers the tractate; other Brachot books stay listed. `scripts/cite-test.mjs` |
| Navigation | direct links (any spelling), reload, 45b → 46a → 46b, Back/Forward, out-of-range daf, bad Mishnah/Yerushalmi/Tanach refs all give clear states; native numbering kept |
| Phone reading | single column default, Gemara/Rashi/Tosafot/All switch, place kept per pane; daf layout and desktop unchanged |
| Help in context | word tap → Jastrow card; failed dictionary request now says "could not be loaded" instead of a false "No dictionary entry"; phrase strip labels match selection |
| Private notes | fixed: on phones the Phrase note / Notes buttons were off-screen; the markup bar is now two rows. Note save → refresh → underline back → Notes list returns to the passage (`scripts/pnotes-test.mjs`, phone block) |
| Golem panel | copy is clean and says AI questions are off on this site; passage search works |

## Confirmed but not fixed (need a decision or access)

1. **Production has no dictionary.** `texts/` is gitignored and `deploy.yml` never runs `build-lexicon`, which needs a 2.7 GB Sefaria dump plus a license check (docs/DICTIONARY.md). Word taps in production show "no dictionary". Needs an owner decision on where the built shards live.
2. **Live site is stale (v7).** Deploy needs CLOUDFLARE_API_TOKEN / ACCOUNT_ID; none available here.
3. **Draft markup ships in the public build** (`annotations/*.json`, status `draft`). Each daf shows a persistent "Draft · not reviewed" badge, but the text is still served. Whether drafts should be withheld from public builds is a policy call; not changed.
4. **Scroll position resets to the top on reload** (pane is remembered, place is not). The Notes list is the current way back to a noted phrase.

## The audit's own P0/P1/P2 table versus Iyun

| Priority | Audit asks for | Iyun now |
| --- | --- | --- |
| P0 Find | alias-tolerant search, stable links | done and browser-tested; no class fallback (no classes yet) |
| P0 Read | print-like + reflow views; return to the exact prior range | views done; return to place after reload done (PR #33); keyboard route works (phrase stepping, `d`, `j`, `/`); magnification not tested |
| P0 Trust | edition and capability indicators | mostly missing; only the per-daf Draft / AI-checked / Reviewed badge |
| P1 Keep | private anchored notes, Recents, bookmarks | notes work incl. phone and refresh; Recents done (local only); duplicate and failure states not tested |
| P1 Compare | commentary without losing place; layer legend | pane switching keeps place; no parallel pane; legend untested |
| P1 Class | assignable link, invite-only class | not started; needs a second authorized test account and legal review |
| P2 Extend | outline, synced shiur, editor | not started on purpose |

Not verified from the audit: shared link highlights its passage; markup colors also carry a label or symbol; a visible "Go to text" field inside the reader.

## Ranked backlog (next work, with reason)

Because the audit ranks trust indicators P0, item 5 should move up to second after reading position.


1. ~~Restore reading position on reload~~ — done (PR #33, `test:panes`).
2. **Ship the dictionary to production** — needs an owner decision (source dump, license check, build in deploy), see docs/DICTIONARY.md. Blocked, not started.
3. ~~Collapse the markup bar on phones~~ — done (two rows, highlighter folded until asked).
4. ~~Hebrew search noise~~ — fuzzy title matching now only for queries of 6+ characters (`test:search`).
5. ~~Per-segment coverage and edition badges~~ — done: the dialog lists layers per daf, and every phrase in the strip now says where its English comes from (draft translation not reviewed, reviewed, named open edition, Hebrew text, or no English).
6. ~~Recent dapim list on home~~ — done: the last five dapim opened on this device sit under "Continue learning" (local only, not synced; `test:cite`).
7. Parallel-source pane: the compare page already shows two readers side by side; a daf on the left now suggests the same tractate in the Mishnah and the Yerushalmi (opens at chapter 1, no daf-to-chapter mapping exists and none is invented). Curated outline and class/invite flows — later; no student evidence yet.
8. ~~Content-security-policy~~ — done: the two inline scripts moved to `share-daf.js` and `privacy-delete.js`; both the Node server and the worker send `script-src 'self'` (styles allow inline, since some pages set style attributes).
9. Compare page Hebrew chrome and right-to-left layout mirroring — needs Hebrew wording (ChatGPT's) before wiring.

## Not started on purpose
Lessons, AI features, full Mercava parity.
