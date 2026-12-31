# Notes sync

Notes sync one note at a time. Two devices that change different notes never touch each other's. Two devices that change the same note keep **both** versions until the reader chooses. There is no silent last-write-wins for notes.

## What a note is

| Kind | Stored in the browser | Note id |
| --- | --- | --- |
| Daf note (one per daf) | `iyun.daf.notes` = `{ dafId: text }` | `daf:<dafId>` |
| Phrase note | `iyun.daf.pnotes.v1` = `{ dafId: [note] }` | `pn:<note.id>` (uuid made by the editor) |
| Book note or draft (one per book section) | `iyun.book.<book>.<section>.notes` / `.writer` | `bk:<storage key>` |

The editors still read and write `localStorage` exactly as before. `src/js/notes-items.js` splits those values into items and back, and holds the single rule for what a write does (`decide`). `src/js/notes-sync.js` is the browser engine. `worker/notes-store.js` is the server half, shared by `server.js` (SQLite) and `worker/index.js` (D1), each supplying a small database adapter.

## Server storage

Migration `0013_user_notes.sql` (and the same `CREATE TABLE IF NOT EXISTS` in `server.js`):

`user_notes(user_id, id, rev, value, deleted, alts, writer, wbase, updated_at)`, primary key `(user_id, id)`, rows removed with the account.

* `rev` is counted by the server, never by a client. Every accepted change adds one.
* `deleted = 1` is a tombstone. The row stays, so a device that was offline cannot bring a deleted note back by uploading it again.
* `alts` holds versions that clashed with the saved one, until the reader resolves them.
* `writer`/`wbase` let the server tell a device's lost-answer retry from a second device.
* Rows whose id starts with `~` are bookkeeping for the old routes (below) and are never sent to a reader.

## API

`GET /api/notes` returns `{ items: [{ id, rev, value, deleted, alts, updatedAt }] }`.

`POST /api/notes` takes `{ ops: [{ id, base, value | deleted: true, resolve?, writer }] }` (1 to 50) and answers `{ results: [{ status, item }] }` in the same order. `base` is the revision the writer last saw (0 for a note it has never seen). Statuses:

* `ok`: applied (the item is the new saved copy).
* `noop`: the saved copy already says this (a retry, or two devices that typed the same text).
* `conflict`: the writer was behind and the text differs. The saved copy is **kept**, the write is stored next to it in `alts`, `rev` goes up so other devices notice.
* `stale`: a resolution made against an older revision. Nothing changes and the reply carries the current item, so the reader decides again with the newer versions in view.
* `full`: eight open versions already. Nothing is dropped; the writer keeps its copy.
* `invalid` / `limit` / `busy`: that note was refused (bad id, too long, 6000 notes) or the retry loop ran out. The rest of the batch is unaffected.

The request must carry the same `x-iyun-owner` header `/api/state` uses; a tab that is no longer the signed-in account gets 409.

Concurrency: each write reads the row, decides, and updates `WHERE rev = <revision it read>`. If another request got in first the update changes nothing and the write is decided again against the new row. So simultaneous saves and retries can neither duplicate a note (the id is the key) nor overwrite a newer revision.

## What the browser does each sync

For every note id (local, on the server, or remembered): a note unchanged here and newer on the server is taken; a note changed here and unchanged on the server is sent with the revision this device last saw; a note changed on both is sent with that old revision, so the server answers `conflict` and keeps both. While a note has open versions nothing on this device is replaced, and a version that exists only here is still sent so it is kept with the others. Nothing is replaced while the reader is typing in a field. A note deleted here is sent as a deletion; a note deleted elsewhere is removed here only if it did not change here; if it did, that is a conflict between the edit and the deletion.

The device keeps `iyun.notesync.v1` (what revision it last saw per note, which notes wait for a decision, which were refused). It is in `LOCAL_PRIVATE` and the server's `LOCAL_ONLY`, so it is set aside per account on sign-out or account change and never uploaded. A tab that does not hold the Web Lock skips its round. A refused note (too long) stays on the device, is not sent again until it changes and does not stop the others.

The conflict screen is on the notes page (`#noteConflicts`, `src/js/notes-conflicts.js`), with a count on the account page. It shows every version side by side (this device, the saved one, other devices). The reader keeps one, writes a combined note, or (against a deletion) deletes or keeps the note. The choice is sent as a resolution against the revision they were looking at. Only after the server has saved it is the device's copy replaced and the others released.

## Old pages and rollback

Nothing about the old `/api/state` routes changed for these keys. After every accepted note change the server rewrites the old `user_state` row for that key (`mirror`), so an older page, or a rolled back server, still reads every current note in the shape it expects.

When an older page writes a note key through `PUT /api/state`, the next notes request folds it in (`importLegacy`). An item it did not change is skipped. An item it changed is applied cleanly only when the older page also wrote that note last; otherwise it is stored as a second version, so a newer page's edit is never silently replaced. A note missing from what the older page sent is a deletion under the same rule. Deletions made by an older page need the older page to have loaded the note first.

Existing notes need no migration step: the first notes request for an account imports its old rows (base 0, nothing to clash with) and the browser copy stays as it was until the next change.

Rollback: the new table is additive and old code ignores it. Roll back and old pages keep working on the mirrored rows. After rolling forward again the next notes request imports whatever old pages wrote in the meantime, keeping both versions where they clash.

## Marks, highlights, collections and the sheet draft

These are still saved as one value per key through `/api/state`, but they are joined item by item. There is no new table and no migration. `src/js/item-merge.js` holds the rules and is used by the pages, `server.js` and the Worker.

| Key | One item is |
| --- | --- |
| `iyun.daf.highlights.v1`, `iyun.daf.marks.v4`, `iyun.daf.punctuation.v1`, `iyun.marks.v1` | one word |
| `iyun.book.*.marks`, `iyun.book.*.punctuation` | one word |
| `iyun.daf.collections.v1`, `iyun.daf.media.v1`, `iyun.book.*.collections`, `.media`, `.networks` | one entry, known by its content |
| `iyun.daf.threads.v1`, `iyun.daf.networks.v1` | one entry in one group |
| `iyun.sheet.draft` | one block, known by its content |
| `iyun.notes.organize.v1` | the folder and tags of one note |
| `iyun.sheet.title`, `iyun.book.*.chavruta`, `iyun.write.doc` | the whole value |

* The device keeps `iyun.cloud.base`: a short print of every item it last saw on the server. That tells a removal from an item it has never seen, so no tombstones are needed.
* `PUT /api/state` takes an extra `delta`: what this device changed since then. The server joins the change with the saved copy and answers `{ merged: true, value, clashes }`. A save without `delta` (an older page) replaces the value, as before. An older server ignores `delta`, and the page then treats the save as a plain one.
* An item only one side touched takes that side. When both changed it differently, the saved one stays in use and the other goes to `iyun.clashes.v1` on the device that sent it. The notes page shows both and the reader picks. An edit beats a removal, and the removal is listed the same way.
* Lists have no clashes: a sheet block edited on two devices leaves both texts in the draft. If both devices changed the order, the saved order stays.
* If the answer to a save is lost, the device looks at what the server holds before it sends more.
* A draft that two devices filled past 60 blocks keeps all of them. It cannot grow until it is under the limit.

## Two tabs

Every write reads what is stored first, and open tabs follow the `storage` event.

* A note box shows what another tab typed and keeps the cursor. If both tabs change the same words in the same moment, both texts stay in the note, one under the other.
* A phrase note edited in two tabs becomes two notes on the same words. One deleted in another tab stays deleted.
* Bookmarks, highlights, marks and punctuation show in the other tab without a reload.
* On the notes page the sheet draft is redrawn when the reader leaves the box they are typing in.
* A sync that brings something in does not reload the page while a field has the focus or a phrase note is open.

### Two saves in the same instant

A browser can show one tab's write to another a moment late. The second tab then stores the whole value without the first one's change. `save` in `src/js/item-merge.js` covers this for highlights, marks, punctuation, collections, media, groups, private discussion drafts, the sheet draft, the folders and tags of notes, and bookmarks:

* Each save tells the other tabs what it started from and what it wrote, over the `iyun.saves` channel. Nothing leaves the browser.
* When no tab has saved for 80 ms and two tabs saved within the last 10 seconds, each tab joins those saves again in the order they were made. It writes only if something is missing or a removed item is back.
* The same item changed in both tabs keeps the later save. Two wordings of one sheet block both stay.
* A value that was taken away, or that belongs to another account, is never brought back.
* The order of a list is not repaired, only what is in it.

## Known limits

* The writing page keeps one document, so two tabs that write in it in the same instant keep the later save.
* In a browser without `BroadcastChannel` two saves in the same instant can still keep only one.

* An older page still replaces a whole key of marks or collections when it saves.
* Clashes in marks are listed only on the device that found them.
* Recording times (`iyun.daf.audio-cues.v1`, `iyun.book.*.sync`) still sync as whole values.
* Data that never leaves the device (word lists, plans, journal, boards and the like) is read again before each write, but the same item edited in two tabs keeps the later save.

* Every sync downloads all of an account's notes (like `/api/state` does).
* A deleted note's tombstone is kept for good (it is a few bytes).
* The combined-note box for phrase notes keeps the first version's quote and word range.
* Older pages cannot see conflicts; they see the saved version.
