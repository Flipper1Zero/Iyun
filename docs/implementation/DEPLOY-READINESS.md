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


## Atomic release operations (#164)

Require the local Worker/R2 integration and full production capacity checks. Retention requires one complete stored copy per release plus legacy objects. Stage costs include one HEAD and at most one PUT per file, manifest and marker writes, paginated listing, and a pointer read per static request. Actual billing depends on account limits and traffic; obtain explicit approval before activation. No automatic retention deletion.

Carrying unchanged files: when a release is already live, the uploader asks the Worker (`op=carry`, ten files at a time) to copy each file whose path, size and checksum match the live release, inside R2, so only changed files are sent from the runner. The Worker checks every copy against the new manifest the way an upload is checked and hands anything damaged or different back to be sent normally. Only the live release is a source, and activation still lists every staged file, so a partly carried release cannot go live. Each release still holds its own full copy, so retention is unchanged. The first release (nothing live) sends everything.

Content-addressed releases (manifest schema 2, set with `IYUN_RELEASE_SCHEMA=2`, which the deploy workflow does): each file is stored once as `__release/blobs/<sha256>.<extension>`, shared by every release, and a release only holds its manifest and activation record. The extension stays in the name because the content type and the gzip choice both come from it. The uploader lists the existing objects (`op=blobs`, a page at a time), skips every file the bucket already has and sends only the rest, so an unchanged deploy adds nothing and a deploy that changes a few files sends a few files. The first schema 2 release still copies from the live per-release layout (`op=carry`), after that nothing is copied. A release is activated only when every file it needs exists and matches its checksum and size, other releases' objects are not checked. Schema 1 releases keep working and are served as before.

If migration starts but the pointer is missing, preserve the bucket and freeze deploys. Never delete the migration marker or reopen legacy routing. An authorized operator must verify the most recent intended manifest, full stored object hashes, current rights and activation records, then repair the pointer under an exclusive maintenance window and verify live paths and withheld files. Do not restore an older pointer merely because it once served. Leave the service unavailable if safe recovery cannot be verified. Browser offline revocation remains a separate gate. These checks use local R2 only, not production.
