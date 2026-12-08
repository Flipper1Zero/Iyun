# Katz-student benchmark: findings and ranked backlog

Benchmark only: the Mercava audit was used to find gaps, nothing was copied from it, and unverified Mercava features (Katz Lessons, activation-gated Golem) are not requirements.
Status words follow docs/STATUS.md. Nothing here is human verified or production deployed. No real-device testing was possible (headless Chromium only).

## Verified this round (Auto-tested + Browser-tested at 390px phone and 1280px desktop)

| Area | Result |
| --- | --- |
| Citation search | "Berachos 46a", "Berakhot 46a", "Brachot 46a", "ברכות מו ע״א" all offer the same daf first; Hebrew tractate alone offers the tractate; other Brachot books stay listed. `scripts/cite-test.mjs` |
| Navigation | direct links (any spelling), reload, 45b → 46a → 46b, Back/Forward, out-of-range daf, bad Mishnah/Yerushalmi/Tanach refs all give clear states; native numbering kept |
| Phone reading | single column default, Gemara/Rashi/Tosafot/All switch, place kept per pane; daf layout and desktop unchanged |
| Help in context | word tap → Jastrow card; failed dictionary request now says "could not be loaded" instead of a false "No dictionary entry"; phrase strip labels match selection |
| Private notes | fixed: on phones the Phrase note / Notes buttons were off-screen; the markup bar is now two rows. Note save → refresh → underline back → Notes list returns to the passage (`scripts/pnotes-test.mjs`, phone block) |
| Golem panel | copy is clean and says AI questions are off on this site; passage search works |

## Confirmed but not fixed (need a decision or access)

1. **Production has no dictionary.** `texts/` is gitignored and `deploy.yml` never runs `build-lexicon`, which needs a 2.7 GB Sefaria dump plus a license check (docs/DICTIONARY.md). Word taps in production show "no dictionary". Needs an owner decision on where the built shards live.
2. **Live site is stale (v7).** Deploy needs CLOUDFLARE_API_TOKEN / ACCOUNT_ID; none available here.
3. **Draft markup ships in the public build** (`annotations/*.json`, status `draft`). Each daf shows a persistent "Draft · not reviewed" badge, but the text is still served. Whether drafts should be withheld from public builds is a policy call; not changed.
4. **Scroll position resets to the top on reload** (pane is remembered, place is not). The Notes list is the current way back to a noted phrase.

## The audit's own P0/P1/P2 table versus Iyun

| Priority | Audit asks for | Iyun now |
| --- | --- | --- |
| P0 Find | alias-tolerant search, stable links | done and browser-tested; no class fallback (no classes yet) |
| P0 Read | print-like + reflow views; return to the exact prior range | views done; return to place after reload done (PR #33); keyboard route works (phrase stepping, `d`, `j`, `/`); magnification not tested |
| P0 Trust | edition and capability indicators | mostly missing; only the per-daf Draft / AI-checked / Reviewed badge |
| P1 Keep | private anchored notes, Recents, bookmarks | notes work incl. phone and refresh; Recents done (local only); duplicate and failure states not tested |
| P1 Compare | commentary without losing place; layer legend | pane switching keeps place; no parallel pane; legend untested |
| P1 Class | assignable link, invite-only class | not started; needs a second authorized test account and legal review |
| P2 Extend | outline, synced shiur, editor | not started on purpose |

Not verified from the audit: shared link highlights its passage; markup colors also carry a label or symbol; a visible "Go to text" field inside the reader.

## Persona test findings (2026-12-08)

Three Haiku agents used a local build as a student on a phone, a rebbe with a class, and an adult learner with a chavrusa. Their reports are model output; the bugs below were re-checked by hand before fixing. Feature ideas are their suggestions, not verified demand.

### Fixed (PRs #70-#72)

Assignment status counted the teacher as a student; a duplicate `classNote` id; hard-to-read invite codes; the daf header's gear (Control Center: theme, text size, offline save) was hidden everywhere, so offline save was unreachable; doubled close button in search boxes; jump box always suggested Shabbat; wrong "Sheet button" copy.

### English search (built as far as the data allows)

Only Hebrew finds text across the Talmud, because the Bavli files hold no English (the English strip exists for a few tractates). Real English search needs English text for every daf, which does not exist here and is not invented. What is built: a list of about 50 well known names and terms (shema, shabbat, tefillin, Rabbi Akiva, ...) in common English spellings, each mapped to its plain Hebrew word, so typing one searches the Hebrew and says what was searched. Any other English query says the text is Hebrew and suggests a known word.

### Built from the persona findings (2026-12-08)

1. Any-daf learning streak, next to the Daf Yomi cycle streak (PR #74).
2. One-tap catch-up for the last 14 days, with a confirming second tap (#74).
3. English search: a glossary of about 50 well known words searched as Hebrew (#77); real English search needs English text that does not exist here.
4. Teacher written replies to student questions (migration 0006).
5. CSV download of shared assignment progress, listing only students who chose to share.
6. Live follow on the daf reader (`daf-live.js`, in the Control Center), same group and modes as the book reader.
7. Study cards: review all cards from every daf with spaced repetition (1, 2, 4, 8, 16 days).
8. Printable handout: no phone-layout arrows or pane tabs printed on an A4 page.
9. Siyum card on the Daf Yomi page: days to Niddah 73a, and how many amudim this device has marked.
10. Reminders as a downloadable calendar file (no push, no email).

Not built: other learning cycles (Mishnah Yomi, Amud Yomi, Nach Yomi). There is no verified calendar for them in this project and dates are not guessed. Audio and licensed explanations are not added. "Who has not done the assignment" is unchanged by decision (students opt in).

### Decisions made by the assistant on the owner's behalf (2026-12-08, the owner said "you decide")

- **Who has not done the assignment:** no change. Students keep choosing whether to share progress; the lawyer reviewed that design and a roster of non-sharers would change it. The teacher still sees "N of M students shared", and can post to the class to ask.
- **Age gate:** sign-up now requires ticking "I am 13 or older, or my teacher set this up for me with my school's or a parent's permission", matching the published terms. The server and Worker refuse sign-up without it. The statement is not stored with the account.
- **Reminders:** no push and no email (no new paid service, no new data held). Instead a downloadable calendar file with a daily repeating event, which the learner's own calendar app turns into a reminder.
- **Audio and licensed explanations:** not added. Nothing here can be offered without a license check, and the project does not host audio. Revisit when a source with a clear license is chosen.

### Decisions made by the assistant on the owner's behalf (2026-12-08, the owner said "you decide")

- **Who has not done the assignment:** no change. Students keep choosing whether to share progress; the lawyer reviewed that design and a roster of non-sharers would change it. The teacher still sees "N of M students shared", and can post to the class to ask.
- **Age gate:** sign-up now requires ticking "I am 13 or older, or my teacher set this up for me with my school's or a parent's permission", matching the published terms. The server and Worker refuse sign-up without it. The statement is not stored with the account.
- **Reminders:** no push and no email (no new paid service, no new data held). Instead a downloadable calendar file with a daily repeating event, which the learner's own calendar app turns into a reminder.
- **Audio and licensed explanations:** not added. Nothing here can be offered without a license check, and the project does not host audio. Revisit when a source with a clear license is chosen.

### Needs an owner decision first

- "Who has not done the assignment": today students opt in to share progress, and the lawyer reviewed that design. Showing non-sharers changes the privacy model.
- Age gate at sign-up: the policy says 13 but sign-up asks nothing.
- Audio shiurim and Steinsaltz-style explanations (licensing).
- Catch-up and streak wording on the Daf Yomi page (English wording the learner found discouraging).

## Plan (rewritten 2026-12-08, after the owner's decisions)

Everything the code can do without the live site is merged. The work now is getting it live and then checking it there.

### 1. Go live (owner action, then I verify)

1. Add the repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (or give them through the secure credential form).
2. Run the Deploy workflow (Actions tab). It builds the texts, the Jastrow dictionary and the site, applies migrations, deploys the Worker, uploads to R2 and checks the host. The dictionary download is about 2.7 GB, so the first run is slow.
3. If the run fails, I read the log and fix the workflow.

### 2. After the first deploy (mine)

1. Check the live site over HTTPS: word taps show Jastrow cards, no draft markup is served, security headers and gzip are present, the privacy and terms pages show the classroom section, and the compare page works in Hebrew.
2. Run the existing suites against the live base URL where they support it, and `verify-library.mjs --base`.
3. Fix whatever the live site shows that local testing did not.
4. Record the result in STATUS.md with the status word **Production deployed** only for what was actually checked live.

### 3. Content

1. Review the Berakhot drafts (PR #1) and later tractates. Annotations appear on the live site only after human review, because drafts are withheld.
2. A Hebrew editor's pass over the compare page wording (the `compare.*` keys in `i18n.js`) and the classroom text on the privacy and terms pages.

### 4. Product gaps (mine, when asked or when something breaks)

1. ~~A private channel for safety reports and parent or school requests~~: done, a form on the privacy page (`POST /api/contact`). Messages are only readable with the admin key, and nothing notifies the operator, so someone has to look: `curl -H "Authorization: Bearer $ADMIN_KEY" https://orbitdodge.com/api/admin/contact`. Mark one handled or delete it with `POST /api/admin/contact/<id>` and `{"action":"handled"|"delete"}`. A notification (email, webhook) is not built.
2. Right-to-left: the compare bar and picker and the header and footer of the info pages and home mirror. The page text is not translated, so it keeps its own direction; the daf and book reader toolbars do not mirror yet.
3. ~~One consistent page-title brand~~: done, every title ends in Iyun (PR #66).
4. Dictionary: noun endings and prefixes are already tried (as labeled guesses); verb conjugation is not mapped, and the other Sefaria dictionaries have no license check yet.
5. Magnification: reflow at 400% is the same as a 320 px viewport, which is tested for overflow in English and Hebrew. Text-only enlargement and a student trial are still open.

### Done

Find, read, trust, keep, compare, hardening, classrooms (policy published, switched on), account export, dictionary in the deploy, drafts withheld from the public build, compare page in Hebrew. Details are in STATUS.md.

### Not started on purpose

Lessons, AI features, curated outlines, daf-to-chapter mapping (no trustworthy source), full Mercava parity.
