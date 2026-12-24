# Following a recorded shiur (Audio sync)

A learner adds a recording. Iyun works out which words of the daf are being read at each moment, lights them up while it plays, turns the daf, and skips the empty parts.

## Parts

| File | What it does |
|---|---|
| `src/js/shiur-match.js` | Matches heard words to the text by sound. Also the timeline, pauses, corrections and transcript reading. No page access: it runs in a worker and in Node. |
| `src/js/shiur-sync.js` | The panel, the player bar, cutting the sound into pieces, and storage. |
| `src/js/shiur-voices.js` | A worker that tells the voices in a recording apart, on the device. Uses the model in `vendor/voice/`. |
| `worker/listen.js` | `POST /api/listen`: one short WAV piece in, words with times out. Off by default. |

It works in the daf reader and in the book reader. `dafReader` and `bookReader` in `shiur-sync.js` tell the player where the words are. In a book, sections normally open as new pages, which would end the player, so while a shiur is open `book.js` changes the section in place.

## How the match works

A recogniser writes a Hebrew quotation in rough English letters ("kol kshireem l'krot") or in Hebrew letters. Both are turned into consonant sounds. Everyday English words are dropped, and abbreviations are read out in full. A first pass finds strong matches anywhere in the chosen dapim. The heaviest chain of matches that moves forward gives the expected place. A second pass accepts shorter quotations near that place and asks for much more evidence far from it.

A recording that does not belong to the chosen dapim should match nothing. The thresholds were set on that: on 20 minutes of a real English shiur, two unrelated sets of dapim gave no matched words, and 11 amudim gave only the two that were taught. This is one teacher and one recording. Other accents, Yiddish and Hebrew shiurim still need trying.

## A recorded class: other voices, tangents, noise

Nothing is ever cut out of the recording. Every part below is passed over in playback only, and the learner can bring any one of them back.

**Other voices.** "Find the voices" gives each two seconds of speech a voice print and groups the prints that are alike. The voice heard most is taken to be the teacher; the learner can tick another, or more than one. The rest is skipped, except where the text itself is being read. All of it runs on the device; about 11 MB is downloaded the first time (the page's own server, no third party). A transcript that names its speakers (WebVTT `<v Name>`, or a `speaker` field in JSON, Deepgram's included) is used instead when there is one.

Measured on 2026-12-24 with one real English shiur of 43 minutes and voices from other recordings mixed in at known seconds. At 0.4 of the teacher's loudness, and at half with hiss, every second of the other voices that was loud enough to judge was caught; at a quarter of the loudness with hiss, 9 of 10. Of the teacher's seconds, 0 to 6 of about 145 were wrongly marked. In the shiur alone about 3 of 43 minutes were given to other voices. Nobody has listened through to confirm those 3 minutes. It takes about a tenth of the length of the recording on a desktop; phones will be slower and have not been tried. Two people talking at once cannot be pulled apart.

**Tangents.** `asides()` weighs each word: matched text, words of the translation and words of learning count for the text, words of everyday life (a list written for this) count against it, and anything else, mostly Hebrew the recogniser spelled badly, counts for nothing. The best division into on and off the text becomes the tangents. They are marked on the track and labelled "may be a tangent". They play unless the learner turns on "Skip tangents" or skips that one.

Measured with 25-second talks written for the test and planted in 20 minutes of the real transcript: on nine everyday subjects not used in writing the list's first version, 8 were noticed. The list was widened after the first five, and the shortest length was set after seeing the other four, of which 3 were noticed, so expect less on a real class. None of three plain-English explanations was marked, and nothing in the 20 minutes alone. A story about a rosh yeshiva and a dvar Torah on the parsha were **not** noticed. Only English is looked at. The aim is to miss some rather than to skip Torah.

A real class was tried on 2026-12-24: 38 minutes, one microphone, students talking over the teacher, English transcript made on the test machine. The recording is private and is not in the repository. The right amud was found out of 18, with 26 readings. About 25 of the 38 minutes were given to the teacher, and wherever the words showed plainly who was speaking the voice nearly always agreed; this was read, not listened to. Of about 14 minutes that a reader of the transcript called off the subject, about two thirds was marked as a tangent, and 2½ to 3½ of the other 24 minutes were marked too, depending on the amudim chosen, some of it debatable. The words of learning and of the classroom in the lists were widened after a first try on this class (61%, and 4 minutes), so another class may do less well. That try also showed that choosing 18 amudim hid four tangents, because their English was all counted as belonging to the text; now only the amudim that were learned and their neighbours are looked at. Questions the students ask about the text are skipped with the other voices.

**Other works named.** When the teacher names the Rambam, the Shulchan Aruch and so on, the moment is listed, so outside sources can be found.

**Reduce background noise** takes away rumble and hiss, evens loud and soft, and turns the sound down between the teacher's words. It does not remove a voice on top of the teacher's.

WebAssembly is allowed only for `shiur-voices.js`, by the policy sent with that one file (`server.js`, `worker/index.js`). The pages' own policy is unchanged.

### Remaking the voice model

Take `3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx` (sha256 `98daf9bc…a88bb5`) from sherpa-onnx's speaker model release and run `python3 scripts/maintenance/shrink-voice-model.py <in> <out>` (needs `onnx` and `numpy`).

## What is stored where

The recording, the match and the corrections are in IndexedDB (`iyun-shiurim`) on the device, under the account that added them. They do not sync. If automatic listening is on and the learner presses "Listen and match", the sound is sent in pieces to the speech service. `worker/listen.js` stores nothing.

## Turning on automatic listening (owner decision)

It needs a Workers AI binding named `AI` in `wrangler.jsonc` and `LISTEN_ENABLED=1`. Listed price: $0.000513 a minute of sound, about 3 cents an hour. Limits per day: `LISTEN_PER_USER_DAY` (240 pieces, about 3½ hours) and `LISTEN_PER_DAY` (2000 pieces, at most about $0.95). One 55-second English test on 2026-12-22 gave a time for every word and cost 42.7 neurons, under a twentieth of a cent. Hebrew and Yiddish have not been tried on the service. If a reply has only sentence times, words share the sentence evenly and the light is less exact.

Without it, a transcript with times (SRT, VTT or Whisper JSON) from any other program works.
