# Proposal: phrase-based notes (data design)

Status: **implemented (client side only, no server or database change).** `phrase-notes.js`, tested by `npm run test:pnotes`. Defaults chosen for the open questions are listed under "Decisions taken".

## Today

- Notes are one free-text box per daf: `localStorage['iyun.daf.notes'][dafId] = "text"` (`gemara.js`), synced as a whole through `/api/state` (`user_state(user_id,key,value)`).
- Words in the daf already have stable keys (`g0…`, from `tokens[].key`), and the reader already works with ranges of words (translation ranges, highlighter in PR #7).
- Highlights (PR #7, not merged) are stored per word key: `iyun.daf.highlights.v1`.

## Goal

Attach a note to a **phrase** (a range of words), not just a daf, so it can be shown inline, listed per daf, found again after the text is reflowed, and (later) shared.

## Proposed shape (client first, same sync path, versioned)

```json
{
  "id": "uuid",
  "dafId": "Berakhot.2a",
  "start": "g12",
  "end": "g19",
  "quote": "מאימתי קורין את שמע בערבין",
  "text": "my note",
  "created": 1700000000000,
  "updated": 1700000000000
}
```

- Stored under a new key `iyun.daf.pnotes.v1` as `{ [dafId]: Note[] }`. The old per-daf box (`iyun.daf.notes`) is **kept as is** and keeps working.
- `quote` keeps the source text next to the note so a note can be re-anchored if word keys ever change, and so it still reads correctly in an export.
- Re-anchoring rule: if `start`/`end` no longer exist, search the daf for `quote`; if not found exactly once, mark the note **detached** and show it in a list instead of dropping it. Never silently delete.

## Why not touch the database now

`user_state` already stores any `iyun.*` key as an opaque JSON value, so a client-side versioned key needs **no server or schema change** and syncs automatically. A dedicated `phrase_notes` table is only needed if notes become shareable or searchable on the server; that is a later, separate migration with its own plan.

## Open design questions

1. Selection gesture on phones: long-press then drag handles is the natural one but is the part that most needs real-device testing (see the Phase 4 checklist).
2. Overlap: allow notes to overlap, or one note per word? (Recommended: allow overlap, show the shortest on top.)
3. Sharing: private only at first? Sharing with a group would reuse the rooms system.
4. Limits: max note length and notes per daf (suggest 2,000 characters, 200 notes).
5. Export: include in the existing notes export (`notes.js`)?

## Risks

Reflow or text-correction changes could move word keys; the `quote` fallback and the detached list cover that. Merging two devices' edits needs a rule (suggest last-write-wins per note id, since each note is its own object).

## Decisions taken (you said "do all", these are the defaults, easy to change)

1. Gesture: two taps (first word, then last word) instead of long-press + drag, so it works the same with a mouse, keyboard-less touch and assistive tech.
2. Overlap: allowed, the shortest note shows on a word (`data-pn-note`).
3. Sharing: private only for now.
4. Limits: 2,000 characters, 200 notes per daf.
5. Export: included in the JSON export (`phraseNotes`), import merges by note id and never overwrites.
Merging devices is last-write-wins per key through the existing sync (the whole `iyun.daf.pnotes.v1` value), so two devices editing offline at once can lose one side's edits; a per-note merge would need a server change.
