# Platform audit log

> Historical record from December 2026. For current maintenance and feature status, see [STATUS.md](../STATUS.md). Statements about deployment, tests and publication below reflect their original dates, not current guarantees.

Status words: **Implemented** (merged code), **Auto-tested** (`npm run test:*`), **Browser-tested** (driven in Chromium via Playwright), **Human verified** (a person on a real device), **Production deployed** (live on orbitdodge.com). Nothing below is human verified or production deployed.

## Per-category load audit (2026-12-07)

Method: first book of the first group of every catalog category (Talmud is covered by the dedicated daf tests), opened at 390x800 (touch) and 1280x800, checking page errors, HTTP 4xx/5xx, horizontal overflow and that text rendered. Browser-tested only; this checks that the page loads and renders, not that the text is correct or that every control works.

| Category | Book opened | Result at phone and desktop |
| --- | --- | --- |
| Tanach | Bereishit | renders, no errors, no overflow |
| Mishnah | Brachot | renders, no errors, no overflow |
| Halacha | Mishneh Torah | volume picker (28 volumes), no errors |
| Midrash | Midrash Rabbah | volume picker, no errors |
| Tosefta | Brachot | renders |
| Kabbalah | Sefer Yetzirah | renders |
| Tefilla | Siddur Ashkenaz | volume picker with one entry |
| Machshava | Derashot HaRan | renders |
| Chasidut | Baal Shem Tov Al Hatorah | volume picker with one entry |
| Musar | Sefer HaYashar | renders |
| Responsa | Iggeret Rav Sherira Gaon | renders |
| Tannaim | Avot D'Rabbi Natan | renders |
| Reference | Sefat Yeter | renders |
| Commentaries | Aderet Eliyahu | renders |

No page errors, failed requests or horizontal scroll in any of the 28 runs.

## Findings

| # | Finding | Status |
| --- | --- | --- |
| A1 | A volume picker with exactly one entry (Siddur, Baal Shem Tov) costs an extra tap. Opening the only entry directly would be quicker. | Open, low priority |
| A2 | Only one book per category was opened. Per-book content correctness (missing verses, wrong section names, bad Hebrew) is not checked. | Not started |
| A3 | Not yet audited by persona (Katz student, rebbe, teacher, Daf Yomi learner, first-time visitor, mobile-only, accessibility). The two earlier persona runs were against the stale live build. | Not started |
| A4 | Nothing has been used on a real phone. | Blocked: no device |
| A5 | Draft markup (`annotations/*.json`, status `draft`) is served in the public build. Each daf shows a "Draft · not reviewed" badge, but the text is public. Whether to withhold drafts is a policy decision. | Open, needs owner decision |
| A6 | The tap-a-word dictionary is not built in `deploy.yml` (source is a 2.7 GB dump plus a license check, see `docs/DICTIONARY.md`), so production has no dictionary even after a deploy. | Open, needs owner decision |
| A7 | Reload returns the reader to the top of the daf; the pane is remembered, the place is not. | Open, ranked first in `docs/archive/BACKLOG.md` |
| A8 | Katz-student pass (2026-12-07): citation search, navigation, phone reading, dictionary failure message and phone notes were checked and fixed; see `docs/archive/STATUS.md`. Not a real-device test. | Done, A4 still blocked |
