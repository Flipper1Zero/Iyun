# Browser state inventory (FND-01)

Every `iyun.*` key found in `*.js` on 2026-12-13, who owns it, and what sign-out, account change and account deletion do. Source of truth for behavior: `cloud.js` (`keys()`, `LOCAL_PRIVATE`, `prepareOwner`, `signOut`, `forgetAccount`). Test: `tests/unit/account-isolation-test.mjs`. Only `localStorage` holds personal data; the Cache Storage used by `sw.js`/`offline-packs.js` holds public texts only, and there is no IndexedDB.

| Class | Keys | Synced | Sign-out | Other account signs in | Account deletion |
|---|---|---|---|---|---|
| Account content (synced) | `daf.notes`, `daf.pnotes.v1`, `daf.marks.v4`, `daf.highlights.v1`, `daf.collections.v1`, `daf.quiz.v1`, `daf.threads.v1`, `daf.networks.v1`, `daf.media.v1` (cue data only, no audio), `daf.bm`, `book.bookmarks`, `bm.state.v1`, `marks.v1`, `notes.organize.v1`, `write.doc`, `write.backup`, `sheet.draft`, `sheet.title`, `progress.*`, `reading*`, `recent.v1`, `seenReplies`, `profile.role` | yes | removed after a successful push and server sign-out | removed before pulling | removed |
| Preferences (synced today) | `prefs.v1`, `daf.prefs.v4`, `book.size`, `book.theme`, `book.commentator`, `workspace.*`, `ui.lang`, `compare.stacked`, `reader.pane`, `reader.pos.v1`, `daf.punctuation.v1`, `daf.autoLearn`, `review.suggest` | yes | removed (so the next person gets defaults) | removed | removed |
| Local private content (never synced) | `golem.v1` (AI conversations), `recent.clearedAt`, `words.v1` (My Words), `verbs.score.v1` | no | **set aside** under `iyun.stash.<userId>.<key>`, live copy removed | set aside for the previous account; this account's own set-aside copy is merged back (lists united, objects merged with the account's values winning, numbers max, anything else kept and the guest value saved as `<key>.guest`) | the account's set-aside copies (including `.guest`) are removed; other accounts' are not touched |
| Device | `localProfile`, `zmanim.place`, `cloud.owner`, `cloud.probe` (session), `stash.*`, `liveRoom`/`liveMode` (session), `chav.room`, `live`, `book.live` | no | owner marker removed, rest stays | `cloud.owner` replaced | removed except other accounts' `stash.*` |

## Guards
- A tab whose owner marker no longer matches its signed-in user refuses to upload (`putState` throws) and reloads on the `storage` event, so a stale tab cannot push one account's data into another.
- Sign-out cannot succeed while the final push or the server sign-out fails: nothing is cleared and the error is shown.
- Guest data present when an account first signs in is adopted by that account (unchanged policy); guest words are never discarded when the account already has its own.

## Not yet covered
- Preferences are still synced and cleared with account content; splitting true device preferences (font size, theme, language) from account data is a product call, tracked in MASTER-TRACKER FND-01.
- `zmanim.place` and `localProfile` are removed only on account deletion, not on sign-out (they are device settings; confirm that is wanted).
- Real two-browser-tab behaviour is tested with simulated `storage` events, not two real tabs.


## Server-side sync boundary (2026-12-14)

Draft FND-01 change: Node and the Worker use the same state key validator. All 13 device-private keys in the current browser list, the local profile, zmanim place and reserved cloud/stash namespaces are refused on sync writes. Existing rows with those keys are excluded from ordinary sync reads, but remain in the account's own export until the owner chooses deletion. The browser quota transition bug is separate and still open. No production data changed.
