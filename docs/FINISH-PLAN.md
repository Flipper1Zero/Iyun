# Plan to finish Iyun (2026-12-17)

This plan comes from the December 15–16 cross-audit register in the master document (about 434 rows, grouped X01–X18) and the "Release first" checklist. Statuses in the register are historical, so each row is checked against main and the deployed release before it is called fixed, open or blocked. Nothing here authorizes a deploy, a flag change, or public Torah content: each deploy needs the owner's yes, and the owner-only list at the bottom stays with the owner.

## How the work is done

Small pull requests, one parent group at a time. Each one is a branch, draft PR, green CI, squash merge. Every fix comes with a regression check that fails without it. A row is only marked fixed with that evidence, duplicates keep their source IDs, and rows that need legal, editorial or owner input are marked blocked, never worked around.

## Phases, in order

1. **Release the merged work.** One production deploy of main (owner says yes first), then live checks: `sw.js` version, `/api/status` flags unchanged, `/__upload` and `/__release?op=active` closed, active release, library integrity, and a browser pass over the home page, the books button and the daf reader. Add a "What's new" changelog entry (IF-047) once it is live.
2. **Security and data (X01, X02, X05, X08).** Checked so far: classroom roles are enforced in the Worker and tested in `api-test` (students see only their own questions and grades, no peer names or presence, teacher-only posting), Actions are pinned to commits, Cloudflare secrets are scoped to single deploy steps, and `npm audit --omit=dev` reports 0 vulnerabilities. Remaining: edition-by-edition rights audit against `rights-holds.json`, and the NOTICE and credits pass.
3. **Correct routing and truthful states (X03, X07).** Compare redirecting to Bereishit (IF-044), category before alias, no silent fallback, an honest unavailable state, search scope and aliases.
4. **Persistence and stale marks (X04, X09, X15).** Deletion that survives reload, a pending-sync indicator, removal of stale seeded marks without touching user marks, explicit learned state and accurate streaks.
5. **Reader and design (X10, X11, X13, X14).** Controls, layout, accessibility (focus return, labels, contrast, reduced motion) and terminology, one row group per PR.
6. **Content integrity (X06, X12).** Alignment and commentary association audits, plus phrase and argument IDs. Only reviewed markup is ever shown.
7. **Performance, SEO, final verification (X16, X18).** Measure before and after, then run the full route and device pass.
8. **Later roadmap (X17).** Post-launch features, each needing its own rights and cost review.

## Needs the owner (not done by me)

- Revoke the Cloudflare token that was pasted in chat, confirm the Worker `ADMIN_KEY`, add reviewers, turn on branch protection.
- Lawyer review before `SHEET_QUESTIONS_ENABLED`, `CO_TEACHERS_ENABLED` or `GRADES_ENABLED`.
- Real-phone and screen-reader testing.
- The Hebrew editor's per-item approval list and Dicta's reply (licence version and exact attribution text) before anything is marked reviewed or a vocalized layer ships.
- The Derekh Eretz Rabbah English decision, adding email sending, and closing Flipper1Zero/Iyun#182.
- Editorial review of the 5,349 Bavli drafts (0 human-reviewed).

## Known unfinished from the first pass

IF-044 (Compare redirect), IF-047 (changelog has one entry), IF-045 (Tehillim date needs a calendar decision), about 420 register rows not yet reconciled, night and sepia looks for the new highlights, and cleanup of old releases and unused staged files in R2.
