# Daf commentary coverage follow-up

Date: 2026-12-29  
Source: CI run #1250 production-distribution audit, built with `allow-nc`

This is a coverage audit, not a claim that every page without a commentary is missing an expected printed commentary. Some dapim legitimately have no Tosafot in the Vilna layout. Each candidate gap must be checked against the printed daf and an exact, reusable source edition before import.

## Current coverage

| Measure | Count |
|---|---:|
| Dapim audited | 5,332 |
| Dapim with Rashi | 5,033 |
| Dapim with Rashbam fallback | 296 |
| Dapim with Rashi or Rashbam | 5,329 |
| Dapim with Tosafot | 5,151 |
| Dapim with both Rashi/Rashbam and Tosafot | 4,860 |
| Dapim with neither Rashi/Rashbam nor Tosafot | 0 |
| Dapim without Rashi or Rashbam | 3 |
| Dapim without Tosafot | 181 |

The three pages without either Rashi or Rashbam are two in Zevachim and one in Makkot. Verify against the printed Vilna layout before treating them as defects.

## Highest raw Tosafot-absence counts

| Tractate | Dapim without Tosafot |
|---|---:|
| Sanhedrin | 50 |
| Nedarim | 19 |
| Sotah | 14 |
| Berakhot | 12 |
| Yoma | 12 |
| Horayot | 11 |
| Shabbat | 9 |
| Bava Batra | 8 |
| Keritot | 6 |
| Pesachim | 5 |
| Beitzah | 4 |
| Kiddushin | 4 |
| Zevachim | 4 |

These are raw distribution counts. They are not automatically missing-source counts: Tosafot may not appear on every amud in the traditional layout.

## Ein Mishpat / Ner Mitzvah margin coverage

The audit found imported margin references on these tractates:

| Tractate | Dapim with margin data | Markers |
|---|---:|---:|
| Bava Batra | 101 | 299 |
| Bava Metzia | 51 | 217 |
| Beitzah | 9 | 48 |
| Berakhot | 35 | 151 |
| Chagigah | 20 | 61 |
| Eruvin | 74 | 236 |
| Gittin | 56 | 252 |
| Ketubot | 77 | 283 |
| Kiddushin | 55 | 246 |
| Makkot | 18 | 72 |
| Megillah | 15 | 58 |
| Moed Katan | 8 | 21 |
| Nazir | 59 | 201 |
| Pesachim | 123 | 450 |
| Rosh Hashanah | 32 | 93 |
| Sanhedrin | 53 | 178 |
| Shabbat | 106 | 397 |
| Shevuot | 32 | 122 |
| Sotah | 36 | 116 |
| Sukkah | 52 | 182 |
| Taanit | 22 | 60 |
| Yevamot | 119 | 495 |
| Yoma | 73 | 198 |

The remaining tractates are marked as having no imported margin file in this audit. That is a sourcing backlog, not permission to copy a modern printed layout. Research the underlying public-domain source, confirm its license, and preserve attribution before adding anything.

## Implementation order

1. Inspect all three Rashi/Rashbam gaps in Zevachim and Makkot against a trusted Vilna daf image and the exact imported commentary source.
2. Inspect the 181 Tosafot-absent amudim against the traditional page layout; classify each as expected absence, source gap, mapping/slug error, or rights withholding.
3. Prioritize genuine source gaps in frequently learned tractates (Sanhedrin, Nedarim, Sotah, Berakhot, Yoma, Horayot, Shabbat).
4. For every candidate, inspect the exact Sefaria version metadata and source text; reject unknown/restricted licenses.
5. Run daf-to-commentary alignment, duplicate/ordering checks, reader smoke tests, and a post-rights production coverage audit.
6. Extend Ein Mishpat only from an identified, rights-cleared source edition; never infer that an unimported tractate's margin notes are public domain.

## Acceptance criteria

- Every gap has a page-level reason code and source citation.
- No commentary is fabricated or silently substituted.
- A different commentary is never labeled Tosafot.
- Every imported version has explicit license and source metadata.
- Post-rights production coverage is recalculated and compared with this baseline.
