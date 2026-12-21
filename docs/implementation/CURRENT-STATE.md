# Baseline snapshot (2026-12-13)

This is a historical baseline, not the current status. See [current status](../STATUS.md) and [the maintenance audit](REPOSITORY-AUDIT.md).

- Repo: static HTML/CSS/vanilla JS; Node server (`server.js`, SQLite) mirrored by a Cloudflare Worker (`worker/`, D1/R2/Durable Object). No framework; keep it that way. Node 22 in this environment (docs say 24+; `node:sqlite` works).
- `main` at `decc0ef` (PR #152): blue redesign, accounts, classrooms (flag), sheet block editor, glossary, verb drill, suggested-punctuation switch with Berakhot data withheld. Live service worker was `v100` on 2026-12-11 per docs/archive/STATUS.md; live state not re-checked here (no production probing).
- Generated texts are not committed (`texts/` missing here), so build/verify/browser suites needing the library cannot run without `npm run build` (needs network and Sefaria export; not attempted yet).
- All 5,349 Bavli dapim annotations are `draft`; none are human-reviewed. The public build ships them only in the labelled unreviewed channel (`annotations/unreviewed/`, "Draft · not reviewed"); none is in the reviewed path.
- Existing project status system: `docs/archive/STATUS.md`, `docs/archive/BACKLOG.md`, `docs/NEEDS-REVIEW.md`. This folder adds the plan-ID tracker only.

## Plan findings re-checked against current code (Appendix C items)

| Historical finding | Now |
|---|---|
| Local personal state surviving account change | Mostly already handled (`cloud.js` prepareOwner/signOut). Real remaining leak was My Words and verb scores: fixed this session |
| Non-atomic AI rate limiting; no global budget | Confirmed in Worker; fixed this session. Node limiter was in-process (atomic) but had no global budget or timeout: fixed |
| Reviewed-only annotation publication | Gate existed but was a denylist; now an allowlist |
| Hebrew edition provenance/licensing | `docs/LICENSES.md`, `license-report.mjs` exist; per-edition rights manifest blocking unknown rights not yet verified |
| Unicode/punctuation search normalization | Not yet checked |
| Offline package integrity | Not yet checked |
| Audio cue association with recordings | Not yet checked |
