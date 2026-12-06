# Proposal: teacher tools

Status: **proposal only, nothing implemented.** Needs your decision on scope (questions at the end).

## What exists today (so this builds on it)

- Accounts, sessions, private groups ("rooms") with a join code, an owner, members, per-passage messages, and a "share live" push that moves members to a passage (`server.js`: `rooms`, `room_members`, `messages`, `/api/rooms/*`, `/api/events`).
- A teacher is currently just a room owner. There is no assignment, roster view or progress sharing.
- Personal reading progress lives per user (`iyun.progress.*`, synced through `/api/state`).

## What a teacher would want (smallest useful set)

1. **Assign a passage or range** to a group, with an optional due date and a note ("read Berakhot 2a–3b, bring one question").
2. **See who opened it**, never what they wrote: a simple done/not-done per member, shared only if the student agrees.
3. **Share a prepared sheet or a set of highlights** with the group, read-only for students.
4. **A prompt per passage** that students answer in the existing per-passage messages.

## Data sketch (additive, no change to existing tables)

- `assignments(id, room_id, owner_id, ref, ref_end, note, due_at, created_at)`
- `assignment_status(assignment_id, user_id, opened_at, done_at)` rows only for members who opted in to sharing progress.
- A `role` column is **not** needed at first: owner = teacher.
- Migration plan: new tables only (`CREATE TABLE IF NOT EXISTS`), so rollout and rollback are both safe. No existing data is touched.

## Privacy

- Students see exactly what the teacher can see about them before joining, and can leave a group (which deletes their status rows).
- Notes, highlights and personal bookmarks are never visible to the teacher.
- Minors: a school use case may need parent consent and an age policy. That is a product and legal decision, not a technical one.

## Out of scope for the first version

Grading, quizzes, gradebooks, LMS integration, email notifications.

## Questions for you

1. Is the first user a single teacher with a few students (a shiur), or a school (many teachers, many classes)?
2. Should progress sharing be opt-in per student, or required to join a class?
3. Any age or school-privacy requirements (this changes the design)?
4. Is a due date wanted, or just "assigned"?
