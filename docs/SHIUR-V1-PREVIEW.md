# Shiur V1 player and permission preview

This is an isolated, synthetic-only first integration. It does **not** enable or deploy the existing Audio Sync draft, integrate private recordings, implement uploads/queues, provision storage, or activate any AI model/provider.

## Frozen contract

The producer handoff is the owner-approved `iyun-shiur-format-v1-final.zip` with SHA-256
`1c9d33f61af1f8c02f2cabbd2637cfb7b9dd541a6624e4cba101d2fda7ada409`.
Its 14 files are preserved byte-for-byte under `tests/fixtures/shiur-v1/`.
The fixture's manifest remains private, permission denied and unapproved. The synthetic audio, text and job are not real class data; no real recording, transcript, personal names or screenshots belong in this preview. Changes to the producer's frozen files must be coordinated with the producer, rather than editing them here.

## Safety boundaries

- The preview is disabled by default, including direct endpoint access. No ordinary site page, navigation or service-worker cache links to it.
- Local preview only, explicitly enabled and restricted to a designated signed-in synthetic tester with a finite consent expiry. No ordinary site admin privilege confers recording access. Server-side authorization uses the authenticated session, recording-specific authorization, trusted expiry/revocation and allowed uses, not browser-claimed owner or tester roles.
- The Worker does not serve the preview or use production storage. No new production bindings, database changes, cloud calls or spending. The public build must not contain these synthetic assets or the private preview player files.
- Only precomputed explanation data is displayed. The two help buttons operate without an inference service; free-form Leviathan inference, uploader, publishing and queue are out of scope. An original recording is absent from the synthetic bundle; the player must not offer an unverified original or imply its availability.
- The demo shows source references from the frozen synthetic bundle and labels its contents as synthetic. It is not evidence that real daf word keys, transcription, explanations or cleanup meet the release acceptance criteria.
- A later PR must add authorized ingestion/queue, real asset ownership, rights enforcement and review, exact reader-page/edition validation, independent protected media storage and revocation tests. Actual recorded shiurim require rights, permission, privacy review and human Torah approval before any public use.

## Local opt-in

A developer may start a non-production Node server bound to loopback after signing up a synthetic local test account. Supply `IYUN_SHIUR_V1_PREVIEW=1`, `IYUN_SHIUR_V1_TESTER_ID` equal to that account's authenticated ID, and `IYUN_SHIUR_V1_CONSENT_UNTIL` as a finite future UTC ISO timestamp. Keep production mode and `IYUN_SERVE_DIST` off. The only player entry point is `/api/shiur-v1/sample/player`. Stop preview access by removing the flag or by setting `IYUN_SHIUR_V1_CONSENT_REVOKED=1` and restarting; a missing, invalid, or expired consent is denied. Do not use an actual student account or production storage.

## Verification

Run the following on an isolated checkout:

- `node tests/unit/shiur-v1-frozen-test.mjs` (also checks an existing dist excludes the preview)
- `node tests/unit/shiur-v1-player-test.mjs`
- `node tests/integration/shiur-v1-preview-test.mjs`
- `node tests/browser/shiur-v1-player-test.mjs` (Playwright Chromium installed)
 The synthetic fixture, timing, route guards and disabled-default behavior are verified separately from real shiur accuracy. Re-run the repository's ordinary CI checks on the exact draft head. Do not merge or deploy without explicit authorization.
