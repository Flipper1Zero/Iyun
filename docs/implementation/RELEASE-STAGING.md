# Release staging

The release store is an isolated implementation, not yet connected to the production Worker or deploy workflow. It uses the existing R2 binding, private release prefixes, conditional immutable writes and an active pointer. Each staged file is checked against the manifest before writing; activation lists and checks the exact staged set, then uses a conditional pointer update. A previous activation cannot be replayed after a newer release becomes active. Requests must use one active release snapshot for both direct and alias lookups.

Before integrating:
- keep the existing site available until a verified first release is ready; no fallback to obsolete paths after activation;
- define raw/gzip storage and the upload transport, measure storage and request cost against the current bucket, and test the full corpus;
- make library-index caching release-specific; public cache and offline pack revocation need a separate policy;
- test on local Wrangler R2, including interruption, concurrent activation and failure recovery; do not enable an automatic deployment or remove old bucket objects.
