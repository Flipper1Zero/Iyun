# Licensing research notes for candidate dependencies and datasets

Read on 2026-12-13 via WebFetch/WebSearch. These are research notes, not legal advice.

Conventions: "read" means I fetched the page and saw the quoted text. "Not read" or "not found" means I could not
verify it; no license is guessed. Fetch tools summarize pages, so exact wording should be re-checked against the
linked page before release. Project assumptions: code is GPL-3.0-or-later, no commercial redistribution is assumed,
and the site ships derived static data.

General rule used below: "no license found" means all rights reserved. Do not copy or redistribute such material
without permission.

## 1. ts-fsrs
- URL: https://github.com/open-spaced-repetition/ts-fsrs (read 2026-12-13). npm registry (`ts-fsrs` 6.0.1) also says MIT.
- Code: MIT. Data: none. Weights: none. FSRS default parameters are numbers in code (MIT).
- GPL-3.0-or-later compatible (MIT is permissive). Obligation: keep the copyright and permission notice.
- Discrepancy: none. The GitHub page shows no README license section, only the sidebar label and LICENSE file.
- Approach: depend on it from npm and include the MIT notice in third-party notices.

## 2. Hebcal (hebcal-core, hebcal-learning)
- URLs: https://github.com/hebcal/hebcal-es6 (npm `@hebcal/core` 6.17.1) and https://github.com/hebcal/hebcal-learning
  (npm `@hebcal/learning` 6.13.2). Read 2026-12-13, plus raw LICENSE and package.json.
- `@hebcal/core` code: package.json says `GPL-2.0-or-later`. The GitHub sidebar says "GPL-2.0", and the LICENSE file
  is the stock GPL v2 text. The stock text only grants "or later" through a notice in the code, so the license is
  ambiguous. The "or later" grant is in package.json only.
- `@hebcal/learning` code: BSD-2-Clause per sidebar and package.json (consistent). Data: the schedules are computed
  in code. I did not audit them for embedded third-party tables.
- GPL-2.0-only code cannot be combined into a GPL-3.0 work. GPL-2.0-or-later can. The package.json declaration is
  the evidence for the latter, so source-file headers and the upstream maintainer's intent should be confirmed.
  BSD-2-Clause is compatible.
- Obligations: GPL notices and source availability for core. Keep the BSD notice for learning.
- Approach: build-time use of `@hebcal/learning` is fine. For `@hebcal/core`, ask upstream (or check file headers)
  to confirm "or later" before bundling it into shipped client code. If unconfirmed, compute dates server-side or at
  build time and ship only the output data (facts such as dates are not code), or avoid linking it.

## 3. Bekiut code and Mishnah-Bavli mapping
- URL: https://github.com/EzraBrand/bekiut (read 2026-12-13); also https://github.com/EzraBrand (profile).
- Code: README says "original application code is available under the MIT License". The LICENSE file text was not
  shown to me. Third-party texts, translations and datasets "keep their own licenses"; MIT does not relicense them.
- Mapping data (`mishnah-map` JSON/TS): no source or license named in the Bekiut README. A ChavrutAI post
  (https://www.ezrabrand.com/p/introducing-chavrutais-mishnah-talmud) says its mapping was "forked" from Sefaria's
  Mishnah Map (2,390 mappings, 37 tractates) and states no license. I could not locate the upstream Sefaria file or
  its license. Bekiut's own entry on Sefaria's "powered by" site was not found.
- Code is GPL-compatible (MIT). The mapping's license is unknown, so its compatibility is unverified.
- Approach: do not copy Bekiut's mapping file. Derive the mapping from Sefaria's own data (Sefaria-Export links or
  its published Mishnah-Talmud links), citing Sefaria, or ask the author/Sefaria which license applies. Re-implementing
  ideas from MIT code needs only a notice if code is copied.

## 4. Dicta vocalized Bavli / Nakdan
- URL: https://github.com/Dicta-Israel-Center-for-Text-Analysis/Talmud-Bavli-with-Nikud (read 2026-12-13).
- Data: the README states "CC BY-SA" with the attribution line "This text of the Babylonian Talmud was vocalized by
  Dicta: The Israel Center for Text Analysis." The CC version is not stated. There is no LICENSE file in the listing,
  and the README is the only statement. Code: none.
- Nakdan tool (https://nakdan.dicta.org.il/): I found no terms of use or license on the page. Free to use per the 2020
  ACL demo paper, but that is not a license for redistributing outputs or for API use. Weights: not covered here.
- Share-alike: derivatives (the vocalized text, adaptations) must carry CC BY-SA and attribution. CC BY-SA is a data
  license and is not the GPL. Keep the data separate from the code, labeled with its own license.
- The base text underneath (Sefaria / William Davidson edition?) is not identified, so inherited terms are unknown.
- TalmudLab's repo (https://github.com/TalmudLab/talmud-word-translation) says it uses two proprietary Dicta datasets,
  with access granted privately and no redistribution terms. Do not reuse that data via TalmudLab.
- Approach: either link out to Dicta/Sefaria vocalized views, or ship vocalized text as a clearly attributed
  CC BY-SA layer. Before shipping, email Dicta to confirm the CC version and the underlying text's rights.

## 5. Sefaria-Export and the Sefaria links dataset
- Sefaria-Export: https://github.com/Sefaria/Sefaria-Export (read 2026-12-13). LICENSE.md: "Each text is licensed
  separately, so there is no overall license for this repository." Each version's JSON has a `license` field, "generally one
  of Public Domain, CC0, CC-BY, CC-BY-SA, CC-BY-NC". The README only says "See LICENSE.md".
- Links dataset: https://huggingface.co/datasets/Sefaria/links (README YAML read 2026-12-13): `license: gpl-3.0`, with
  no other licensing text.
- Discrepancy: the card's blanket GPL-3.0 conflicts with Sefaria-Export's per-text licensing. Links are
  cross-references to texts of mixed license. They are mostly references (not text), but any link carrying text, and
  anything derived from NC texts, cannot be assumed GPL-clean. The GPL-3.0 on the card is a Sefaria declaration. It does
  not relicense the underlying texts. A third-party mirror (mehdie/sefaria) tags CC-BY-4.0 and says each source is
  individually licensed, which shows the confusion.
- Code (Sefaria-Project): GPL-3.0 per repo page; Sefaria's own llms.txt says AGPLv3. Discrepancy, unresolved. This
  is code only and not used here.
- Text license examples (from the field values above; per-text assignments not verified for each title): Public Domain
  and CC0 need no attribution. CC-BY needs attribution. CC-BY-SA needs attribution and share-alike. CC-BY-NC needs
  attribution and bars commercial use. Press coverage and a Sefaria page I found say the William Davidson
  (Steinsaltz) Talmud translation is under a CC non-commercial license; a Forward article says otherwise. Check the
  `license` field of each version you ship, not press.
- Approach: at build time, read each version's `license` and `versionTitle`. Allowlist only Public Domain, CC0,
  CC-BY and CC-BY-SA texts for shipped static data, with per-text attribution (title, source, license, link). Treat
  CC-BY-NC texts as link-out only, or display live from Sefaria's API. Do not mix NC text into redistributed data. Use
  links as pointers, and keep the data's license separate from the code's.

## 6. Joshua Waxman, Punctuated Talmud repository
- Not found. Searches returned the paper "Projecting Punctuation from an Interpolated Translation and Commentary"
  (2022) but no repository. github.com/Joshua2 shows no public repositories. The punctuated output is derived from
  Sefaria's William Davidson edition, so inherited Sefaria terms probably apply (unverified).
- License: unknown. Not safe to use.
- Approach: ask the author for the repository URL and an explicit license. Meanwhile, generate punctuation at
  build time with models whose license is clear, or skip it.

## 7. Talmud Punctuator models (A, A-Q, D-Q)
- URLs (read 2026-12-13): https://huggingface.co/Joshua2/talmud-punctuator-A-quotes,
  .../talmud-punctuator-A-quotes-question-normalized, .../talmud-punctuator-D-sefaria-quotes. No GitHub code found.
  Model A (without quotes) was not located.
- Weights: all three show `license: mit`, with no other license text. Base model: dicta-il/BEREL_3.0 (Apache-2.0).
- Training data: A-Q is "Al HaTorah only" (Berakhot); D-Q is Sefaria's William Davidson edition (Berakhot and Shabbat
  excluded). Neither card states the training data's license.
- GPL-compatible as a tool (MIT weights, Apache base). Whether a model trained on possibly NC text is itself
  affected is unsettled; the cards do not address it.
- Approach: run inference at build time, ship only output, and note that it is machine-generated by these models
  (MIT notice). Because of the unclear training-data terms (Al HaTorah and the William Davidson edition), ask the
  owner to confirm before shipping output derived from them. Outputs derived from NC input text remain NC-sensitive.

## 8. Rabbinic Chunker
- URL: https://github.com/ERC-Midrash/rabbinic_chunker (read 2026-12-13). No license in the sidebar, no LICENSE file
  in the listing, and the README (Python >= 3.11) has no license or data statement. Paper: https://aclanthology.org/2025.alp-1.1
  (the paper page is CC BY 4.0; that covers the paper only). The paper says tools and a dataset are released at the repo.
- Code, data, weights: no license found, so all rights reserved by default.
- Approach: do not copy or redistribute. Open an issue or email the authors (Shmidman group) asking for a license
  on code, data and the `bert_chunker` weights. Until then, implement our own segmenter using the paper's published ideas.

## 9. BEREL / DictaLM / BERURIA / BGE-M3 weights
- BEREL 3.0 (https://huggingface.co/dicta-il/BEREL_3.0, read 2026-12-13): Apache-2.0. Cite the Shmidman et al. paper
  (arXiv:2208.01875), as the card requests. Not a license term, but courteous and expected.
- DictaLM 2.0 (https://huggingface.co/dicta-il/dictalm2.0): Apache-2.0 on the card. The card does not discuss its Mistral-7B base.
- BGE-M3 (https://huggingface.co/BAAI/bge-m3): MIT.
- BERURIA (https://huggingface.co/Sefaria/BERURIA): the card has no license field and no license text (YAML has only
  language, library_name, pipeline_tag, base_model, datasets, tags). Base is answerdotai/ModernBERT-base, training data
  Sefaria/BERURIA-training-data (neither license checked by me). License: unknown.
- Apache-2.0 is compatible with GPL-3.0 (one-way). Apache-2.0 needs the license text, notices and change statements.
  MIT needs the notice. Weights are not code, but these licenses cover both.
- Approach: use BEREL 3.0 and BGE-M3 freely with a notices file. DictaLM, if used, only with attribution. Do not use
  BERURIA until Sefaria states a license (ask Sefaria or check the training-data card). Embeddings computed with an
  open-weights model are our derived data; the source texts' licenses still govern what we may publish.

## 10. Open Siddur
- URL: https://github.com/OpenSiddur/opensiddur (LICENSE read 2026-12-13). The README has no license statement.
- Code: the LICENSE file says most source is LGPL-3.0-or-later and schemas GPL-3.0-or-later (file names GPL-3,
  LGPL-3, PERMISSIVE, CC-BY, CC-BY-SA, CC0 sit in the root). `lib/` holds third-party files with their own terms.
  Fonts BHebrew/BHebrewSR are SIL OFL.
- Data: each text carries CC0 1.0, CC BY 3.0 or CC BY-SA 3.0, "so the individual text file identifies which one applies".
- Compatible for code (LGPL/GPL 3+). Texts need per-file attribution; CC BY-SA 3.0 needs share-alike under the same
  license (not GPL, and it is not a one-way compatible license for us).
- Approach: use texts only after reading each file's license metadata. Ship CC0 and CC-BY texts with attribution, and
  CC-BY-SA only as a separately labeled share-alike layer. Do not copy `lib/` content without checking it.

## 11. Front-end libraries (npm registry `license` field, read 2026-12-13; GPL-3.0-or-later compatible)
| Library | Version | SPDX | GPL-3.0-or-later compat |
|---|---|---|---|
| Tiptap core (@tiptap/core) | 3.35.2 | MIT | Yes |
| Yjs | 13.6.33 | MIT | Yes |
| Cytoscape.js | 3.35.1 | MIT | Yes |
| SortableJS | 1.15.7 | MIT | Yes |
| jsdiff (npm `diff`) | 9.0.0 | BSD-3-Clause | Yes |
| WaveSurfer.js | 8.1.2 | BSD-3-Clause | Yes |
| PDF.js (pdfjs-dist) | 6.5.438 | Apache-2.0 | Yes (one-way into GPL-3.0) |
| Perfect Freehand | 1.2.3 | MIT | Yes |
Keep each library's notice in a third-party notices file. Apache-2.0 (PDF.js) also needs its license text and NOTICE.
Only the npm registry field was checked, not repository LICENSE files. Tiptap Pro extensions are separately licensed
and are not covered.

## 12. ivrit.ai Whisper models and datasets
- URLs: https://huggingface.co/ivrit-ai (index), https://huggingface.co/ivrit-ai/whisper-large-v3 and
  https://huggingface.co/datasets/ivrit-ai/knesset-plenums, https://www.ivrit.ai/en/the-license/ (read 2026-12-13).
- Weights: the index lists the models as Apache-2.0, and whisper-large-v3 shows Apache-2.0, fine-tuned from
  openai/whisper-large-v3. Per-model cards for the others (turbo, ct2, onnx, ggml, yi-*, zipformer) were not read
  individually. The card says to follow the original Whisper card (MIT upstream, not verified here).
- Datasets: the "ivrit.ai License" (v2 for crowd-recorded data; v1 for older sets). Per its page: the data may be used,
  modified and distributed only "for the express purpose of either (a) training AI models, or (b) academic research"
  (v1: AI training only); the page says it is CC BY 4.0-based; deepfakes and voice or likeness simulation are
  prohibited; export controls apply. Access on Hugging Face is gated. The overview text says "any reasonable purpose,
  including commercial", while the license text does not separately mention commercial use. This is a discrepancy.
- Training data of the models includes Knesset plenum audio and crowd transcription, with no terms stated on the card.
- Approach: use the Apache-2.0 models in the build pipeline or user-run transcription. Do not redistribute the
  datasets or audio. If we only train or run models, cite ivrit.ai. A site that publishes transcripts from user-supplied
  audio is outside the dataset license, but confirm with ivrit.ai before shipping any transcript from their data.

## Summary table
| Candidate | Code license | Data license | Weights license | GPL-compat | Recommended approach | Needs owner approval |
|---|---|---|---|---|---|---|
| ts-fsrs | MIT | n/a | n/a | Yes | npm dependency, notice | N |
| hebcal-core | GPL-2.0-or-later (package.json) vs GPL-2.0 (GitHub label/LICENSE) | n/a | n/a | Only if "or later" holds | confirm headers/ask; else build-time output only | Y |
| hebcal-learning | BSD-2-Clause | n/a | n/a | Yes | npm dependency, notice | N |
| Bekiut code | MIT | Mishnah map: unknown (derived from Sefaria) | n/a | Code yes; data unverified | derive map from Sefaria; ask author | Y |
| Dicta vocalized Bavli | none | CC BY-SA (README, version unstated) | n/a | Data is separate from code | link out or ship as attributed BY-SA layer; email Dicta | Y |
| Dicta Nakdan tool | n/a | no terms found | n/a | Unknown | link out | N |
| Sefaria-Export | none overall | per text: PD/CC0/CC-BY/CC-BY-SA/CC-BY-NC | n/a | Per text | allowlist PD/CC0/CC-BY/CC-BY-SA with attribution; NC link-out only | Y |
| Sefaria links (HF) | n/a | gpl-3.0 (card) vs per-text | n/a | Card yes, upstream unclear | use as pointers, attribute | N |
| Waxman Punctuated Talmud | not found | not found | n/a | Unknown | ask author | Y |
| Talmud Punctuator A/A-Q/D-Q | not found | n/a | MIT (training data unclear) | Yes | build-time inference; confirm | Y |
| Rabbinic Chunker | none found | none found | none found | No (all rights reserved) | do not use; ask authors | Y |
| BEREL 3.0 | n/a | n/a | Apache-2.0 | Yes | use with notice and citation | N |
| DictaLM 2.0 | n/a | n/a | Apache-2.0 | Yes | use if needed, with attribution | N |
| BERURIA | n/a | n/a | none stated | Unknown | do not use until stated | N |
| BGE-M3 | n/a | n/a | MIT | Yes | use with notice | N |
| Open Siddur | LGPL-3+/GPL-3+ | per text CC0/CC-BY 3.0/CC-BY-SA 3.0 | n/a | Code yes; texts per file | per-file allowlist | N |
| Tiptap core, Yjs, Cytoscape.js, SortableJS, Perfect Freehand | MIT | n/a | n/a | Yes | npm, notices | N |
| jsdiff, WaveSurfer.js | BSD-3-Clause | n/a | n/a | Yes | npm, notices | N |
| PDF.js | Apache-2.0 | n/a | n/a | Yes | npm, notices | N |
| ivrit.ai models | n/a | n/a | Apache-2.0 (whisper-large-v3; others unchecked) | Yes | use; cite | N |
| ivrit.ai datasets | n/a | ivrit.ai License v1/v2 (AI training/research) | n/a | No (use-restricted) | do not redistribute | N |

## Decisions that genuinely require the owner
1. Whether to accept CC-BY-NC texts (e.g. William Davidson Talmud translation, if it carries that license).
   Recommendation: no, since no commercial redistribution is assumed but a hosted site may be judged
   commercial-adjacent. Show them only by link-out or live Sefaria API, and ship only PD/CC0/CC-BY/CC-BY-SA.
2. Whether to accept a CC BY-SA data layer (Dicta nikud, Open Siddur CC-BY-SA) alongside GPL code. Recommendation:
   yes, as a separately labeled data package with attribution, kept out of the code license.
3. Contacting rights holders. Recommendation, in order: (a) Rabbinic Chunker authors for a license; (b) Waxman for his
   repository and a license; (c) Dicta to confirm the CC version and the underlying text; (d) Sefaria about the BERURIA
   license and the links-dataset GPL declaration; (e) EzraBrand/Bekiut about the mapping source; (f) Hebcal to confirm
   "GPL-2.0-or-later" in file headers.
4. Whether to ship machine-generated punctuation from the Talmud Punctuator models given unclear training-data terms.
   Recommendation: wait for answer from item 3(b); until then, do not ship.
