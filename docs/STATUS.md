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
| Live version, feature flags and library verification | Checked live on 2026-12-17 after deploy run 50033359100 (`f7321f4`): service worker `v292-audit-labels`; `/api/status` shows classrooms on and sheet questions, co-teachers and grades off; `/__upload` and `/__release?op=active` without a key return 404; sampled library files match the build (titles, one text, one daf), withheld Kol Dodi Dofek returns 404; browser checks on the live pages (home tab title, Chumash heading, header Study tools link, tools page motion and skip link, Markup keyboard marking, Mesillat Yesharim chapter labels, About page) found no script errors. The active release id was not read, because that needs the admin key. Also checked live: Berakhot 2a opens with a longest main-thread task of 53 ms (about 1.9 s before the fix) and a white background, the reference page says “Compare sefarim”, Word Lab has no unnamed buttons, and both Gray Matter files are served and match the build. Not checked live: the compare page's embedded pane, and whether Gray Matter appears in the library menu. |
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
