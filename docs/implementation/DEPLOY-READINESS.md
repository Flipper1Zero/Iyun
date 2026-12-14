# Deploy readiness

A deploy is started by hand from the Actions tab (Deploy, then Run workflow). It never runs on a push. Deployment requires explicit maintainer approval.

## Before the run

- The pull request is merged to main and CI is green on that commit. Run only the GitHub Deploy workflow from main; the local deploy command is disabled.
- The repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are set. The old token that was meant to be revoked is revoked and the new one is in its place.
- You accept migration 0011 (adds the `ai_spend` table, no data is changed). The workflow applies it.
- Rights policy stays `allow-nc` in the workflow. The 196 editions with no stated license stay withheld until each is cleared in `scripts/rights-overrides.json`.
- No reviewer is registered, so no annotations, punctuation or nikud ship. That is correct for now.
- AI stays off: no provider key has been used, so no AI cap is needed for now. Set `AI_MONTHLY_USD_CAP` and check prices before any key is added.
- The Tehillim division is unconfirmed, the page says so.

## Release preflight

The deploy workflow builds a SHA-256 manifest outside the public distribution and the uploader verifies it before sending files. Local equivalent: `npm run build:release` after a production build. The manifest does not make the existing R2 uploads atomic or revoke cached/offline copies. Release staging and activation are still pending.

## After the run

- Open the live site and compare the version in `sw.js` with the live one. Check `/api/status`: classrooms on; sheet questions, co-teachers and grades off. Check that `/__upload` returns 404. If the host returns 429, do not dispatch another deploy.
- Check search, one daf, the home page and a new page, such as the learning journal.
- The workflow verifies every file in the production release manifest, hashes the live names index, rights manifest and service worker, and requires 404 for known source text files omitted from the build. It cannot prove that unknown historical R2 keys or browser caches are gone; atomic activation remains required.
- Run feature-specific browser checks, including script errors. Record only actual live checks in `docs/STATUS.md`.
