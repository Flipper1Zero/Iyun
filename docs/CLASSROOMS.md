# Closed classrooms

Status: **implemented and tested in a browser and over the API (Node server and Worker locally). Not deployed yet. Switched on in `wrangler.jsonc` (`CLASSROOMS_ENABLED`) after the owner's lawyer reviewed `docs/POLICY-DRAFTS.md` (the owner's report, 2026-12-08); the policy text is published on the privacy and terms pages.** The Node server still needs the environment variable.

## What it is

A group has a `mode`: `open` (the existing kind, unchanged) or `class`. A closed classroom is for a teacher with a class. The defaults protect the students:

|                                       | Open group (unchanged)                              | Closed classroom                                                                               |
| ------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Who can post messages                 | every member                                        | only the owner (teacher)                                                                       |
| What a member sees in the member list | everyone, with presence                             | students: the teacher and themself, plus a head count. Teacher: everyone                       |
| Presence ("online") events            | to every member                                     | the teacher hears about students, students hear only about the teacher, never about each other |
| Questions                             | everyone sees all                                   | a student sees only their own; the teacher sees all                                            |
| Question events                       | to everyone                                         | to the teacher and the asker only                                                              |
| Invite code                           | fixed                                               | the owner can replace it at any time; members stay, the old code stops working                 |
| Progress on assignments               | opt-in, owner sees only students who opted in       | same                                                                                           |
| Leaving                               | removes membership and the member's shared progress | same                                                                                           |

Things that were already true and still are: the teacher can remove anyone, delete the room (which deletes its messages, questions and assignments), and a member can delete their account.

## The switch

Creating a closed classroom is refused (`403`) unless the site sets `CLASSROOMS_ENABLED=1`:

- Node server: environment variable `CLASSROOMS_ENABLED=1`.
- Worker: a variable of the same name (`wrangler.jsonc` `vars`, or `--var CLASSROOMS_ENABLED:1` for `wrangler dev`).
- `GET /api/status` reports `classrooms: true|false`; the group page only shows the "Closed classroom" checkbox when it is true.

Existing closed classrooms keep their protections even if the flag is later turned off (the flag only gates creating new ones).

## Data

`migrations/0004_classroom_mode.sql` adds one column, `rooms.mode TEXT NOT NULL DEFAULT 'open'`. Additive only: nothing is rewritten or dropped, every existing room stays `open`. The Node server adds the column itself on start if it is missing. The Deploy workflow applies migrations before deploying the Worker, which is the order this code needs.

Rollback: the column is harmless if the old code runs against it. To go back, deploy the previous Worker; the extra column can stay.

## Co-teachers and the roster (built, off unless the site sets `CO_TEACHERS_ENABLED=1`)

The owner of a closed classroom can make a member a **co-teacher**, and make them a plain member again. Making one is refused (`403`) unless the site sets `CO_TEACHERS_ENABLED=1` (`/api/status` reports `coTeachers`); a co-teacher who already exists keeps working if the flag is turned off, and can always be turned back into a member. Only closed classrooms have co-teachers.

|                                                                                         | Student | Co-teacher | Owner                  |
| --------------------------------------------------------------------------------------- | ------- | ---------- | ---------------------- |
| Post to the class, see every question, answer, set assignments, see who shared progress | no      | yes        | yes                    |
| See every member and when they joined (the roster)                                      | no      | yes        | yes                    |
| Remove a student                                                                        | no      | yes        | yes                    |
| Remove a co-teacher, change roles, rename, delete the class, rotate the code            | no      | no         | yes                    |
| Leave the class                                                                         | yes     | yes        | no (delete it instead) |

Students see both kinds of teacher and themself, and never other students. Question and presence events reach every teacher and the asker only. The assignment head count does not count teachers as students. A teacher downloads the **roster** as a CSV (name, role, join date, no email addresses; cells that could run as a spreadsheet formula get a leading quote) from the member list. `migrations/0009_co_teachers.sql` adds `room_members.role` and `room_members.joined_at`; members who joined before it have no join date.

Not built: **grades** (any mark or score about a student is assessment data about minors and needs its own legal design first), per-teacher visibility rules, and ownership transfer. Co-teachers give another adult access to students' questions and shared progress, so this belongs on the lawyer's list with the rest of this document.

## Grades (built, off unless the site sets `GRADES_ENABLED=1`)

A grade is assessment data about a student, who may be a minor, so this is the most cautious feature in the classroom. What exists:

- A teacher (owner or co-teacher) of a **closed classroom** records one grade (up to 20 characters, any text: `95`, `A-`, a check mark) and an optional comment (up to 300 characters) for one student on one assignment, from the "Grades" panel under the assignment. Recording one is refused (`403`) unless the site sets `GRADES_ENABLED=1` (`/api/status` reports `grades`); a student still sees the grades already given if the flag is turned off, and a teacher can still delete them.
- **Who sees a grade:** the teachers of the class and that one student. Another student never does, and there is no class list for students. The assignment list shows a student their own grade only.
- **No ranking, totals or averages** exist anywhere, in the API or the page, and none is planned.
- **Deletion:** the grade goes when the student leaves or is removed, when the assignment or the class is deleted, and when either account is deleted. A teacher can remove one at any time (clear the box and save).
- **The student's data export** (`/api/account/export`) lists their grades, so they can see exactly what is held.
- The student is told through the existing event stream (`grade`) that something changed, with no grade in the event.
- `migrations/0010_grades.sql` adds one table, `assignment_grades`, nothing else changes.

What this does **not** do and why: it does not send grades anywhere (no email, no webhook), does not weight or compute a course grade, and does not record who graded when there are several teachers. Whether schools need more (a school-owned record, parental access, grade retention rules) is for the lawyer; this page and `docs/POLICY-DRAFTS.md` say what is held so the review has something concrete.

## Permissions

- Teacher = the room owner. Student = any other member. There is no separate administrator role yet; site-wide moderation is the existing `ADMIN_KEY` routes (reports of public source sheets).
- Optional: set `CONTACT_WEBHOOK_URL` (an https address, for example a Slack, Discord or ntfy webhook) and each new private message sends a short notice there: its kind only, never the message or the reply address.
- A private contact form on the privacy page (`/api/contact`, admin-only reading) takes safety reports and parent or school requests.
- Not built: a school-wide account or roster, co-teachers, per-student blocking or message reporting (students cannot post, so there is nothing to report in a closed classroom), age or consent collection (see the drafts), data export for a parent or school.

## Tests

- `npm run test:api` has a "Closed classrooms" section (member list, posting, question isolation incl. live events, presence, code rotation, outsiders, the flag off by default). Run it against the Worker too: `wrangler d1 migrations apply orbitdodge-mercava --local`, `wrangler dev --local --var ADMIN_KEY:k --var CLASSROOMS_ENABLED:1`, then `node tests/integration/api-test.mjs --base=http://localhost:8787 --admin-key=k`.
- `npm run test:classroom` drives the group page with a teacher and a student.
