# Testing: what is automated, what is not, and the real-device checklist

## Automated (all run in CI)

| Command                                                                                          | Covers                                                                                                        |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `npm run smoke`                                                                                  | pages load, no script errors, no third-party hosts, reader basics                                             |
| `npm run test:a11y`                                                                              | axe-core (serious/critical fail) on the main pages, including phone width for the readers, compare and review |
| `npm run test:api`                                                                               | accounts, sheets, moderation, groups, live events                                                             |
| `npm run test:layout`                                                                            | print layout family per kind of text, rema/responsa/tosefta details                                           |
| `npm run test:compare`                                                                           | two panes, independent navigation, swap, picker, safety, phone stacking                                       |
| `npm run test:review`                                                                            | AI checks never approve, sign-off, revoke                                                                     |
| `npm run test:shiur`                                                                             | shiur rooms: questions, assignments with opt-in progress, recap, late joiner, teacher pointer                 |
| `npm run test:pnotes`                                                                            | phrase notes: pick, save, edit, re-anchor, detach, export and import                                          |
| `npm run test:dafyomi`                                                                           | Daf Yomi page: today's daf, both sides learned, streak, last 14 days, coming week                             |
| `npm run test:lexicon`                                                                           | dictionary builder rules and the tap-a-word card (fixtures only)                                              |
| `test:jump`, `test:progress`, `test:search`, `test:packs`, `test:sheet-draft`, `test:typography` | their feature areas                                                                                           |

## Test file layout

Use the existing npm commands from the repository root. All 102 test suites now live under `tests/`: 37 standalone unit suites, 54 browser suites, and 11 integration suites. CI syntax-checks each directory and keeps the existing test commands and jobs. Development tools are grouped by purpose under `scripts/`; fixtures and configuration remain there.

## Gaps no automated test can close (need a real device)

1. **Touch selection on a phone.** Phrase notes use two taps (not long-press), which headless Chromium can exercise, but how it feels on a real phone is only covered by the checklist below (the owner reported the first checklist run passed).
2. **A real screen reader.** axe finds missing names, roles and contrast, but not whether VoiceOver/TalkBack/NVDA read a daf in a sensible order.
3. **Printed-edition fidelity.** Layouts were checked against the data, not against a physical page.
4. **Real network conditions:** offline packs on a flaky connection, service-worker updates on an old installed copy.
5. **Hebrew fonts on real devices:** vowel and cantillation rendering varies by OS.

## Real-device checklist

Run on at least one iPhone (Safari) and one Android phone (Chrome), and one desktop. Tick or note what failed.

### Reading

- [ ] Open a daf (e.g. Berakhot 2a): text is right-to-left, Rashi and Tosafot sit beside the text, nothing is cut off.
- [ ] Rotate the phone: layout reflows, nothing overlaps.
- [ ] Pinch-zoom the page: still readable, no horizontal scroll at normal zoom.
- [ ] Open a Chumash page and a Mishnah page: verse/mishnah numbers and commentary look right.
- [ ] Compare page: both panes scroll on their own; on a phone they stack and the page does not scroll sideways.

### Touch

- [ ] Tap a word: translation (and dictionary card, once data exists) appears and can be closed.
- [ ] Long-press a word and drag to select a phrase: handles appear, the selection can be extended and copied.
- [ ] Long-press does not break normal page scrolling.
- [ ] All buttons are comfortably tappable (no mis-taps on neighbors).

### Screen reader (VoiceOver on iPhone, TalkBack on Android, NVDA on Windows)

- [ ] The page title and the heading structure are announced.
- [ ] Reading order on a daf is: header, main text, then commentary.
- [ ] Buttons announce a name and state (for example "Stack top and bottom", toggles say pressed/not pressed).
- [ ] The review page: queue rows read as a table or list with their status.
- [ ] Opening and closing the dictionary card moves focus sensibly and Escape (or the close button) works.

### Offline and updates

- [ ] Download a tractate for offline, switch on airplane mode, open it.
- [ ] After a new version is deployed, an installed copy updates (the service worker `VERSION` changes each time a precached file changes).

### Report back

Note device, OS, browser, what you did, what you expected, what happened. A screenshot or short screen recording is ideal.
