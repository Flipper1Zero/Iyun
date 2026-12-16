# Project status

This page is the starting point for current development. It is an index, not a claim that all listed features are complete or live.

| Area | Maintained record |
| --- | --- |
| Feature implementation and acceptance evidence | [Master tracker](implementation/MASTER-TRACKER.md) |
| Repository cleanup and deployment integrity | [Maintenance audit](implementation/REPOSITORY-AUDIT.md) |
| Next work and dependencies | [Backlog](BACKLOG.md), [to do](implementation/TODO.md) |
| Owner decisions and external blockers | [Blockers](implementation/BLOCKERS.md), [decisions](implementation/DECISIONS.md) |
| Test evidence | [Test results](implementation/TEST-RESULTS.md), [GitHub Actions](https://github.com/Flipper1Zero/Iyun/actions) |
| Deployment | [Release checklist](implementation/DEPLOY-READINESS.md), [deploy workflow](../.github/workflows/deploy.yml) |
| Text rights and human review | [Licenses](LICENSES.md), [review guide](REVIEW.md), [needs review](NEEDS-REVIEW.md) |

## Deployment

| Item | State |
| --- | --- |
| Maintenance PRs | Merged; main `8da6b54` passed [all nine CI jobs](https://github.com/Flipper1Zero/Iyun/actions/runs/49238859628). Not deployed during maintenance. |
| Live version, feature flags and library verification | Checked live on 2026-12-16 after deploy run 49874699490 (`f3eaa8c`): service worker `v270-v3-storage-safe`, sheet questions, co-teachers and grades off, classrooms on, upload routes closed. Details and what was not checked are in the [backlog](BACKLOG.md). Earlier checks are in the [dated deployment record](archive/STATUS.md#deployment-state-read-this-first). |
| Real device and human editorial review | No new checks or approvals during maintenance. |

Only update live status after checking the live site.

## Status terminology

- Implemented: code exists; say whether it is merged or only on a branch.
- Auto-tested: named automated checks actually ran and passed.
- Browser-tested: exercised in a browser at specified sizes; not real-device verification.
- Human verified: explicitly checked by an appropriate person.
- Production deployed: confirmed on the live host.
- Draft, blocked or awaiting approval: not complete.

Do not infer production status from a merge, a passing test or an old report. Public text builds must enforce the configured rights policy and signed editorial approval. See [historical records](archive/README.md) for the earlier status, audit and backlog, and [documentation](README.md) for guides.
