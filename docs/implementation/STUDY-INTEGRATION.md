# Combined study checks

This draft exercises 16 independent changes on main at bf06a98b3b61e350b87b8bb40def3cb4f3f8af40. It is a test assembly. Applying the same edits again from the individual drafts would duplicate work. Keep library expansion (#338), the frozen shiur preview and other pending drafts separate.

## Release candidate

Branch `claude/happy-archimedes-0wev0g` starts from the combined draft (#355) at 336ed978, on the same main, and adds the fixes from the last look at both languages and both widths. It holds everything in #339 to #355, so release this branch or the individual drafts, never both. #338 stays separate. If #338 is merged first, only `sw.js` and `scripts/sw-version.json` conflict: take a new version and write the fingerprint again.

## Input drafts

| Draft | Branch suffix after `codex/master-research-implementation-` | Input commit |
| --- | --- | --- |
| #339 | register | `c9d30b6073477b7d6dd36574374ded70f80a1ff5` |
| #340 | source-tools | `b5dfb2b5e58b63b87fb999b5165e45517a7c66cf` |
| #341 | argument-maps | `3c7471f30db1a3afe4c618c88aadf3ce919e93ee` |
| #342 | learning-progress | `0a0f8b8958f81b332fcec4cfb39f7a6c2682c233` |
| #343 | shiur-evaluation | `280f22cc523ba79426ca0bca2a89026a854f65bd` |
| #344 | word-lab | `47650e06bae0f946e4a1f3226964b8923b5bede6` |
| #345 | readings | `a9ad53f4d72a041eb790dd4fd8d2c112bf6ff2d7` |
| #346 | note-recovery | `3d4e9707554b2a580acbd1ff6c07aac3e201f976` |
| #347 | local-evidence | `b8a6e630a7caf68b03734162cac071e1b1ecd027` |
| #348 | sheet-sources | `3e6be5d809aaccde6544c5db41e11b60be7b0eaf` |
| #349 | touchquiz | `dc46b111c2ce33b506d053bc8070a335614a3531` |
| #350 | phrase-anchors | `2c0d23c3c19fd225fc6055268c6647e4db2a5f06` |
| #351 | layer-help | `bbb960735689fceb363a72b28a9515c0a97e6223` |
| #352 | study-practice | `129aeb9f26dac9274733c0d4298cecf77fbc43dc` |
| #353 | linked-editions | `badece936f8e78a4a5de035b7a10bc49f0c67866` |
| #354 | annotated-ui | `5302376e180f056b4a0d5ca2be49d4d0f6139a4c` |

## Shared files and regression checks

- Apply the sheet size limits (#348) alongside the Gemara layer controls (#351). Both use the same reader. Check that a full selection survives unchanged and that an oversized source credit leaves the existing draft alone.
- Check Word Lab (#344) in two tabs and verify that changing the account clears the local passage. Check literal retrieval (#347) against the normalized reference checker (#340) using the pinned source and its original offsets.
- Keep the research register, synthetic timing and local evidence scripts together. The first two add tests to the existing CI workflow. No runner or permission changes.
- Exercise exact source resolution (#340) with the edition panel (#353) and the interface (#354). Check that an unavailable Yerushalmi line explains the jump to its halachah. Preserve uncertain and conflicting source results. Test links back to their actual book, section and reader.
- Exercise Chazarah (#342), attached cards (#349) and the book picker (#354) together. Exercise the shelf keys in both directions and return from a section to its filtered title. Browse the library from a partially filled card, dismiss it with Escape, verify focus and the unfinished question, then save and reopen the original line.
- Preserve the local evidence asset from #347. Regenerate one service worker version and fingerprint for the actual combined assets. Repeat after any change in main, including library work. Recheck the workflow if #338 changes it.
- Keep the [baseline capability audit](RESEARCH-COVERAGE.md) separate from the [twelve-view interface checklist](ANNOTATED-INTERFACE.md). A passing build does not certify accessibility on physical devices, editorial accuracy, rights or consent.

Discarding this draft has no production or stored-data effect. Any future rollback of selected client changes should keep learner records intact, restore the corresponding assets and renew the cache version and fingerprint.
