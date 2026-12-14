# Release staging

This draft connects the immutable release store to the Worker and the existing manual Deploy workflow. The uploader stages the verified manifest and files under private R2 keys, retains gzip for text assets, and activates the release only after checking the exact staged set. It does not delete old objects. The pointer update is conditional, an old activation cannot be replayed, and both alias and direct reads use the same release manifest and release-specific index. After a pointer exists, the old upload route is disabled. No automatic deploy is introduced.

Before the first activation, legacy flat objects remain readable so a Worker update or an interrupted staging attempt does not take the old site offline. Once activated, the pointer must not be deleted and older Worker versions that bypass the pointer must not be redeployed. Files outside the active manifest return 404. The new release uses no-cache responses; cached copies in a user's browser, service worker and offline packs still need a separate revocation policy.

The implementation adds an R2 pointer read per public request and may retain multiple copies of the corpus. Review the actual R2 request and storage cost, retention plan, and free-tier headroom before authorizing a deployment. Files over 32 MiB are rejected; measure the full release and test local Wrangler R2 before enabling this in production. No resource has been created, paid service enabled or bucket object removed.

CI includes a simulated R2 bucket, compressed payload checks, failed or competing activation, previous-release replay, the actual upload client and Worker routes, and withdrawal of both aliases and direct file paths. This is not a live Cloudflare or full-corpus integration result.
