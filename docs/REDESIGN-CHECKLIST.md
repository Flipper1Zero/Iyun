# Redesign checklist (branch `design/iyun-blue-workspace`, PR #139)

What the redesign covers, what was checked, what was changed, and what is still open. Test results are
from runs of the commands named here, not estimates. Nothing here is "Human verified" or "Production
deployed".

## The design source

The two approved prototypes (`iyun-full-site.html`, `iyun-study-workspaces-v2.html`) are the visual
specification. Their tokens and components are in `iyun.css` (scoped under `body.iy`). The prototype
pages are previews with sample text; in production the same design carries the real texts and tools:

| Prototype page | Production |
| --- | --- |
| Home (hero, stack, Daily learning, Sefarim, Study tools) | `index.html`, `home.js`, `home.css` (real library text, real calendar, real history) |
| Header, footer, customize dialog | `shell.js` (every page) |
| Sefarim page / Browse library | the library browser overlay on the home page (`#library`), restyled |
| Gemara / Chumash / Rambam reader workspace | the real readers `gemara.html`, `book.html` (traditional layouts kept), tool panels restyled in `reader-iy.css` |
| Markup, Flowcharts, Audio sync, Punctuation, Media | the tool panels inside both readers |
| Notes, Chavruta, Chaburahs | `notes.html`, `chavruta.html` |
| Daily learning pages | `daf-yomi.html` (Daf Yomi, other cycles, Shnayim Mikra, zmanim) |
| About, Privacy, Terms, Review, Reference | the same pages, on the shared shell; `reference.html` is new |

Where the production site differs from the prototype on purpose: the prototype's "Open Iyun" button is the
account button; a language toggle stays in the header; the Chaburahs tile opens the group workspace; the
Hebrew interface runs right to left.

## What changed in this pass

- Merged `main` (sheet block editor, book toolbar, Rashi on the binding side, Search rename) into the branch.
- Homepage rebuilt to the prototype, with real previews (Berakhot 2a with Rashi and Tosafot, Bereishit with a
  translation, Rambam Yesodei HaTorah) read from the library. Previews never open a reader, so they record no
  history or progress.
- One shared shell (`shell.js`): header, footer, mobile navigation, customize dialog, saved appearance
  (theme, density, accent, custom accent, custom theme colour, motion, stack and panel animation, homepage
  sections with reorder/hide). Reset all, and each custom colour switches off on its own.
- `pwa.js` is back to the service worker only. The pieces that had been added to it are now `shell.js`,
  `personal-flow.js`, `audio-sync.js`, `golem-log.js`, `media-manager.js`, `reader-workspace.js`.
- Flowcharts: a visual editor (drag, pan, zoom, undo/redo, keyboard moves, link steps to passages, SVG and
  outline export).
- Audio Sync: waveform, speed, cue create/edit/move/remove, follow-the-text switch, cleanup on close.
- Media: validated http(s) links only, no credentials in URLs, safe link attributes, per-passage filter.
- Ask panel: saved conversations (this device only), follow-ups carry earlier turns, cancel, errors in words,
  answers labelled as AI-assisted and separate from the source text.
- Reader workspace: per-setting reset, pinned tool order, Alt+key shortcuts (one tool per key), import/export
  with limits.
- Notes: importing an export now brings folders and tags even when the note text was already present.
- Shnayim Mikra: festival Shabbatot say so and offer the next regular portion.
- Fixed in passing (found by the tests): local audio could not play under the Content-Security-Policy
  (`media-src` added in `server.js` and `worker/index.js`); the translation strip, pane tabs and footers had
  low contrast on the navy chrome; footer links ran off the screen with forced text spacing.
- `site.css` (home only, old design) removed; `cosmos.css` stays for the readers.

## Verified, and how

| Area | Command | Result |
| --- | --- | --- |
| Study tools in both readers | `npm run test:tools` | see "Latest results" |
| Notes metadata | `npm run test:notes` | see below |
| Shnayim Mikra data | `npm run test:shnayim` | all 157 calendar weeks checked against the Torah text |
| Everything else | the existing `test:*`, `smoke`, `verify`, `check:precache`, `meta:check` | see below |
| Visual review | `node scripts/maintenance/design-shots.mjs` | 18 pages at 320, 375, 390, 768, 1024, 1440, 1920 px |

## Latest results (final run, clean tree snapshot)

All 51 scripts below passed (exit code 0) on the last full run; none was skipped or relaxed.

- Library build from the Sefaria export, `verify` (every catalog title opens), `verify:annotations` (5,349 dapim), `meta:check`,
  `check:precache` (120 entries), `build:site` (117 site files, 8,231 text files).
- `smoke` 106/106, `test:ux` 139/139, `test:a11y` (axe, serious/critical) none, `test:wcag` 52/52, `test:themes` 12/12,
  `test:overflow` 69/69 (every page at 320, 390 and 768 px), `test:layout`, `test:access`, `test:print`, `test:motion`.
- `test:tools` 52/52, `test:notes` 8/8, `test:shnayim` 8/8 (157 calendar weeks), `test:classroom` 19/19, `test:shiur` 35/35.
- `node scripts/maintenance/design-shots.mjs`: 18 pages x 7 widths (320, 375, 390, 768, 1024, 1440, 1920) with no sideways scroll,
  script error or failed request. Screenshots of the main pages at 1440 and 390 px are in `docs/redesign/`.

Existing tests that were changed, and why (the behaviour changed on purpose, no assertion was weakened):
home element ids, the shared header replacing the old per-page headers, the group page's Discussion / Members & Live /
Shiur tabs (the tests now open the tab first), the home reading-history list, the settings dialog, a smooth-scroll
wait in the keyboard-focus test.

## Follow-up round (after the first deploy)

- Home: removed "Customize homepage" and the header settings button; Recent shows the latest 3 with a Clear
  button, both hidden when empty; light and warm-paper themes get a light hero; header is Library, Study tools,
  Notes.
- Motion (all off under `prefers-reduced-motion` and the Appearance motion switch): staggered load, spring stack,
  spine lift, Daily-learning wipe + arrow, one-time progress fill, Search FLIP expansion, tool-icon hover/press,
  settings side panel, live theme transition, one-time scroll reveals, view-transition between pages.
- Rashi page: "Test yourself" quiz with a new random order each time (`letters.js`, `tests/browser/letters-test.mjs`).
- `changelog.html` added and linked from the footer.
- Study-tool icons made distinct.
- Account dialog: student / rebbe / learner choice, "Forgot password?" note, terms and privacy links, no
  self-hosting wording anywhere, dialog closes after sign-in, remembered name in the header.
  Limits: password reset by email needs mail infrastructure and is not built (the note points to the contact
  form); the role is stored on the device/account settings and only hides the classroom-creation option in the
  UI, it is not enforced by the server.

- Second follow-up: daily-learning icons unique, Shnayim Mikra opens the text; featured cards drawn as a real daf,
  Chumash and Rambam page (text fades in after load); library packed into columns with no filter box and a slim
  Bavli/Yerushalmi + resume bar; search select arrow and idle hint fixed; header/close button hover and press
  animation; account menu fixed under the button; new `account.html` (name, role, password, export, delete) with
  `PATCH /api/account` and `POST /api/account/password` in both `server.js` and the Worker.
  Page changes use each page's own short entrance animation; the cross-document view transition was removed because
  Chromium aborted it with an error when the old page was still animating.

- Logo: the owner's new icon is in `icons/*`, the favicon and `og-image`, the header keeps the books mark; `branding/` holds the square
  icon, the transparent mark (README dark mode) and the GitHub social preview.
- Review page: progress is public, checking a daf and the sign-off form need a signed-in account (UI gate; the
  sign-off is a downloaded file applied by the maintainers, nothing is sent to the server).

## Known gaps

- The Sefarim and Daily-learning "workspace" pages of the prototype are not separate pages: the library is the
  overlay and the daily pages are `daf-yomi.html`. This is a deliberate mapping, not a missing feature.
- Calendar names (parasha, Mishnah Yomi reference) are shown as the data gives them, in English, also in the
  Hebrew interface.
- Hebrew right-to-left applies to the pages on the shell; the readers keep their own layouts.
- No real-device checks (iPhone Safari, Android Chrome, screen readers); see `docs/TESTING.md`.
- The follow-up round is not merged or deployed until approved.
