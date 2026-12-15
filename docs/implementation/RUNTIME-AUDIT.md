# Historical branches and runtime audit

Snapshot: 2026-12-14, main 4a7a719. 26 branch refs: main, active editorial review and two active draft implementation branches, plus 22 historical branches. One historical branch (claude/hopeful-fermi-43qqc7, fdaedac) is fully contained, 0 ahead and 34 behind. The remaining 21 diverge; old squash/merge metadata is not proof of equivalence. Keep all until an owner confirms archival and patch reconciliation. No deletion or rewrite performed.

Run `git fetch --tags origin '+refs/heads/*:refs/remotes/origin/*'` and `node scripts/maintenance/branch-audit.mjs` from a full clone. Report includes exact heads, ahead/behind, unique commits and patch-equivalent commits. Exclude active PR heads/bases before retirement. Review remaining patches individually, including renamed files and squashed commits; patch equivalence is not semantic proof.

Run `IYUN_PRODUCTION=1 IYUN_RIGHTS_POLICY=allow-nc npm run build:site` with a complete built library, then `node tests/browser/runtime-audit.mjs` (Playwright Chromium installed). The CI browser-1 job runs this against the public dist build and uploads .smoke/runtime-audit.json. Two viewport sizes, all built HTML routes, three cold runs for representative pages; local-only network, fresh browser contexts, no service workers. Measures navigation, FCP/LCP, layout shift, long tasks, transfer/decoded bytes and reader content readiness. Coverage is captured in a separate reload to avoid contaminating timing. Coverage ranges are merged by source file; low coverage is only a lead, never permission to delete. Authenticated features, rare branches, offline, cross-browser, real devices and field Core Web Vitals require separate tests. No numeric performance thresholds until stable baselines exist.

Static tree size at snapshot: first-party src/js 2,723,945 bytes; src/styles 294,471 bytes. Largest JS daf-data.js 1,593,614 bytes, then gemara.js 105,103 and site.js 43,928. Largest styles gemara.css 58,932 and iyun.css 54,642. Raw tracked sizes are not transfer size or proof of waste. Audit results are pending CI; no performance improvement claimed.

The initial run 49344728838 failed before the first browser sample: the ordinary CI build used a nonproduction rights manifest, and the public server refused it. The audit shard now builds its own production-filtered distribution and captures startup diagnostics. It rejects missing timing or coverage results. The next CI run must verify that all selected routes remain readable under the production rights policy.

Run 49359541324: 104/104 timings; 25 CSS assets, no JS assets because Playwright JS coverage uses source/functions/ranges rather than CSS text/ranges. Corrected collection and nested zero-count range handling. Partial local measurements (3 runs/viewport): home desktop LCP 104 ms, ~1.72 MB transfer; Berakhot desktop reader-ready 2663 ms, ~1.33 MB; Shabbat 1783 ms, ~2.72 MB; Bereishit CLS 1.20 desktop / 1.28 phone; Yerushalmi CLS 1.06 / 1.11. Audit still failed; investigate layout shifts and resource composition, no production claim.

## Integrated optimization results (2026-12-14)

PRs #171–174 passed all nine CI jobs and merged through #174 at 693c3c4, with no difference between the tested integrated tree a1520ab and merged main. CI 49420034891 browser-1: 116 timing samples, 135 covered assets. Exact round-trip on 5,332 distributed amudim in 36 Bavli tractates (this is the available reader corpus, not the 5,349 annotation-target count). 374 chapter commentary files. Native Chromium startup for every distributed tractate, first-daf parity, bookmark/search, back/forward, real verified offline Shabbat pack and offline lazy flowchart, two-sided printing and authenticated live follow passed.

| Mobile route | Legacy transfer | Shards transfer | Legacy ready | Shards ready |
| --- | ---: | ---: | ---: | ---: |
| Berakhot 46a | 1,327,738 B | 501,771 B | 283.6 ms | 201.4 ms |
| Shabbat 10b | 2,714,614 B | 512,519 B | 455.5 ms | 209.7 ms |

Homepage 262,572 B; Bereishit reader 600,172 B. Median mobile Gemara CLS ~0.014. Remaining layout concerns: homepage mobile CLS 0.213 and Bereishit mobile CLS 0.513; these are not passing field Core Web Vitals. CI-local measurements only, not a live production claim.

The full opt-in build measured 13,995 objects, 355,010,991 stored bytes, 2,332,744 manifest bytes and 357,343,735 bytes total retention per release; daf shards account for 5,368 objects and 44,677,567 stored bytes. The release validator passed. Earlier non-shard build: 8,253 objects and 307,609,392 stored bytes; the difference also includes commentary expansion and other changes. R2 operation/retention headroom must be checked by the owner before enabling on the live site.

Activation: Deploy is manual only. The `enable_daf_shards` workflow input defaults to false; selecting it builds the full rights-filtered corpus and normal links use the shard loader. The same release supports `dafShards=0` per-link rollback and automatic full-source fallback. Redeploy with the input unchecked to roll back site-wide. Self-hosters may use `IYUN_PRODUCTION=1 IYUN_DAF_SHARDS=all npm run build:site`. The two-tractate setting `IYUN_DAF_SHARDS=1` still requires `dafShards=1`. Keep the original files and approval gates. No live deployment authorized by these changes.
