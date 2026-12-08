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

## Plan (rewritten 2026-12-08)

Ordering rule: anything that stops a student from reading or finding a daf comes first, then trust, then keeping and comparing, then classes.

### Done (merged; Auto-tested and Browser-tested, not Human verified, not Production deployed)

- Find: alias-tolerant citation search, stable links, Hebrew search noise fixed.
- Read: phone single column, Gemara/Rashi/Tosafot switch, place restored on reload, print layout, reduced-motion respected, touch-sized controls, visible focus rings, narrow-phone headers, night-theme contrast.
- Trust: per-daf and per-phrase provenance labels, draft badge, dialog focus trap.
- Keep: private phrase notes (phone and refresh), recent dapim, safe behavior when browser storage is blocked.
- Compare: two-reader page, parallel suggestions (Mishnah, Yerushalmi), failure and retry states.
- Hardening: security headers and CSP on the server and worker, gzip on the Node server, offline first visit, every page styled (guarded by `check:precache`), no console errors on any page in English or Hebrew.

### Mine to do next (no outside input needed)

1. Keep auditing in small passes: slow or failing network responses, malformed API data, long-text performance, and any page not yet probed at 320 px.
2. Add a permanent test for the search-input focus ring and for touch-target sizes, so those fixes cannot regress.
3. Keep STATUS.md current after each merged round.

### Waiting on the owner

1. ~~Dictionary in production~~: decided, use Sefaria's Jastrow. The Deploy workflow builds it and verifies the shards (docs/DICTIONARY.md). Live once someone runs Deploy.
2. **Deploy** (live site is a stale v7 build): the owner will supply the Cloudflare token and account id (repository secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID); then run the Deploy workflow.
3. ~~Draft markup policy~~: decided, drafts are not shipped in the public build (`scripts/build-site.mjs`; `IYUN_INCLUDE_DRAFTS=1` for preview builds; `test:public-build`). The Node dev server and the review tool still read them from the repo.
4. ~~Classroom and invite flows~~: the owner's lawyer reviewed the policy text (owner's report). Published on the privacy and terms pages with age 13, retention until the teacher or account deletes, contact via the public issues page; `CLASSROOMS_ENABLED` is on in `wrangler.jsonc`, live once Deploy runs. A private safety-report channel does not exist yet.

### Waiting on ChatGPT (Hebrew and UI wording)

1. ~~Hebrew chrome for the compare page~~: done at the owner's request (the wording was drafted by the assistant, so it still wants a Hebrew editor's pass; strings are the `compare.*` keys in `i18n.js`). The bar and picker mirror right to left; the other pages still do not.
2. A consistent page-title brand ("Iyun" versus "Torah study" appear on different pages).

### Real devices and people

The owner reports phone and screen-reader testing is done and looks good (2026-12-08). No details were recorded, so this file does not claim specific devices or readers; STATUS.md keeps those rows as the owner's report. Magnification and a student trial are still open.

### Not started on purpose

Lessons, AI features, curated outlines, daf-to-chapter mapping (no trustworthy source), full Mercava parity.
