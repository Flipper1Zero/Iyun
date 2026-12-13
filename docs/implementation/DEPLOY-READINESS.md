# Deploy readiness

A deploy is started by hand from the Actions tab (Deploy, then Run workflow). It never runs on a push. Claude does not start it, you do, or you tell Claude in plain words to start it once the list below is settled.

## Before the run

- The pull request is merged, or you choose to deploy from the branch, and CI is green on that commit.
- The repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are set. The old token that was meant to be revoked is revoked and the new one is in its place.
- You accept migration 0011 (adds the `ai_spend` table, no data is changed). The workflow applies it.
- Rights policy stays `allow-nc` in the workflow. The 196 editions with no stated license stay withheld until each is cleared in `scripts/rights-overrides.json`.
- No reviewer is registered, so no annotations, punctuation or nikud ship. That is correct for now.
- AI stays off or capped: the monthly cap you approve, 10 requests per user per hour, 200 per site per day.
- The Tehillim division is unconfirmed, the page says so.

## After the run

- Open the live site and compare the version in `sw.js` with the live one.
- Check search, one daf, the home page and a new page, such as the learning journal.
- Report what was checked and what was not.
