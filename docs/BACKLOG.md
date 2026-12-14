# Backlog

Earlier dated findings and checks are retained in [the historical backlog](archive/BACKLOG.md). Current feature requirements and dependencies are in the [master tracker](implementation/MASTER-TRACKER.md).

- **Repository cleanup (2026-12-14)**: removed two identical screenshot copies and organized earlier reports, keeping the evidence. 59 changed-document relative links checked before the latest documentation changes. No service worker change for documentation. Not done: full repository and history audit.
- **Build and rights checks (2026-12-14)**: ordinary book records are read once for the rights decision; the library build command is shared; production release checksums are recorded before upload. The release fixture suite was reported as 14 checks passed locally; complete CI remains pending. Not done: atomic R2 activation and a full production build on the final commit.
- **Review cards (2026-12-14)**: deleted legacy cards stay deleted and new cards can still be imported; the book and daf readers no longer initialize the full review scheduler. Both old-store paths reproduced in a focused test; browser regression added. Service worker v215-rules. Not done: complete browser and real-device checks.
- **Offline copies (2026-12-14)**: the removal button can be retried after a storage failure. Browser regression added, not yet verified on the final commit. Service worker v215-rules. Not done: real-device checks.
- **Browser tooling (2026-12-14)**: pin the existing CI browser dependency, without a separate floating install in each shard. Not done: final npm and browser checks, and measured CI savings.

All entries above describe draft-branch work, not merged or live changes. Human decisions belong in [NEEDS-REVIEW.md](NEEDS-REVIEW.md).


- **Deployment guard (2026-12-14)**: only the main ref starts the deploy job; an upload that never ran cannot cause secret cleanup. Cleanup still runs after an attempted upload fails or is cancelled. Eight structural checks passed. No service worker change. Not done: CI on the new revision, no production deploy.


- **AI usage accounting (2026-12-14)**: an invalid token count returned by the provider no longer reduces the monthly reservation, and an out-of-range cap turns the helper off. 18 focused helper checks passed, 5 checks added to `test:ai-budget`. No service worker change (server code only). Not done: full SQLite and Worker CI on this branch; AI remains off, no provider calls made.


- **Device-only state stays off the sync API (2026-12-14)**: both servers refuse browser-private keys, cloud ownership keys and saved-aside data; old rows stay available to the account owner through export but are no longer pulled into live storage. 107 focused fixture checks passed. Five checks added to test:api. No service worker change (server code only). Not done: full CI, quota transition fix and real-device checks.


- **Review count follows signed approvals (2026-12-14)**: a recorded sign-off that the publication gate rejects still counts as a draft in the review queue. Nine generator fixture checks passed with a test double and four checks added to `test:publish-policy`. No service worker change (build script only). Not done: full CI and verification of release metadata after filtering. No new approvals.
