# What a person has to read or decide before it is relied on

Written 2026-12-09. Everything below is built, tested by machine, merged and (since the fourth deploy on 2026-12-11) live, but some wording or content was written by the assistant and has not been read by a teacher, a Hebrew editor or a lawyer. "Auto-tested" is not "human reviewed". The owner has decided that the lawyer review can happen after the deploy; the flags below stay off until it has.

## A teacher or the Hebrew editor

| What                                                                                   | Where                                                                            | What to check                                                                                                                                                           |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Starter glossary of 35 common Gemara words and phrases                                 | `glossary.js`, shown on `glossary.html` and as "In short" on the dictionary card | Every Hebrew or Aramaic form, how it is said, and the first meaning. It is deliberately short. A wrong line here is shown to a learner above the dictionary entry       |
| Verb stem and form hints                                                               | `verb-page.js`, `HINTS` and `FORM_HINTS`                                         | Seven stem descriptions and six form descriptions (perfect, imperfect, wayyiqtol, imperative, participle, infinitive), and the page text of `verbs.html`                |
| Wording of the grammar card for Tanakh words                                           | `oshb-card.js`, `oshb-morph.js`                                                  | That "verb, qal, perfect, third person, masculine, singular" and the other phrases (for example "imperfect with and (wayyiqtol)") read the way a teacher would say them |
| Hebrew interface wording (compare page, right-to-left bar, calendar and zmanim labels) | `i18n.js`, `compare.js`                                                          | Drafted by the assistant                                                                                                                                                |
| Suggested punctuation for Berakhot (machine-made) | `punctuation/berachot.json`, shown by the reader switch only in a build that includes drafts | A teacher reads a sample of dapim, then the file is set to `"reviewed": true` (until then the public build leaves it out). Also: written confirmation from Joshua Waxman that his marks may be used and shown, because the repository has no licence file |
| Hebrew labels for Clear, What's new and Appearance (not written, the interface shows English) | `i18n.js`, `home.clear`, `footer.changelog`, `footer.appearance` | The wording, then add the three keys |
| Role names in the sign-up form (student, rebbe or teacher, independent learner) with the Hebrew תלמיד and רב | `index.html`, `accountRoleRow` | That the words are the ones a school would use |
| Spellings accepted for the letter names in the Rashi quiz | `letters.js`, `ALIASES` | That each spelling is a real way of writing that letter |
| Hebrew interface wording on the home page, navigation, footer, reader and account labels (the rest of the `he` block in `i18n.js`, the category names in `home.js`) | `i18n.js`, `home.js` | The git history does not record who wrote these, so treat them as unreviewed until the Hebrew editor reads them |
| The loose matching of the common words game (a few allowed alternatives such as hard for difficult, clear for obvious, and which words may be left out) | `glossary.js`, `matches` | That an answer it accepts is a fair one for each word, and that none it refuses is |
| Note templates for a chavruta and for a shiur                                          | `notes.js`, `TEMPLATES`                                                          | Whether the prompts are the ones a teacher would give                                                                                                                   |
| Markup of dapim                                                                        | `annotations/`, PR #1                                                            | Human sign-off is still 0 of 5,349 dapim; the site says "draft" and "AI-checked" and never "human-reviewed" until a person signs                                        |

## A lawyer (before any flag is turned on)

| What                                                    | Flag                      | Notes                                                                     |
| ------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------- |
| Ask the author of a sheet a question, class-only sheets | `SHEET_QUESTIONS_ENABLED` | Off on the live Worker. See `docs/CLASSROOMS.md`, `docs/POLICY-DRAFTS.md` |
| Co-teachers and class roster                            | `CO_TEACHERS_ENABLED`     | Off                                                                       |
| Grades                                                  | `GRADES_ENABLED`          | Off, no migration applied live yet (`0010_grades.sql`)                    |
| Closed classrooms with minors                           | `CLASSROOMS_ENABLED`      | On live; the policy texts are drafts, not legal advice                    |

## The owner

| Decision or action                                       | Why it waits                                                           |
| -------------------------------------------------------- | ---------------------------------------------------------------------- |
| Revoke the Cloudflare token that was shared in chat      | Revoking is the owner's to do                                          |
| Worker `ADMIN_KEY`                                       | Unknown from here whether it is set                                    |
| Permission request to Dicta for an Aramaic word list     | Only the owner can ask; nothing has been sent                          |
| A student trial of the daf reader and the practice pages | Nobody has used them on a real device; "Human verified" is still empty |

## Measured, with the limits

| Claim                                          | Measured                                                                          | Limit                                                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Dictionary finds the root of a conjugated verb | 63% and 88% on a small sample                                                     | Not a gold set; needs human labels                                                       |
| Zmanim                                         | Within about 2 minutes of published times for 4 cities                            | Not checked for every latitude; says "estimate" on the page                              |
| Grammar card matches the tapped word           | 22,082 of 23,206 verses (95.2%), 94.3% of words, against the library's own Hebrew | The rest show no grammar by design; the tags are the project's, not checked by this site |
| Verb practice                                  | 25,953 verbs from verses that line up word for word                               | Answers are the tags' stems; a wrong tag gives a wrong answer                            |

## Licenses of every text in the library (owner decision)

`docs/LICENSES.md` (made by `node scripts/maintenance/license-report.mjs --write`) lists the license each edition states: of 2071 records, 342 Hebrew and 136 English editions are CC-BY-NC (non-commercial), 162 Hebrew editions say `unknown` and 16 say nothing, and the rest are public domain, CC0, CC-BY or CC-BY-SA. Nothing was hidden or changed. Whether a non-commercial or unstated edition may stay on a public site is for the owner (and a lawyer) to decide; the site already shows the stated license next to each quoted passage.

## Maintenance decisions (2026-12-14)

- Owner/legal: non-open or unstated edition rights, permissions and any proposed publication-policy change remain owner decisions. Existing production policy is not changed by this work.
- Owner: approval before any production deploy, release activation migration, R2 deletion or history rewrite. Deployment only from main through the manual workflow.
- Teacher/Hebrew editor: no new Hebrew wording, Torah text enhancement or editorial approval was added in the maintenance batch. The existing review requirements remain in force.
- Real devices: verify offline removal recovery, Chazarah and reader performance; browser tests do not establish real-phone behavior.

## Owner statement, 2026-12-17

The owner said that the Hebrew editor sign-off, the Gray Matter licence and the Dicta permission are all cleared. Only the Gray Matter hold was changed (see `docs/BACKLOG.md`). Nothing in the tables above is marked reviewed for the Hebrew editor, and no Dicta vocalization is shipped: the sign-off names no strings or files, and Dicta's reply (the licence version and the exact attribution text, `docs/implementation/PERMISSION-REQUESTS.md` section 2) was not given to me. When those are in the repository, the matching rows here can be closed, with who signed and when.
