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
| A3 | Light mode less blue, remove big watermark behind the sefer stack | Watermark removed from `iyun.css`. Light mode not changed | Light theme pass, needs the screenshot |
| A4 | Less open-source copy in the footer, keep credits | Footer note now points to the About page, which keeps the GPL and source notices | Sources and credits page review |
| B | Search and unavailable titles | Search and reference resolver built and tested earlier. Per-title unavailable report not written | Write the per-title report |
| C1 | Language control, control center | Not audited | Audit the language button in the reader |
| C2 | Restore the markup bar | A floating button toggles the bar (`fabAnnotate`), not browser tested for the closed state | Browser test close and reopen |
| C3 | Hebrew amud dots, daf geometry | The running head now shows the dot for amud a and the colon for amud b (ג. and ג:), tested in `cite-test`. Navigation and print labels, daf geometry not looked at | Check the other places the Hebrew daf is shown, then geometry, needs the screenshot |
| C4 | Selection menu, Make a note | Make a note added to the selection menu, it opens the phrase note card on the selected words (`ux-test`). Copy, share, add to sheet and highlight were already tested. Disconnected word highlights, add to collection and flowchart, Ask Golem not done | Highlight geometry with the marker rendering work |
| C5 | Translation credits, dictionary popup | Not audited | Audit popup size |
| D | Continuous marker strokes for Shakla V'Tarya | Existing renderer not compared with the brief | Prototype per-line grouped geometry, demo data only |
| E | Text layers, personal markup | Display layers and fixtures built, no reviewer registered so nothing ships | Personal markup panel clean up |
| F | Studio, structured documents | `write.html`, `notes.html`, `sheet.html` exist. Editor library comparison not done | Benchmark note, then decide |
| G | Flowchart workspace | `personal-flow.js` exists, small sidebar only | Full page editor prototype |
| H | Shiur audio sync | `audio-sync.js`, `shiur.js` exist, manual sync only | Cue contract and local player |
| I | Chavruta and chaburahs | `chavruta.html`, `shiur-room.js` exist | Server side membership audit before anything new |
| J | Connected workflows | Several pages added this session link to the shared reference resolver | Context actions |
| K | Animated onboarding | Not started, nothing to reuse | Engine and registry first, modules as tools settle |
| L | Verification and docs | Local suites run per change, results in `TEST-RESULTS.md` | Keep going |

## Not to be done without the owner

Deploying, adding paid services, publishing unreviewed annotations, sending permission emails, and copying the brief, screenshots or the private plan into the public repository.
