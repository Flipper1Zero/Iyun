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
| Third release of 1 January | Checked live on 2027-01-01 after deploy run 53117947643 (`e0d03360`, #393, succeeded): service worker `v541-short-addresses`, the same flags, `/__upload` returns 404. Old addresses open and are shown without .html, also with the service worker on. Not done: a real phone and Safari. |
| Second release of 1 January | Checked live on 2027-01-01 after deploy run 53100243302 (`51a2aaf1`, #391, succeeded): service worker `v540-light-theme`, the same flags, `/__upload` returns 404, 2,397 titles. The light theme, the study tool cards and the library page were checked on the live pages with no script error. Not done: a real phone and Safari. |
| Release of 1 January | Checked live on 2027-01-01 after deploy run 53088871297 (`60cc46ea`, succeeded): service worker `v538-drawings`; `/api/status` shows classrooms on and AI, sheet questions, co-teachers and grades off; `/__upload` returns 404. The library lists 2,397 titles. Browser checks on the live pages found no script errors. Not done: a real phone, Safari, and a look by someone who knows the texts. |
| Release of 31 December | Checked live on 2026-12-31 after deploy run 53054677471 (`0fc8facc`, succeeded): service worker v529, the same flags. |
| Release of 30 December | Checked live on 2026-12-31 after deploy run 52881658063 (`7f6988d3`, succeeded): service worker `v485-release-integration`; `/api/status` shows classrooms on and AI, sheet questions, co-teachers and grades off; `/__upload` returns 404. The workflow checked 15,352 paths of release `ee4153c6` with no failure, there was no migration to apply, and per-daf loading is off. In a desktop browser, 11 pages at 1280 px and 390 px showed their text with no sideways scroll and no script error. Commentary citations, saving in two tabs, the source check, the exact wording search and a visited daf offline worked. No real phone, screen reader, Hebrew editor or teacher check was made, and no full database export was taken before this deploy. |
| Earlier live check | Checked live on 2026-12-17 after deploy run 50115016304 (`9556fa9`, succeeded): service worker `v305-draft-notes`; `/api/status` shows classrooms on and sheet questions, co-teachers and grades off; `/__upload` and `/__release?op=active` without a key return 404; home returns 200. Browser checks on the live pages found no script errors: the library tab strip fits at 2000 px (scroll width equals client width), Mesillat Yesharim shows chapter titles (tab title “Mesillat Yesharim Chapter 3: The Divisions of Watchfulness · Iyun”), the glossary and Word Lab show the draft line, the translation strip on Kiddushin 9b shows no edition pill, and a quoted search for Shema lists Hilchos Krias Shema and Rabbeinu Shemaiah first. Not checked live: the word popup without its explainer line, the active release id (needs the admin key), library file hashes for this deploy, and the compare page's embedded pane. The earlier check of run 50033359100 (`f7321f4`) is superseded by this one. |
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
