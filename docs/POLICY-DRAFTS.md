# Draft privacy, age and consent text

**Status (2026-12-08):** the owner reports their lawyer reviewed this text and found it good. The review itself is not in this repository, so nothing here claims what was or was not checked. The owner chose the open values: minimum age 13, retention until the teacher or the account deletes it, and the project's public GitHub issues page as the contact. The text is published in `privacy.html` (section "Groups and closed classrooms") and `terms.html` (section 7), and classroom mode is switched on in `wrangler.jsonc`. See `docs/LEGAL-RESEARCH.md` for what each point rests on.

## 1. Who can use groups (age)

> Iyun groups are for people aged 13. If you are under 13, use Iyun only with a parent's or teacher's permission, and only in a classroom your teacher set up. Reading texts never needs an account.

Decided: 13. The Terms now state it.

## 2. What a closed classroom collects

Plain list, to be repeated on the join screen:

- Your name as your teacher sees it, and your email only for sign-in (never shown to other students).
- Questions you choose to send your teacher, and messages your teacher posts.
- If you turn it on: which assignments you opened or finished. Your teacher sees this only for assignments you chose to share.
- Nothing is sold, shared with advertisers or used for profiling. There are no ads or third-party trackers.

## 3. What other students can see

In a closed classroom students do not see each other's names, whether anyone is online, or each other's questions. The teacher sees members and presence. Open groups (the existing kind) are unchanged and show members and presence to everyone in the group.

## 4. Consent and school authorization (to review)

> A teacher may create a closed classroom only for a class they teach, and confirms that their school permits the use of Iyun. Where a student is under 13, the school or a parent must have authorized the student to join.

Open question: whether school authorization is enough, and what notice the site owes the school and the parents. See legal research, COPPA and FERPA sections.

## 5. Deleting and leaving

- A student can leave a classroom at any time; this deletes their assignment status in it.
- A student can delete their account at any time (Settings, or `DELETE /api/account`); this deletes their data.
- A teacher can remove a student, rotate the invite code, or delete the classroom, which deletes its questions, assignments and messages.
- Retention: questions and messages are kept until the teacher deletes the classroom or the account that wrote them is deleted.
- Parents and schools contact the project through its public GitHub issues page and are told not to post a student's personal details there.

## 6. Reporting and moderation

- Teachers control all posting in a closed classroom, so students cannot post to each other.
- Public source sheets can be reported; reports are reviewed with the admin key (existing behavior).
- Safety reports use the same issues page. A private channel does not exist yet; adding one is the main open improvement.

## 7. Things this project cannot promise

- No uptime or support commitment; it is a volunteer open-source project.
- No data-processing agreement exists, and there is no legal entity to sign one. A school that needs one should not use classroom mode yet.
