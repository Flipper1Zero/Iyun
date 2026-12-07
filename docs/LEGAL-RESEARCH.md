# Legal research notes: students, minors and schools

**Not legal advice. Nothing here says Iyun complies with any law.** These are research notes from public regulator pages, collected so a lawyer or the project's owner can review them. Anything built from them stays behind the `CLASSROOMS_ENABLED` flag (off by default) until someone qualified signs off.

Researched 2026-12-07 from search summaries of the sources below. The full texts were not read line by line, so each point needs checking against the source.

## United States, children under 13 (COPPA)

- The FTC's COPPA Rule requires certain websites and online services to get verifiable parental consent before collecting, using or disclosing personal information from children under 13. [FTC: Children's privacy](https://search.ftc.gov/business-guidance/privacy-security/childrens-privacy)
- An amended rule was published in the Federal Register on 2025-04-22, effective 2025-06-23, with most compliance required by 2026-04-22. That date has passed. [Federal Register: Children's Online Privacy Protection Rule](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule)
- It adds a separate parental consent for disclosing children's data to third parties for targeted advertising or other purposes. Iyun has no advertising and no third-party sharing (see `privacy.html`), which is why the design below keeps it that way.
- Schools: FTC guidance says a school can consent on a parent's behalf only in the educational context, with no other commercial use of the data, and the vendor has to give the school the same notice it would give parents and let the school review and delete the child's data. [FTC: Complying with COPPA FAQ](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions); [FTC: Edmodo case](https://www.ftc.gov/news-events/news/press-releases/2023/05/ftc-says-ed-tech-provider-edmodo-unlawfully-used-childrens-personal-information-advertising). The January 2025 FTC announcement says the Commission did not adopt a proposed change on ed-tech school authorization. I did not confirm what the final rule text says about it. **Open question for a lawyer.**
- Practical reading, to be confirmed: the safest position for a small project is to not knowingly serve under-13s at all (the current Terms are written for older learners) and to keep student data minimal.

## United States, student records (FERPA)

- FERPA lets a school share education records with an outside vendor without consent under the "school official" exception only if the vendor performs a service the school would otherwise do itself, is under the school's direct control for use and maintenance of the records, and may use the data only for the authorized purpose and not redisclose it. A written agreement is the usual way to show control, though FERPA does not require one. [Dept. of Education: Responsibilities of Third-Party Service Providers under FERPA](https://studentprivacy.ed.gov/sites/default/files/resource_document/file/Vendor%20FAQ.pdf); [Protecting Student Privacy While Using Online Educational Services](https://studentprivacy.ed.gov/sites/default/files/resource_document/file/Student%20Privacy%20and%20Online%20Educational%20Services%20(February%202014)_0.pdf)
- FERPA applies to schools that receive U.S. Department of Education funds. Many private schools do not, so whether it applies to a given yeshiva high school is something that school has to say. I did not research this.
- What this means for Iyun: a school would need an agreement with whoever runs the site, and Iyun has no operator entity, no data-processing agreement and no support commitment today (see the open questions below).

## Not researched yet

- State student-privacy and ed-tech laws (for example California, New York), which vary and some apply to vendors directly.
- GDPR/UK rules for users outside the US, including ages of digital consent.
- Data-breach notification duties.
- Any rules specific to private religious schools.

## Questions only a lawyer (or the project owner) can answer

1. Who is the legal "operator" of orbitdodge.com, and can that entity sign a data-processing agreement?
2. Is the site directed to, or knowingly used by, under-13s? The Terms should state the minimum age and the design should match.
3. Does the final COPPA rule let a school authorize collection from students, and under what conditions?
4. What retention period is acceptable for classroom data (messages, questions, assignment status)?
5. Who handles a parent's or school's request to review or delete a student's data, and how fast?

## What the code does today that is relevant

- Reading and notes never need an account; data lives in the browser. No ads, no third-party trackers.
- Accounts store name, email and a hashed password; group messages are visible to group members.
- `DELETE /api/account` deletes the account and its data; leaving a group deletes the member's assignment status.
- Assignment progress is opt-in per student and visible to the teacher only for those who chose to share.
- Classroom mode (this branch of work): off by default; see `docs/CLASSROOMS.md`.
