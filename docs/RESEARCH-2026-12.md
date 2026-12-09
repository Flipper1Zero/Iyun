# Research notes, December 2026

Six research passes (web search and page reads, nothing downloaded or run) looked for ideas, data and tools for Iyun. Everything below is a **lead**, not a fact about this project: the reports were written by small models, several licenses were read from search summaries, and each line says whether it was confirmed. Before anything here is used, open the license file itself.

## Decisions taken from it

| Lead                                                                                                                | Decision                         | Why                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ask Dicta whether their Babylonian Aramaic word list (about 750,000 verb forms, Shmidman et al. 2020) can be reused | **Owner to ask**                 | It would be the biggest single gain for Aramaic roots, but its license is not published. Nothing is copied.                                                  |
| FSRS (ts-fsrs, MIT) instead of the Leitner boxes                                                                    | **Not now**                      | The boxes work, are understood, and are tested. FSRS needs real review data to tune. Revisit when there are users.                                           |
| Streaks                                                                                                             | **Keep them optional and quiet** | Practitioner writing links streak pressure to anxiety. Streaks stay private to the learner and are hidden in closed classrooms.                              |
| Chavruta matching with strangers                                                                                    | **Not built**                    | Safety and moderation cost is high, minors cannot be in open matching, and no evidence it helps. Teacher-arranged pairs only.                                |
| Daily quiz written from the daf (daf_quiz idea)                                                                     | **Not built**                    | A wrong attribution teaches a wrong thing. It needs answer keys written and reviewed by people who know the sources.                                         |
| Copying code from Sefaria, hebcal, KosherJava, Otzaria                                                              | **No**                           | Ideas are free, code is not. Otzaria's license is personal-use only. Zmanim and learning cycles are written here from the published equations and schedules. |
| Opening a "use my location" prompt                                                                                  | **No**                           | The site's Permissions-Policy blocks geolocation on purpose.                                                                                                 |

## Things worth doing that need no outside data

- Check text-spacing (WCAG 1.4.12) and focus-not-obscured (WCAG 2.4.11) on the readers.
- Keep the reader's place when a phone is rotated.
- A review count per daf (chazarah), separate from "learned".
- A visible note that iOS can clear offline files after about a week of not using the site.

## Data that might be added later (verify each license first)

| Source                                            | License as reported                           | Confirmed?                    | Use                                                               |
| ------------------------------------------------- | --------------------------------------------- | ----------------------------- | ----------------------------------------------------------------- |
| Open Scriptures Hebrew Bible morphology (morphhb) | CC BY 4.0                                     | Repo description only         | Word-by-word parsing for Tanakh                                   |
| Open Scriptures HebrewLexicon                     | CC BY 4.0 over public-domain BDB and Strong's | Project statement only        | Lexicon for Tanakh words                                          |
| UBS Dictionary of Biblical Hebrew                 | CC BY-SA 4.0                                  | On the publisher's page       | Learner lexicon; share-alike applies to derivatives               |
| Wikidata                                          | CC0                                           | Yes (Wikidata licensing page) | A scaffold for an index of sages; no ready Talmudic set was found |
| Brown-Driver-Briggs (1906)                        | Public domain in the US                       | Third-party statements        | Check whether Sefaria's export already has it                     |
| Jewish Encyclopedia (1901-1906)                   | Public domain                                 | Disputed on a talk page       | Background articles                                               |
| Hebrew Wikisource Vilna Talmud                    | Text public domain, wiki layer CC BY-SA       | Not confirmed for these pages | Overlaps Sefaria                                                  |

Not usable as far as found: Mechon Mamre (copyright claimed over its digital edition), PSHAT and TalmudLab (no license), Comprehensive Aramaic Lexicon (no redistribution terms), any commercial commentary. No openly licensed Daf Yomi or trop **audio** was confirmed; one claim that Mechon Hadar audio is CC BY 4.0 could not be verified and its podcast shows "all rights reserved".

## Hebrew word analysis (for the dictionary roots)

- The suggestion to keep only guesses that are real Jastrow headwords is already how `lexicon.js` works.
- Heavier tools (Nakdimon and Phonikud for vowels, DictaBERT-morph for tags, MIT or CC BY) would have to run at build time and are trained on Modern Hebrew, so their accuracy on Talmudic text is unknown. Measure before using.
- The measurement plan that was suggested is sound: a gold set of 400 to 600 tokens labeled by two people, top-1 and top-3 with confidence intervals, one change at a time on held-out tokens. The current 64-form test set is small and hand-picked.

## Learner and teacher needs (thin evidence)

Reddit could not be searched, and no survey of teachers was found, so this is blogs, publisher pages and app-store reviews. Repeated points: Aramaic vocabulary and no vowels or punctuation; a page that looks like a wall of text; losing the thread; not knowing where to start; wanting to save and resume a place; wanting a review count and the ability to turn cycles on and off; wanting side-by-side Hebrew and English; wanting hevruta worksheets and a way to close a sugya with a check. Complaints about ads and paywalls were not found for the apps that could be read.

## Fonts

Frank Ruhl Libre and Noto Rashi Hebrew are reported as SIL OFL. Culmus fonts (Frank Ruehl CLM, Taamey) have their own license file and must be read before shipping. SBL Hebrew is not OFL. Iyun already ships its fonts with their licenses in `fonts/`; this note is only a reminder not to add another without reading its file.

## Offline on iOS

WebKit can delete script-written storage (Cache Storage, IndexedDB, service worker registrations) after about seven days without use in Safari. Whether an installed home-screen app is exempt is disputed. The site already asks for persistent storage; the offline page should tell people they may need to download again.

## Second pass: verified against the files themselves (2026-12-09)

Two follow-up passes opened the actual files. Both are still model reports, so the numbers are worth one more look before anyone builds on them, but they are specific and checkable.

### Commentaries on the Bavli in Sefaria's open export

- The export is **not** under `raw.githubusercontent.com` (the text files are not in the Git repository). It is in the bucket `https://storage.googleapis.com/sefaria-export/`, and `books.json` in the repository gives each file's exact path. A merged file has no license field; the license is inside each individual version file.
- For Berakhot the Hebrew of **Rashba, Ritva, Rosh, Rif, Rabbeinu Yonah, Chidushei Agadot (indexed under that name, commonly called the Maharsha), Penei Yehoshua, Ben Yehoyada, Chiddushei Ramban, Shita Mekubetzet, Petach Einayim, Rashash, Maadaney Yom Tov** is public domain (or CC0 for Ben Yehoyada). The English is mostly the Sefaria Community Translation (CC0) and covers only a small part of each.
- **Meiri's** Hebrew (Wikisource) has the license "unknown" in the file, so the library leaves it out. So do Tosafot HaRosh, Haggahot Ya'avetz's sibling Tziyyun LeNefesh Chayyah and a few others. **Steinsaltz and Reshimot Shiurim** (Hebrew) are CC BY-NC. Ran, Maharam, Maharshal, Ein Mishpat, Tosafot Rid and Mesorat HaShas were not found for Berakhot.
- Used for: the "More commentaries on this amud" list in the daf reader. It links to the books the library already has; it does not copy text.

### Open Scriptures Hebrew Bible (morphhb): what is needed for a Tanakh grammar card

- **License (read from the repository)**: `LICENSE.md` says the work is based on the Westminster Leningrad Codex, which is in the public domain, and that the lemma and morphology data are **CC BY 4.0**, with the required credit "Original work of the Open Scriptures Hebrew Bible available at https://github.com/openscriptures/morphhb". The README asks users not to apply NFC normalization.
- **HebrewLexicon**: the project pages say CC BY 4.0, but the separate licenses of the Strong's and BDB components could not be confirmed. Read the repository's own files before using them.
- **Format**: one OSIS XML file per book (`wlc/Gen.xml` and so on, 39 files, about 28.5 MB in all, Genesis 1.9 MB, 20,629 words). A word looks like `<w lemma="1254 a" morph="HVqp3ms" id="01Nvk">בָּרָ֣א</w>`; prefixes are joined with a slash (`<w lemma="b/7225" morph="HR/Ncfsa">בְּ/רֵאשִׁ֖ית</w>`). The text has vowels and cantillation.
- **Tag scheme**: https://hb.openscriptures.org/HomeFiles/Morph.html. The first letter is the language (H or A), then the part of speech (N noun, V verb, A adjective, R preposition, C conjunction, T particle...), then type, stem, conjugation, person, gender, number, state. Example decodes that were checked against the file: `HVqp3ms` is Hebrew, verb, qal, perfect, third person masculine singular; `HVqw3ms` is wayyiqtol; `HVhw3ms` is hiphil wayyiqtol; `HNcmpa` is a common noun, masculine plural, absolute. The documentation's own example for הָ/אָרֶץ differs from the file (`HTd/Ncbsa` in the file), so decode from the file, not the page.
- **Alignment with Sefaria's text**: the consonants of Genesis 1:1 are identical in both, and the words match, but OSHB keeps prefixes inside one word with a slash. Aligning verse by verse would have to compare the consonants rather than the word counts, because maqaf-joined words may be one word in one source and two in the other.
- **Size to ship**: about 300,000 words; a compact JSON of lemma and morph per word per book would be roughly 4 to 5 MB for the whole Tanakh, loaded one book at a time.
- **Not built.** It is the next-largest piece of work that the research supports (a tap-a-word grammar card for Tanakh), and needs a build step, a decoder for the tag scheme checked against the official table, the credit above on the About page and the card, and tests on the alignment.
