# Redesign assignment map

Maps the owner's consolidated feedback brief (sections A to L) to what is in the repository. The brief, its screenshots and the private master plan are kept out of the public repository on purpose.

## Limits of this pass

- The screenshot folder the brief points to (`references/`) and the concept images were not in the session, only the brief and the visual guide file. Items that depend on a screenshot are marked "needs the screenshot".
- The visual guide is a 4.3 MB single file, mostly embedded images. It was not read in full.
- The live site was not checked, and the private plan was not re-read in this pass.
- Status below says only what was looked at in the code, nothing here is browser verified unless it says so.

## Sections

| Section | Ask | State in the repository | Next step |
| --- | --- | --- | --- |
| A1 | Limud Yomi wording, shared icon set, first sign-in tour | Home heading and nav label now say Limud Yomi (English only, the Hebrew string was already לימוד יומי). Icons not audited. No tour | Icon audit, then tour engine (K) |
| A2 | Review needs sign-in, reviewer separate from approver | Signed-reviewer publishing exists (`scripts/publish-policy.mjs`), none registered. The review page gate and server checks not re-audited | Audit server-side permission on review submit |
| A3 | Light mode less blue, remove big watermark behind the sefer stack | Watermark and its leftover rules removed. Light theme now uses warm near-white surfaces on the home hero and in the reader (white bar, paper background), checked in screenshots at 1280 px. Sepia, night and other widths not re-checked, the sefer card inside the hero is still light blue | Check 390 px and sepia |
| A4 | Less open-source copy in the footer, keep credits | Footer note now points to the About page, which keeps the GPL and source notices | Sources and credits page review |
| B | Search and unavailable titles | Search and reference resolver built and tested earlier. Per-title unavailable report not written | Write the per-title report |
| C1 | Language control, control center | The reader globe opens a labelled Interface language choice (English, עברית) instead of flipping the language in one press, tested in `ux-test`. Other pages keep the one press switch. Control center not reorganised | Control center regroup |
| C2 | Restore the markup bar | A floating button toggles the bar (`fabAnnotate`), not browser tested for the closed state | Browser test close and reopen |
| C3 | Hebrew amud dots, daf geometry | The running head now shows the dot for amud a and the colon for amud b (ג. and ג:), tested in `cite-test`. Navigation and print labels, daf geometry not looked at | Check the other places the Hebrew daf is shown, then geometry, needs the screenshot |
| C4 | Selection menu, Make a note | Make a note added to the selection menu, it opens the phrase note card on the selected words (`ux-test`). Copy, share, add to sheet and highlight were already tested. Disconnected word highlights, add to collection and flowchart, Ask Golem not done | Highlight geometry with the marker rendering work |
| C5 | Translation credits, dictionary popup | The dictionary card now opens compact, each meaning cut to three lines with a Show the full entry button, shorter card height. Every meaning stays listed so the learner picks which to save. Not browser tested on a real entry, the test data has no dictionary | Test on a built dictionary |
| D | Continuous marker strokes for Shakla V'Tarya | Each marked word now knows its place in its range. The colour runs through the spaces inside a range, edges are square inside and rounded only at the real start and end, cut edges at line wraps stay square. Checked in a screenshot and `ux-test`. Role colours, per-line grouped geometry for overlapping personal marks, print not done | Overlap with personal marks, print |
| E | Text layers, personal markup | Display layers and fixtures built, no reviewer registered so nothing ships | Personal markup panel clean up |
| F | Studio, structured documents | `write.html`, `notes.html`, `sheet.html` exist. Editor library comparison not done | Benchmark note, then decide |
| G | Flowchart workspace | `personal-flow.js` small sidebar editor | `flowchart.html`: saved charts listed, any daf started by exact reference, the same editor on a full page, a readable outline, print, delete with confirm, reader panel links to it (`test:flowchart`, `test:flowchart-ui`). Not built: opening a chart at a single passage (reader has no segment address), shared or taught charts |
| H | Shiur audio sync | `audio-sync.js`, `shiur.js` exist, manual sync only | Cue contract and local player |
| I | Chavruta and chaburahs | `chavruta.html`, `shiur-room.js` exist | Server side membership audit before anything new |
| J | Connected workflows | Several pages added this session link to the shared reference resolver | Context actions |
| K | Animated onboarding | Engine built (`tour.js`: steps aimed at real elements by `data-tour`, back, next, skip step, pause, exit, resume after reload, version, missing targets skipped, progress kept per device), a card and spotlight (`tour-page.js`), a registry (`tour-steps.js`) and two chapters, the home page (footer link) and the daf reader (link in the Control Center, nine buttons, any that are not shown on the screen are skipped). Tested in `tour-test` and `tour-ui-test` at 375 px. Reader chapter only describes buttons, it does not yet select text, open the dictionary or draw, because demo actions need sandboxed data. First sign-in welcome built (`welcome.js`, `welcome-page.js`, shown once per account on the home page, skip and Escape, optional intents and tour length, per account on this device, never a permission), the next chapter is offered after the home chapter for the Personalized and Full lengths. Not built: the welcome questions about language, frequent sefarim, daily cycle and familiarity, intent-based emphasis of tools, personal paths, animated demo actions with sandboxed data, the Gemara chapter and chapters for each tool, Quick, Personalized and Full lengths, per-account progress (it is per device now), Hebrew wording for the footer link (it shows in English until the Hebrew editor writes it) | Register chapters as tools settle, the Gemara chapter next |
| L | Verification and docs | Local suites run per change, results in `TEST-RESULTS.md` | Keep going |

## Not to be done without the owner

Deploying, adding paid services, publishing unreviewed annotations, sending permission emails, and copying the brief, screenshots or the private plan into the public repository.
