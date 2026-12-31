# Iyun shiur file, version 1

The maker turns a recording into a folder. The website shows that folder. This says what is in it, so the two can be built apart.

**Status: ready to freeze.** There is no draft number any more, so files made now do not change when it is frozen. Nobody integrates until the owner approves the shiur sync. PR 325 stays unmerged until then.

## What changed since draft 2

| Your point | What was done |
|---|---|
| Rights | New uses: `explain`, `process_external`, `stream_original`. Training is its own yes or no, off unless someone gave it, and is not one of the uses |
| Fingerprints | Only the pages and library segments a shiur uses can refuse it. Every cited segment has its own SHA-256, Hebrew and translation, and the edition names must match. Whole-file hashes are kept as a record only |
| Swapped sound | The sound in the manifest must be the one named in `shiur.json`, exactly once. So an approval of `shiur.json` covers the sound |
| Lines too early | `last` and `lastClean` leave out a line until the words it is based on are finished. `pending: true` says he is in the middle of one |
| Every request | `access.js` is the rule for the server, with tests for expiry, taking back, each use, and each kind of person |
| Torah approval | A person must approve the Torah in the exact version before anyone but the owner and testers gets it |

## Who does what

| The maker | The website |
|---|---|
| Sound, matching, explanations, help cards, sources | Uploads, queue, accounts, storage, permissions, offline, showing it |
| Writes `shiur.json`, the clean sound, the first `manifest.json` (all closed), and `job.json` from `cleaning` to `ready_for_review` | Writes `uploaded`, `queued` and `ready`, and everything people decide in `manifest.json` |
| Never sees accounts | Never edits or makes explanations |

## The folder

| File | What it is |
|---|---|
| `shiur.json` | Everything but the sound (`schema.json`) |
| `clean.mp3` | The sound with the cuts made, about 0.7 MB a minute |
| `manifest.json` | Files with size and SHA-256, permission, reviews, approval (`manifest.schema.json`) |
| `job.json` | How far the work is (`job.schema.json`). It may also be sent on its own |

## Rules

**1. Every time is a second in the original recording.** The only exception is `clean[].at`.

**2. Parts, cuts and joins.**
- `clean` is a list of parts, in order, that do not overlap. A part is original time `[from, to)`, and it plays at clean time `[at, at + to - from)`. The first `at` is 0.
- A cut is the original time between two parts. It is in `removed`.
- A join is the clean time between two parts: from the end of one part to the `at` of the next. It is 0 to 1.5 seconds of soft quiet. It has **no** original time.
- Clean to original: inside a part, `from + t - at`. Inside a join, the `to` of the part before it.
- Original to clean: inside a part, `at + o - from`. Inside a cut, the `at` of the next part, marked `cut: true`. After the last part, the end.
- Times are rounded to 0.001. Do not write these rules again: `iyun-shiur.js` has them, for the browser and for Node.

**3. Everything is accounted for.** Every second is in `clean` or `removed`. Every word that was heard is in `words`, in `others` (still in the sound, but maybe a student, so not written out), or in `cutWords` (times only). `heard` is the total. A `finished` shiur may only have `kind: "quiet"` removed, with no cut words and no cut inside a word. This proves it for words the computer heard. It cannot prove it for a word the computer missed, so the maker also refuses to cut anything that sounds like a voice.

**4. Words on the page.** The reader and the library do not have the same word numbers. The reader prints `א"ר`; the library spells out `אמר רבי`.
- `pieces[].words` is the list to use for highlighting: `w` as the reader prints it, `page`, and `key`. `reading[].word` is a place in this list, from 0.
- The keys are not worked out by us. They come from the page the reader drew, and are checked against Iyun's own `IYUN_ANNOTATION.tokenKeys`.
- `key: null` has a reason in `why`. Now there is one: the big opening word of a chapter, which has no key. Do not highlight it by guessing.
- `pieces[].at` is the place in the library file: `seg` from 0, then word numbers after taking out HTML tags and splitting on spaces and maqaf. Use it for sources, never for highlighting. `sha256` and `enSha256` are the hashes of that exact segment.

**5. The exact text.** Before lighting any word, call `IYUN_SHIUR.pageOk(shiur, page, daf, IYUN_ANNOTATION)`. If it says no, play the sound and show the lines, but light nothing, and ask for the shiur to be matched again. `textHash` is Iyun's own short hash, quick enough for the browser. `textSha256` and the segment hashes are for the check when uploading, and again when the library is updated: `node check.cjs <folder> --iyun <built copy of Iyun>`. `library.sha256` and `pages[].sha256` are hashes of whole files. They are a record of what was used and never refuse a shiur.

**6. His words and the computer's words are never mixed.** `words` is what he said, as heard. `lines`, `steps` and `lost` are written by the computer. Show the label from `checked`.

**7. Every line says where it came from.** `from.said` is when he said it, `from.text` the words on the page. `direct: false` means the match is the computer's guess. An empty `from.text` means "not sure"; say so. A `reading` line with an empty `line` has no translation yet.

**8. Nothing from later.** A help card uses only what was finished by its start. `hear` is where he began it (for the "Hear it" button), and `done` is when he finished. A question becomes `answered` only when `done` has passed. `now` may show the words he is just beginning to read. The same goes for lines in `last` and `lastClean`: only when `from.said[1]` has passed. Two things are not held back: the text of the Gemara itself, and the live line under the player, which explains while he is still speaking.

**9. Nothing here needs an AI to be running.**

## The buttons

- **I'm lost:** `lostAt`. `now: null` means he has not begun the text.
- **What did he just say?** `last(shiur, now, 20)`: the last 20 seconds of the **original**. Show those words, and play the parts of them that are in the clean sound. If `pending`, say the explanation comes when he finishes. If some was cut, say how much and offer "Hear a full 20 seconds", which is `lastClean(shiur, now, 20)`: 20 seconds of clean sound, reaching further back.
- **Where is this from?** The current line's `from`.

## Notes

`noteAt` gives `{recordingSha256, at}`. Keep both with the note, and never the clean time. `placeNote` gives the place in any later version made from the same recording. For another recording it gives nothing. If that moment was cut it says `cut: true`: keep the note and show it at the next part.

## Progress

`uploaded → queued → cleaning → transcribing → matching → explaining → validating → ready_for_review → ready`

`stage` is steps done and steps in this stage, not a promise of time. An error keeps the state where it happened. `retryable: true` means the same thing may work next time, and finished steps are kept. `retryable: false` always says what it `needs`, for example the right daf from a person. A new try raises `attempt`. Only the website sets `ready`, after the reviews and the approval.

## Permission, reviews and approval

These are different things, and one never stands in for another.

| Field | Who decides |
|---|---|
| `rights` | Whoever owns the recording: from whom, which uses, `until` when, `revoked` when |
| `rights.training` | The same person, asked separately. Off by default |
| `reviews.names` | A person who read the text **and** listened to the sound for names. `original` is for the whole original |
| `reviews.torah` | A person who knows the material and approved it |
| `approval` | The owner of the site |

| Use | What it allows |
|---|---|
| `process`, `store`, `transcribe` | Making the clean sound, keeping it, writing down the words |
| `process_external` | Sending anything from the recording to an outside provider. `made.external` lists who got something. This maker sends nothing |
| `explain` | Explanations and maps written by a computer from the shiur |
| `show_text`, `stream`, `offline`, `download`, `clip`, `search` | What learners get of the clean sound and the words |
| `stream_original` | The uncut original, only to learners who were let in |

- Reviews and approval name the SHA-256 of the exact `shiur.json` (`of`). A new version starts with none of them.
- **Without a Torah approval by a person, only the owner and testers can open it.** This holds for `people` and for `public`. The "made by a computer" label stays after approval.
- Dates in `rights` are full UTC times, like `2027-01-01T00:00:00Z`. One that cannot be read means no.

## The server

**The website enforces all this itself, on every request:** every file, every byte range, the original, and every time an offline copy is opened online. `access.js` is the rule:

`mayServe(manifest, {file, use, who, now})` gives `{ok, why}`.

- Read the manifest from the server's own storage and work out `who` from the session. Never take either from the browser. Use the server's clock.
- Do not keep the answer. No public caching, and no links that keep working after the permission ends.
- `mayServe` does not know who may learn what. The accounts decide who is a `learner` or a `tester`.
- `revoked` stops everybody, the owner too. Then the files are removed, and offline copies too the next time a device connects. A device that stays offline cannot be reached, so give offline copies an end time.
- Hiding `[name]` in the text does nothing for the sound.

## Try it

| Run | What it does |
|---|---|
| `node check.cjs sample` | Checks the made-up sample |
| `node check.cjs sample --iyun <built copy of Iyun>` | Also proves every key against Iyun |
| `node test.cjs [built copy of Iyun]` | Breaks the sample in many ways and makes sure each is caught |

The sample is made up. It has nobody's voice and no real class.

## After the freeze

Nothing is open on the maker's side. A new field may be added in version 1, and readers skip what they do not know. A field that changes meaning makes version 2.
