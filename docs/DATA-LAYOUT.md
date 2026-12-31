# Data layout (for people building on Iyun's texts)

Iyun serves its library as plain static JSON, so any tool can read it without a key or an API. This page describes the files as they are built by `npm run build` (see `scripts/build/`). It was written from the real build output on 2026-12-07; field names are the ones in the files. Texts keep the licenses and credits recorded in `NOTICE.md` and in each file's own `sources` / `credit` fields.

Nothing here is a stability promise: the layout can change between releases, so read `sw.js` (`VERSION`) or the build date in `texts/names.json` (`generated`) if you cache.

## Files

| Path | What it is |
| --- | --- |
| `texts/names.json` | Index. `names` maps a menu name (for example `Bereishit`) to `{ title, ref }`; `books` maps English titles to menu names; `aliases` maps readable names (`genesis`) to hashed file names (`genesis-17b30f`); `dafs` maps a tractate menu name to its daf file slug; `lexicon` is present only when a dictionary was built; `unavailable` and `commentaries` list what is missing or attached. |
| `texts/titles.json` | Menu name to display title. |
| `texts/b/<slug>.json` | One book (Tanach, Mishnah, Midrash and so on). Large books are split into `<slug>.pN.json` parts and the main file keeps the index. |
| `texts/daf/<slug>.json` | One Bavli tractate, as `dapim`. |
| `texts/calendar.json` | `{ start, end, daf: [...], parasha: { "<date>": {...} } }`, the Daf Yomi and weekly portion calendar. |
| `texts/packs.json` | Offline pack sizes per tractate, used by the "Save for offline" button. |
| `texts/search/` | Search index shards (hashed directory plus `manifest.json`). |
| `texts/search-books/` | The same for Tanach and Mishnah, one place per verse or mishnah. |
| `texts/lexicon/<hex>.json` | Dictionary shards, only when a dictionary was built from a supplied dump (see `docs/DICTIONARY.md`). |
| `annotations/<tractate>.json` | Argument-structure markup drafts for the Bavli: `{ schema, tractate, dapim }`. Every entry carries a `status` (`draft`, or `reviewed` once a named person signs it off) and a `source` line. **Drafts are machine-assisted and not reviewed**; treat `status` as part of the data. |

## A book: `texts/b/<slug>.json`

Keys: `title`, `heTitle`, `categories`, `he`, `en`, `heV`, `enV`, `addr`, `outline`.

- `he` and `en` hold the text as nested arrays following the book's own numbering (chapter, then verse or mishnah; for books with several sections the top level is an object keyed by section name).
- `heV` and `enV` name the Hebrew and English versions used, with their licenses.
- `addr` and `outline` describe the numbering so a reader can build a chapter list. The citation search (`book-cite.js`) links to `book.html?name=<menu name>&category=<category>&group=<group>&ref=<chapter>&seg=<verse>` and that page owns the numbering, so Mishnah and Yerushalmi chapters are never converted to dapim.

## A tractate: `texts/daf/<slug>.json`

Keys: `tractate`, `menuName`, `heName`, `sources`, `dapim`.

Each entry in `dapim` is one amud:

| Field | Meaning |
| --- | --- |
| `id` | `<slug>:<daf>`, for example `arakhin-61cf2f:2a` |
| `masechet`, `masechetEn` | Hebrew and English tractate name |
| `daf`, `amud`, `dafEn` | Hebrew numeral, Hebrew amud letter, and `46a`-style address |
| `perekFirstWord`, `runningHead` | Set when the amud opens a chapter, and the running head text. **Not complete for every tractate** (Berakhot's source has no chapter markup, so only its first chapter start is filled in) |
| `mishnah`, `gemara` | Hebrew text, with the Mishnah at the top of the amud kept apart |
| `rashi`, `tosafot` | Lists of `{ dh, text }`, with `en` and `enCredit` added where an open English translation exists |
| `translations` | Lists of `{ label, en, he, credit }`, the phrase-level English the translation strip shows |

`sources` records the edition and license of each layer. Counts of what a daf actually has (for example, Tosafot with no English) are computed from these fields at read time and shown in the markup dialog.

## Addresses the site understands

- `gemara.html?tractate=<name>&daf=46a` opens an amud. Any common spelling of the tractate works (`Berachos`, `Brachot`, `ברכות`).
- Add `&phrase=N` to land on the Nth phrase of that amud (the number in the translation strip's counter).
- `book.html?name=<menu name>&category=<category>&group=<group>&ref=<section>` opens a section; add `&seg=<verse>` for one verse or line.

## Reading it from another program

Everything above is fetched with ordinary `GET` requests, so a script can mirror it (be gentle with request rates). Respect each text's license, keep the credit lines with any text you show, and keep the draft / reviewed status with any markup you republish.
