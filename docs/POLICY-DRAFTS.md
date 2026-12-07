# Draft privacy, age and consent text

**DRAFT. Not reviewed by a lawyer. Do not publish as-is, and do not enable classroom mode for real students until this has been reviewed.** Placeholders in [brackets] need a decision by whoever operates the site. See `docs/LEGAL-RESEARCH.md` for what each point rests on and what is still unresearched.

## 1. Who can use groups (age)

> Iyun groups are for people aged [13 / 16 / 18: to be decided with advice]. If you are under [age], use Iyun only with a parent's or teacher's permission, and only in a classroom your teacher set up. Reading texts never needs an account.

Open decision: the current Terms do not state a minimum age. Until one is chosen, classroom mode stays behind the `CLASSROOMS_ENABLED` flag, which is off.

## 2. What a closed classroom collects

Plain list, to be repeated on the join screen:

- Your name as your teacher sees it, and your email only for sign-in (never shown to other students).
- Questions you choose to send your teacher, and messages your teacher posts.
- If you turn it on: which assignments you opened or finished. Your teacher sees this only for assignments you chose to share.
- Nothing is sold, shared with advertisers or used for profiling. There are no ads or third-party trackers.

## 3. What other students can see

In a closed classroom students do not see each other's names, whether anyone is online, or each other's questions. The teacher sees members and presence. Open groups (the existing kind) are unchanged and show members and presence to everyone in the group.

## 4. Consent and school authorization (to review)

> A teacher may create a closed classroom only for a class they teach, and confirms that their school permits the use of Iyun. Where a student is under [age], the school or a parent must have authorized the student to join.

Open question: whether school authorization is enough, and what notice the site owes the school and the parents. See legal research, COPPA and FERPA sections.

## 5. Deleting and leaving

- A student can leave a classroom at any time; this deletes their assignment status in it.
- A student can delete their account at any time (Settings, or `DELETE /api/account`); this deletes their data.
- A teacher can remove a student, rotate the invite code, or delete the classroom, which deletes its questions, assignments and messages.
- [Retention: how long questions and messages are kept after a class ends, to be decided; the code keeps them until a teacher deletes the classroom or the account is deleted.]
- [Who a parent or school contacts to request review or deletion: to be decided.]

## 6. Reporting and moderation

- Teachers control all posting in a closed classroom, so students cannot post to each other.
- Public source sheets can be reported; reports are reviewed with the admin key (existing behavior).
- [A contact address for safety reports: to be decided.]

## 7. Things this project cannot promise

- No uptime or support commitment; it is a volunteer open-source project.
- No data-processing agreement exists, and there is no legal entity to sign one. A school that needs one should not use classroom mode yet.
