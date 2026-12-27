# Notices and credits

**Iyun**, the code in this repository, is free software under the [GNU General Public License v3.0 or later](LICENSE) (GPL-3.0-or-later). The [Sefaria project](https://github.com/Sefaria/Sefaria-Project) uses the same license, and this site is built on Sefaria's open dataset.

The license covers the **code** only. Texts, translations, fonts, and annotations are separate works with their own terms.

## Texts and translations (not stored in this repository)

`npm run build` downloads the open [Sefaria-Export](https://github.com/Sefaria/Sefaria-Export) dataset and builds the reading library on your machine. The dataset has no single license. _Each text carries its own_, in the `license` field of its JSON. The usual licenses are Public Domain, CC0, CC-BY, CC-BY-SA, and CC-BY-NC. The build keeps only those licenses, shows each text's version and license in the reader, and flags non-commercial (CC-BY-NC) texts.

**Some included editions are CC-BY-NC, so a site built from this repository is for non-commercial study unless you remove the NC texts.** See `scripts/build/build-texts.mjs`. Texts are never committed to this repository.

- Vilna Talmud (public domain), digitized on Hebrew Wikisource (CC BY-SA). The Ein Mishpat Ner Mitzvah notes and the reference markers in margins/ein-mishpat/ are taken from the same Hebrew Wikisource digitization (CC BY-SA 4.0, attribution: Hebrew Wikisource contributors; share-alike applies to these files). Rashi, Rashbam, and Tosafot, Vilna edition (public domain).
- Rashi and Tosafot English in the Berakhot reader data: Sefaria Community Translation (CC0) for 146 Rashi comments and 5 Tosafot comments, checked against Sefaria on 2026-12-22, and a Tosafot 2a translation by Jan Buckler (CC BY). 25 Tosafot comments could not be matched to a source today; the reader labels them "Translation source not yet verified".
- A. Cohen's 1921 _Berakoth_ (public domain), via Sefaria-Export.
- Daily learning schedules: [Sefaria's calendar API](https://developers.sefaria.org/reference/get-calendars) for the cycles it publishes; Nach Yomi, Amud Yomi and monthly Tehillim are worked out from their published orders.
- William Davidson English Talmud (CC-BY-NC), via Sefaria-Export, labeled "non-commercial use only".
- Pesach Haggadah English: the 1897 translation that Sefaria-Export records as "Green, 1897", marked Public Domain in that record. The record gives no source link, so the reader names the edition and its status only. The Hebrew is the public-domain text from daat.ac.il.

## Fonts (SIL Open Font License 1.1), in `fonts/`

Open Sans, Frank Ruhl Libre, Noto Rashi Hebrew, and Assistant. Each font's license text is next to it.

## Code we bundle or use

- [MiniSearch](https://github.com/lucaong/minisearch) 7.1.2 (MIT, Copyright 2022 Luca Ongaro) is vendored in `vendor/minisearch.js`. Its license is in `vendor/minisearch.LICENSE.txt`.
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) 6.0.1 (MIT, Copyright 2026 Open Spaced Repetition) is vendored in `vendor/ts-fsrs.umd.js` (the package's own UMD build, unmodified) and used by `chazarah.js` for spaced-repetition scheduling. Its license is in `vendor/ts-fsrs.LICENSE.txt`.
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 (MIT, Copyright Microsoft Corporation) is vendored in `vendor/voice/` (`ort.js`, `ort-glue.js`, `ort.wasm`; renamed, otherwise the package's own build). It runs the voice model in Audio sync. Its license is in `vendor/voice/ort.LICENSE.txt`.
- The voice model `vendor/voice/speaker.onnx` is CAM++ from Alibaba's [3D-Speaker](https://github.com/modelscope/3D-Speaker), [`iic/speech_campplus_sv_en_voxceleb_16k`](https://www.modelscope.cn/models/iic/speech_campplus_sv_en_voxceleb_16k/summary) (Apache-2.0), in the ONNX form published by [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). **Changed by Iyun**: the weights are stored as 8-bit numbers with a scale for each channel, to make the file smaller. It was trained on the VoxCeleb2 recordings (CC BY 4.0). Its license is in `vendor/voice/speaker.LICENSE.txt`.
- [axe-core](https://github.com/dequelabs/axe-core) (MPL-2.0) is a development dependency. It is used only by `npm run test:a11y`. We do not ship it.

## Annotations (`annotations/`)

The Shakla v'Tarya (argument-structure) annotations are **drafts**. They were produced with machine help for this project. The reader labels them "Draft · not reviewed". No person has reviewed them yet. A draft stays a draft until a named reviewer signs it off. Please check them against a trusted edition before you rely on them. While drafting, the English translations in the text library were used as context, and some of those editions are licensed CC-BY-NC.

They are offered under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), because the Hebrew text they annotate is itself CC BY-SA on Wikisource.

## Dictionary (Jastrow, built on request)

The tap-a-word dictionary has no data in this repository; it is generated by `node scripts/build/fetch-jastrow.mjs` and `node scripts/build/build-lexicon.mjs` (see `docs/DICTIONARY.md`). The data is Marcus Jastrow, _A Dictionary of the Targumim, the Talmud Babli and Yerushalmi, and the Midrashic Literature_ (London: Luzac, 1903), digitized by Sefaria. The script reads the license from Sefaria's own record of that version (at the time of writing: Public Domain) and refuses to build if the record has none. The card shows the dictionary's name and license. If Sefaria changes that record, re-check before redistributing a built copy.

## Trademarks

Iyun is independent. Sefaria did not make it, endorse it, or run it. "Sefaria" is the name of its owner. We use the name only to say where the texts came from and what Iyun works with.
