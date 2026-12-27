# Library quality review checkpoint — 2026-12-27

This folder contains **machine-assisted editorial review evidence and proposed learning maps**, not authoritative translations, not human-approved Torah, and not a release. Nothing here is loaded by the reader. Keep the latest main's source and provenance intact. No source data, recordings, private archives, original attributed English paragraphs, or withheld texts are included. Do not bulk-apply these ledgers. All human signoffs remain zero.

Baseline main: `035f68127fe8b316c66bacc2ee30e50c2ba838e5`.
Historical Shakla review branch head evaluated: `0563bcd928b884cb7596ebaf09d7c6a06d09a971`. Public build index observed: 2026-12-25 08:58:02 UTC. The files here deliberately project only public-safe metadata, source hashes, editorial notes, structural boundaries, and independent learning drafts. Source/license fields are retained to help reproduce the exact edition in a separately authorized local library; links are provenance, not permission to access or republish held content. Annotation contributions follow repository CC BY-SA 4.0 terms; source editions retain their own licenses, including CC BY-NC where noted. See [NOTICE](../../NOTICE.md), [CONTRIBUTING](../../CONTRIBUTING.md), [review guide](../../docs/REVIEW.md).

## Review snapshot

| Scope | Verified machine-assisted result | Remaining limitations |
|---|---|---|
| Bavli structure | 5,349/5,349 sides validated, 1,855,580 word keys. | 17 Tamid sides validated from exact reconstructed licensed data, not live reader. 4,738 historic draft sides differ substantively from main. |
| Bavli semantic ledger | 4,753 unique prior/fresh full-side review records, including four newly read sides. 105 displayed translation pairs freshly read across six sides. | 596 sides without records; 111 comparative-only sides still need actual reader English. 11 further role-window proposals are targeted, not whole-side semantic review. |
| Bavli prior target hashes | 16,568/16,939 exact both-language reference hashes, 334 English-only drift, 5 both-language drift, 32 unavailable. | 177 explicit correction targets stale; 153 unbound review notes plus one unbound page note, 25 Berakhot commentary credit issues. Hold all mismatched or unbound records. |
| Yerushalmi | 38 available tractates; 12,148 Hebrew units, 12,145 matching English coordinates. 115 targeted rereads plus 7 duplicate/parallel checks. | 248 Hebrew hashes and span bounds changed; 6,664 English hashes drifted. 98 Niddah units outside available count remain held. Three exact English gaps (Shabbat 16:3:7, Sanhedrin 6:6:2, Beitzah 1:1:7). |
| Tanakh | 39 volumes; 23,206 Hebrew/English paired verses, 46,412 exact cleaned text matches, zero mismatches. | Source fidelity, not semantic or scholarly signoff. |
| Chumash commentary | Five Rashi and five Onkelos volumes checked. 5,846 aligned Onkelos pairs; 7,828 Hebrew Rashi comments, 7,797 English counterparts. | 31 Rashi gaps; fourteen originally proposed explanations, seventeen held. This public projection holds a further five sensitive/historical proposals, nine original notes included. |
| Library | 2,018 unique public indexed titles; 888 with named English metadata, 1,130 without. 1,422 linked commentary titles. All 1,854 live shelf rows resolve in metadata. | 192 titles excluded by rights policy; 48 missing-English titles have unverified candidate metadata, 1,082 do not. Never treat version names alone as license or coverage. |
| Non-Talmud review queue | 1,389 titles, 668 with and 721 without English metadata. | 53 historical alignment flags; each book needs direct source comparison and substantive review. |
| Mishnah source pass | 33/63 base tractates checked; 2,180 Hebrew and 2,176 English cleaned text matches. Four missing English segments: Megillah 1:9–11, Ketubot 8:8. | 30 source comparisons pending; retain hold, no denied access retries. Original gap drafts created separately, only hash/reference ledger included here. |

## Source-bound study-map drafts

- Genesis Bereishit, Noach, Lech Lecha, Vayera (through Genesis 22:24): 572 distinct verse references, 111 original topic/narrative spans, 1,144 Hebrew/English SHA-256 anchors checked, no gaps or overlaps. The reference/hash record remains for 22 sensitive study spans without public explanatory prose; 89 original explanations and review questions included.
- Mishnah Berakhot and Megillah: 90 mishnayot, 289 checked exact Hebrew character ranges; all source hashes and contiguous boundaries verified. 61 sensitive/historical spans represented by range and hold only; 228 original learning summaries included. Source-anchor strings omitted to avoid republishing source excerpts. Torat Emet 357 (CC-BY-NC), and respective named English editions.
- Rashi source gaps, Bavli role windows, and Yerushalmi proposals remain reference- and hash-bound proposals. This checkpoint includes independent safe short draft renderings where appropriate, not a rewritten attributed edition or full copied text. Adapted English witness passages and sensitive explanatory proposals are held rather than exported.

## Verification and future checkpoints

The five large metadata-only JSON ledgers are stored as deterministic gzip files; read with any gzip-capable JSON tool. This keeps the checkpoint compact without dropping records. The remaining JSON and all learning maps are plain text.

Run `python3 review-uploads/library-quality-20261227/validate-checkpoint.py` to check public JSON, payload counts, verse-hash fields, ordered contiguous boundaries, no raw witness arrays or copied source-anchor field, and explicit draft-only states. To compare actual Hebrew hashes and offsets again, supply an independently authorized local copy of the original named edition files; this public checkpoint validator does not fetch or infer missing content. Source retrieval is not part of its scope.

For future incremental checkpoints:

1. Continue from Chayei Sarah, Genesis 23:1, and remaining locally available Mishnah sources; follow the ordered non-Talmud queue. Do not retry a denied source route or include withheld books. Preserve original reading coordinates, date, edition, rights and source hash.
2. Compare the exact Hebrew/English text and known alignment separately from actual semantic study. Use distinct genre-specific structures, independent wording, and source anchors, not forced Gemara categories for other texts.
3. For an existing edition, check rights and target identity before drafting. Use an independently attributed explanation or translation layer rather than silently editing another translator’s text. Hold unknown sources and ambiguities.
4. Close and verify each completed bounded batch (e.g. four daf sides or a chapter/parsha), add only public-safe ledgers and original draft notes to this branch, check current remote head, and checkpoint with an ordinary commit. Record exact counts, omitted material, pending source checks and human review status.
5. Keep all editorial proposals out of production and out of main until separately approved; never merge or deploy automatically. Qualified registered human Torah reviewers must decide whether a draft can be marked reviewed.
