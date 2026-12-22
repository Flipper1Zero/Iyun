# Release operations and cache safety

## Invariants

Production is manual; the active release pointer is read from R2 on every public request. Only manifest-listed paths can be served after migration. No cache of the pointer, legacy root, API, auth, user documents or annotations. Do not purge or repoint old release IDs as a shortcut for rights review. A rollback requires a fresh rights-filtered manifest (e.g. build with shards off).

Before any deploy, back up the database and test the restore: [database backup](DATABASE-BACKUP.md).

## Edge body cache

The opt-out environment setting IYUN_EDGE_CACHE=0 disables the release cache. The checked-in Worker config enables it on newly deployed code, but only after an immutable release exists. The Cache API is local to a Cloudflare location and still invokes the Worker; a hit avoids the file R2 get, not the active pointer read. Cache only exact public JS/CSS/font/icon/vendor/text paths under 1 MiB, no HTML or sw.js. Authorization, range, HEAD, conditional and explicit no-cache requests bypass. Internal synthetic cache keys include the active release SHA-256 and canonical path, and are blocked by the public router. Cache holds opaque bytes so precompressed gzip remains intact, restores content type, etag, security headers and client no-cache on hit, and uses a 24-hour edge TTL. Cache failure falls back to R2. No separate paid cache product enabled.

Reference: https://developers.cloudflare.com/workers/runtime-apis/cache/ and https://developers.cloudflare.com/workers/runtime-apis/response/

The native Worker/R2 rehearsal tests compressed cache miss/hit, conditional/HEAD/no-cache bypass, inaccessible synthetic path, and revoked path and changed content after activation. Test in real Cloudflare after the first authorized release; local workerd behavior is not a production hit-rate measurement. Direct manual removal of an object from the active immutable release is unsupported; publish a new manifest to revoke it.

## First migration checklist

- Read-only inventory: 20,637 flat keys / 443,293,456 bytes on 2026-12-14; no release pointer. Shard-enabled first release adds about 357,343,832 bytes before other retained releases. Account-wide billed usage still unverified.
- Verify the exact main CI revision, rights manifest and release size budget; rehearse native local Worker/R2 migration with more than 1,000 files, incomplete and corrupt uploads, concurrent activation, and restart with a missing pointer.
- Keep old flat objects intact during first migration. Verify every public path and hashes of critical entrypoints, indexes and pack metadata. Inspect a representative real daf, offline pack and browser console. Confirm removed paths are not served.
- Activation is intentionally one-way. If the pointer write is interrupted after migration marker, public requests fail closed. Freeze deployment, retain staged data and inspect the migration marker, activation record, verified manifest and object checksums with owner-approved operator access. Do not delete markers or guess an active ID. Recovery requires an independently checked, current rights-approved release and explicit operator decision; this runbook does not implement remote recovery.
- Retention: inventory by release prefix and compare with active manifest, staging jobs and activation history. Keep metadata/activation records to preserve rollback refusal. Do not apply a blanket TTL to __release/ or delete current/staged files. First establish a dry-run retention report and review proposed deletions. No production deletion approved. Schema 2 releases share their files under `__release/blobs/`, so deleting a release prefix frees only its manifest and records, a shared object may only be removed after a scan shows that no kept manifest names it. No blob cleanup exists.
