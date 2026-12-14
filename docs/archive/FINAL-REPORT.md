# Final report

> Historical record from December 2026. For current maintenance and feature status, see [STATUS.md](../STATUS.md). Statements about deployment, tests and publication below reflect their original dates, not current guarantees.

Where the work stands as of 2026-12-07. Details live in [STATUS.md](STATUS.md) (round by round), [BACKLOG.md](BACKLOG.md) (what is left, ranked) and [AUDIT.md](AUDIT.md) (what the audits found). Status words are used strictly: **Implemented** = merged, **Auto-tested** = an `npm run test:*` check covers it, **Browser-tested** = driven in real Chromium and looked at. Nothing here is **Human verified** or **Production deployed**.

## What was done

The benchmark was the Katz student audit (a Berachos student on a phone). Everything it ranked P0 or P1 for reading and keeping work is implemented on `main`, Auto-tested and Browser-tested at 320, 390 and 1280 px:

- **Find a daf or passage:** alias-tolerant citation search (Berachos, Brachot, Hebrew), chapter and verse cites for Tanach, Mishnah and Yerushalmi, Recents on the home page, deep links to a phrase.
- **Read on a phone:** one column at a time, a two-row markup bar with the highlighter folded away, the place kept across reloads, a loading state on slow connections, a printable daf.
- **Trust what you read:** a persistent review-status chip (draft, AI-checked, human-reviewed) with a per-layer coverage list in its dialog. An AI check never counts as a human review.
- **Help in context:** word lookup card (with a stem guess for inflected words), phrase notes that survive a refresh and open back at the passage, argument roles shown by line style as well as color.
- **Robustness:** blocked, full or corrupt browser storage; unreachable texts or API; narrow screens; night and sepia contrast; keyboard route; security headers (including a script-src 'self' content-security-policy) on both the Node server and the worker; permission boundaries for classrooms and rooms (synthetic accounts only).

The test suite is 22 scripts, all run in CI (`.github/workflows/ci.yml`). Each fix this session came with a check that fails without it.

## What is not done, and why

| Item | Why | Who decides |
| --- | --- | --- |
| Dictionary on the live site | Needs a licensed dump, a license check and a build step in deploy ([DICTIONARY.md](../DICTIONARY.md)) | Site owner |
| Deploying `main` | No Cloudflare credentials in this environment. The live site is still the old `v7` build | Someone with the repository secrets |
| Draft markup is public behind a "Draft · not reviewed" badge | A publishing policy call | Site owner |
| Classrooms and invites for real students | Off by default; the age, consent and school-authorization text is a draft ([POLICY-DRAFTS.md](../POLICY-DRAFTS.md)) and needs legal review | Site owner, with legal advice |
| Hebrew wording for the compare page, right-to-left mirroring | Wording is ChatGPT's; wiring follows once strings exist | ChatGPT, then code |
| Berakhot chapter starts | The source has no chapter markup and none was invented | Needs a trustworthy source |
| Real phone, screen reader and teacher testing | No automated test can stand in; see [TESTING.md](../TESTING.md) | People |

## To resume

`git pull`, then `npm run build` (downloads the open texts and builds the library), then `npm start`. Run any suite with `npm run test:<name>`; the CI workflow lists them all. Bump `VERSION` in `sw.js` whenever a precached file changes and run `npm run check:precache`.
