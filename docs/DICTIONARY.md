# Aramaic–English dictionary (tap a word)

Status: the lookup is built and tested, but **the site ships with no dictionary data yet**. A real dictionary has to be supplied and its license confirmed first. Nothing is invented: no data means no card.

## What was checked (and what was not)

| Source                                                | Finding                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sefaria-Export (`books.json`, last export 2026-11-30) | Has only the **schema** of Jastrow (`schemas/Jastrow.json`, also Klein, Ben Yehuda, A Dictionary of the Talmud). The entries themselves are not in the export.                                                                                                                                      |
| Sefer HeArukh in the export                           | Hebrew entries explaining Hebrew/Aramaic words (not English). The English "Community Translation" is a single short segment, so it is not a dictionary. Licensed CC0 but not usable for this feature.                                                                                               |
| Sefaria lexicon API (`/api/words/...`)                | **Blocked from the build environment** (sefaria.org is not reachable through the session proxy), so nothing could be downloaded or checked here.                                                                                                                                                    |
| Jastrow's text                                        | Published 1903, so the original is public domain in the US. That is the original book, not any particular digitization.                                                                                                                                                                             |
| Sefaria's license for the Jastrow digitization        | **Not verified.** Sefaria says each text version has its own license and that unlabeled texts have not had their copyright status verified. A third-party Hugging Face repackaging claims CC BY 4.0 for its layout and public domain for the text, but that is the uploader's claim, not Sefaria's. |

So the licensing question is open until someone looks at the license notice on Sefaria's Jastrow page (or the version metadata) and confirms it.

## What is needed from you

1. Get a Jastrow dump from a machine that can reach sefaria.org (or another source you are allowed to use), and confirm its license.
2. Put it in the JSON Lines shape below, one entry per line, with the license in every line:

```json
{
  "headword": "מילתא",
  "definition": "word, matter ...",
  "lexicon": "Jastrow Dictionary",
  "license": "Public Domain"
}
```

3. Build it into the library:

```bash
node scripts/build-lexicon.mjs entries.jsonl
```

This writes `texts/lexicon/` (sharded by first letter, so a tap fetches one small file) and adds a `lexicon` entry (name, license, count) to `texts/names.json`. Run it again after every `npm run build`, since that rebuilds `names.json`.

The builder refuses a file with no license, skips entries without a headword or definition, and strips any HTML from definitions. If the source's own shape differs (for example the Sefaria API's nested senses), a small converter to the shape above is all that is needed; check it against the real data before relying on it.

## How the card behaves

- Tap a word in the daf: if the word (letters only, no niqqud, final letters folded) is a headword, a card shows the entry with the dictionary's name and license.
- No exact match: it tries without 1–2 leading prefix letters (ו ה ד ב ל מ כ ש) and says plainly that it is a guess.
- No match or no dictionary: nothing appears. Escape or ✕ closes the card.
- Definitions are shown as text only, never as markup.
- Words mode English is untouched.

## Not done yet

- Real data, plus the license confirmation above.
- Lookup in the book reader (`book.html`); it is only wired into the daf for now.
- Mapping Aramaic inflection (plural endings, verb forms) to headwords; only prefixes are tried.
