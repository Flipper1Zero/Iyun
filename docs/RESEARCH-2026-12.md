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
