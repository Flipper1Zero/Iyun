# Following a recorded shiur (Audio sync)

A learner adds a recording. Iyun works out which words of the daf are being read at each moment, lights them up while it plays, turns the daf, and skips the empty parts.

## Parts

| File | What it does |
|---|---|
| `src/js/shiur-match.js` | Matches heard words to the text by sound. Also the timeline, pauses, corrections and transcript reading. No page access: it runs in a worker and in Node. |
| `src/js/shiur-sync.js` | The panel, the player bar, cutting the sound into pieces, and storage. |
| `worker/listen.js` | `POST /api/listen`: one short WAV piece in, words with times out. Off by default. |

It works in the daf reader and in the book reader. `dafReader` and `bookReader` in `shiur-sync.js` tell the player where the words are. In a book, sections normally open as new pages, which would end the player, so while a shiur is open `book.js` changes the section in place.

## How the match works

A recogniser writes a Hebrew quotation in rough English letters ("kol kshireem l'krot") or in Hebrew letters. Both are turned into consonant sounds. Everyday English words are dropped, and abbreviations are read out in full. A first pass finds strong matches anywhere in the chosen dapim. The heaviest chain of matches that moves forward gives the expected place. A second pass accepts shorter quotations near that place and asks for much more evidence far from it.

A recording that does not belong to the chosen dapim should match nothing. The thresholds were set on that: on 20 minutes of a real English shiur, two unrelated sets of dapim gave no matched words, and 11 amudim gave only the two that were taught. This is one teacher and one recording. Other accents, Yiddish and Hebrew shiurim still need trying.

## What is stored where

The recording, the match and the corrections are in IndexedDB (`iyun-shiurim`) on the device, under the account that added them. They do not sync. If automatic listening is on and the learner presses "Listen and match", the sound is sent in pieces to the speech service. `worker/listen.js` stores nothing.

## Turning on automatic listening (owner decision)

It needs a Workers AI binding named `AI` in `wrangler.jsonc` and `LISTEN_ENABLED=1`. Listed price: $0.000513 a minute of sound, about 3 cents an hour. Limits per day: `LISTEN_PER_USER_DAY` (240 pieces, about 3½ hours) and `LISTEN_PER_DAY` (2000 pieces, at most about $0.95). One 55-second English test on 2026-12-22 gave a time for every word and cost 42.7 neurons, under a twentieth of a cent. Hebrew and Yiddish have not been tried on the service. If a reply has only sentence times, words share the sentence evenly and the light is less exact.

Without it, a transcript with times (SRT, VTT or Whisper JSON) from any other program works.
