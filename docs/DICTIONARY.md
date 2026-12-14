# Aramaic–English dictionary (tap a word)

Status: the lookup is built and tested, and there is now a **tool that builds the real Jastrow dictionary** (about 32,500 headwords, 43,600 lookup keys with alternate spellings). The site ships with no dictionary data until someone runs the two commands below, because `texts/` is generated and not committed. Nothing is invented: no data means no card.

## Production (decided 2026-12-08)

The owner chose to use Sefaria's Jastrow. The Deploy workflow now runs the two commands below after the text build (before `build:site`), and `verify-library.mjs --base` checks that every dictionary shard is served from the deployed host. The license check in `fetch-jastrow.mjs` still stops the build if Sefaria's record has no license. Nothing is deployed until someone runs the Deploy workflow.

## How to get the real dictionary

```bash
node scripts/build/fetch-jastrow.mjs --out jastrow-entries.jsonl
node scripts/build/build-lexicon.mjs jastrow-entries.jsonl
```

Then `npm run build:site` (or the usual `npm run build`, and re-run the second command after it, since `npm run build` rewrites `names.json`) and deploy as usual. Both steps need only Node, no packages. The first one:

1. reads the license from Sefaria's own record of the Jastrow version (`/api/texts/versions/Jastrow`) and **stops if that record has no license**. At the time it was written, the record said `Public Domain`, version "London, Luzac, 1903", digitized by Sefaria.
2. streams Sefaria's public database dump (`storage.googleapis.com/sefaria-mongo-backup/dump_small.tar.gz`, about 2.7 GB, takes about a minute on a fast connection), keeps only the lexicon collection, and discards the rest.
3. takes the entries whose lexicon is "Jastrow Dictionary", flattens the numbered senses to text, and adds the alternate spellings as extra lookup keys (after all the main headwords, so a main entry is always listed first). Entries that have only a grammar label and no sense text are skipped.

If you are behind a proxy, Node needs `NODE_USE_ENV_PROXY=1` (and `NODE_EXTRA_CA_CERTS` for a custom CA) for the first command. To work from a copy of the collection you already have: `--bson path/to/lexicon_entry.bson`.

## What was checked

| Source                                   | Finding                                                                                                                                                                                                                |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sefaria-Export (`books.json`)            | Has only the **schema** of Jastrow, not the entries.                                                                                                                                                                   |
| Sefaria lexicon API (`/api/words/...`)   | Works (the entry shape is the same as in the dump), but returns one headword per call, so a full crawl would be about 30,000 requests. The dump is the polite way to get everything.                                   |
| Sefaria's own version record for Jastrow | `license: Public Domain`, `digitizedBySefaria: true`, `versionTitle: London, Luzac, 1903`, source `nli.org.il`. This is Sefaria stating the license of its own digitization, which is what the tool reads and credits. |
| Jastrow's text                           | Published 1903, public domain in the US.                                                                                                                                                                               |
| Hugging Face "NuBerea/jastrow-lexicon"   | Gated and a third-party repackaging, not needed now.                                                                                                                                                                   |

Checked against real data: tapping a word in Berakhot 2a opens real entries (for example רבן, "chief, teacher … Rabban, a title of scholars"). The definitions keep Jastrow's abbreviations and cross-reference words; they are shown as plain text, so the links inside Sefaria's version are dropped.

The builder refuses a file with no license, skips entries without a headword or definition, and strips any HTML from definitions. Re-run it after every `npm run build`.

## How the card behaves

- Tap a word in the daf or in the book reader: if the word (letters only, no niqqud, final letters folded) is a headword, a card shows the entry with the dictionary's name and license.
- No exact match: it tries without 1–2 leading prefix letters (ו ה ד ב ל מ כ ש) and says plainly that it is a guess.
- No match or no dictionary: nothing appears. Escape or ✕ closes the card.
- Definitions are shown as text only, never as markup.
- Words mode English is untouched.

## Not done yet

- Verb conjugation. Prefixes (ו ה ד ב ל מ כ ש, one or two) and a few noun endings (plural ים and ות, ין, definite א, תא, ה) are tried, and every such match is labeled as a guess on the card. Verb forms are not mapped to roots, because guessing those would show wrong entries.
- Sefaria's Klein and Ben Yehuda dictionaries and "A Dictionary of the Talmud" are in the same dump, but their licenses were not checked, so they are not built.
- The definitions are Jastrow's own, in English, with his abbreviations. Nothing was edited or translated.
