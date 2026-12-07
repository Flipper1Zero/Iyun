# Proposal: teacher tools

Status: **implemented in its smallest form**: assign a passage or range with an optional note and due date, opt-in progress, and the existing per-passage messages plus the new question queue for prompts. Same tables as in the sketch (`assignments`, `assignment_status`, new tables only, `migrations/0003_shiur_assignments.sql`). Not built: sharing a prepared sheet or highlights with a group (item 3).

### Decisions taken (you said "do all", easy to change)

1. First user: one teacher with a group (owner = teacher, no role column, no school or multi-class structure).
2. Progress sharing is opt-in per student, per assignment: no row exists until the student presses "I have read this", and the owner only ever sees students who did. Leaving a group deletes the student's rows.
3. Age and school privacy: **not addressed**. This is still a product and legal decision, so this should not be used with minors in a school setting until that is decided.
4. Due date: optional.

Notes, highlights and bookmarks are never sent to the owner.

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
