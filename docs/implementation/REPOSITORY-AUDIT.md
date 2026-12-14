# Repository maintenance

Baseline: main at 9ca16b1 (548 tracked files, 47.2 MB uncompressed tracked content). Changes in this branch are proposed, not deployed.

## First batch

- Rights manifest no longer silently skips malformed books or dafs. Split book parts inherit the parent's edition decision; orphan parts and dafs fail validation. Commentary English is filtered independently of Gemara English.
- Local development server restricts static requests to browser assets. Public self-hosting uses a rights-filtered dist via `npm run start:public` (or NODE_ENV=production).
- The npm deploy command explicitly runs the production rights gate before uploading.
- Synthetic regression checks added to CI.

## Remaining

- Stage releases atomically and ensure the Worker cannot serve obsolete R2 objects.
- Test public self-hosting against the full library and verify all derived text data and source provenance, including legacy Berakhot and commentary editions.
- Optimize CI, browser install and first-load performance; consolidate public documentation and old screenshots.
- Verify flashcard migration, storage edge cases, account isolation and test assertions. Preserve data and editorial history.
- Review Git history for accidental secrets using a local scanner. No history rewrite or production object deletion is authorized.

No tests have been executed independently on the complete repository in this environment; CI must validate the proposed changes.
