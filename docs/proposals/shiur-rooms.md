# Proposal: classroom / shiur rooms

Status: **proposal only, nothing implemented.**

## What already works

Private groups with a join code, members, owner controls (rename, remove, delete), per-passage messages, and "share live", which pushes a passage to everyone in the group over server-sent events (`/api/rooms/:id/live`, `/api/events`). So a basic shiur already works: the teacher opens a daf, presses share, students are taken there.

## Gaps for a real shiur

1. **Follow mode:** students can tick "follow the teacher" so the page moves as the teacher moves, and untick it to read ahead without losing their place.
2. **Presence:** who is in the room now (names only), with the teacher marked.
3. **Pointer:** the teacher highlights a phrase that students see live (a transient highlight, not saved).
4. **Questions queue:** students post a question tied to a passage; the teacher marks it answered.
5. **Reconnect:** a student who joins late lands on the teacher's current passage.
6. **Session recap:** after the shiur, the list of passages covered and questions asked, for the teacher.

## Technical notes (additive)

- Reuse the existing event stream; add event types `presence`, `pointer`. No new transport.
- State (current passage, pointer) is kept in memory per room and is not persisted. A `room_sessions` table is only needed for the recap, and it would be new tables only.
- Limits and abuse: rate-limit pointer events; cap members per room; owner can remove members (already built).
- Moderation: messages already exist; add report-to-owner before opening rooms beyond invite-only.

## Not recommended in v1

Audio or video (use an existing call tool alongside), recording, public rooms.

## Questions for you

1. How many people in one shiur (10, 50, 500)? This decides whether in-memory single-server state is enough.
2. Should the teacher be able to lock students to follow mode, or is it always optional?
3. Are recaps wanted, and who may see them?
4. Public or invite-only rooms?
