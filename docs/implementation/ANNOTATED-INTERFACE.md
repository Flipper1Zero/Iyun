# Annotated interface review

The twelve supplied views are accounted for below in capture order. The original images stay outside the repository. This draft changes presentation and navigation only. Publication, review, sync, rights and privacy gates stay in place.

| View | Request and implementation | Check |
| --- | --- | --- |
| 01 · Study tools | Drop the Markup, Punctuation and Media tiles. Put full-page drawing under Flowcharts and groups under Chavruta. Keep a dated journal with Notes, and sheet composition with the Chiddush builder. | Both links in every pair remain independently reachable. |
| 02 · Review | Offer one test preparation tile with a quick self-test link. Keep Chazarah for scheduled cards and Study sets for practice lists. | Opening either preserves its distinct records. |
| 03 · Library | Browse over either reader or a study page. Filter a shelf, open a title and choose its section. | Dismiss with Escape or the close button to recover the opener, URL, scroll and unfinished work. The home browser keeps its existing rich detail and progress controls. |
| 04 · Book display | Make the language, line translation, inline commentary and help options visible. | Check the chosen row against the bundled English, keep one-sided rows and disable unavailable choices. |
| 05 · Floating grid | Remove the book reader’s floating button. | Study tools sits beside the reader actions and leaves the passage clear. |
| 06 · Apps list | Remove the book reader’s flat Apps drawer. Preserve pinned tools, keys and saved work through a grouped study dialog. | Enter to open, Escape to return. Gemara retains its own workspace. |
| 07 · Preferences | Show one small arrow on each select. | Check computed size and repetition in light mode in both directions. |
| 08 · Changelog | Add a short summary and direct links. | Follow the Daily Learning and Study sets links. |
| 09 · Daf controls | Align the jump field, enlarge targets, separate sections, and set off the complete credits. | Check narrow and wide displays, including the progress meter and print row. |
| 10 · Library sections | Move repeated section prefixes into headings and give longer labels wider tiles. | Keep the original link, order and accessible reference. Check Tanya part I, section 46. |
| 11 · Daily readings | Show both languages on all three home cards and all 14 daily cycles. | Use existing titles, aliases and calendar numbers. For combined portions use both names. Special days can use the underlying reference. Omit unavailable labels. |
| 12 · Sefarim | Reverse the primary and secondary shelf names when the interface language changes. | Check all eight names and unchanged destinations. |

The existing home browser suite captures the study views in both languages at 390 and 1440 CSS pixels in the browser-4 screenshot artifact. The smoke suite also captures the book picker. These are review captures with layout and behavior assertions. They do not replace manual visual comparison, physical phone testing, screen-reader testing or Hebrew editor review.

A last look at these captures found four faults, fixed in the release candidate: the full stop of an untranslated line on a Hebrew page (08 and others), the space under the shelf headings (03), an empty pinned bar in the study dialog (06) and data field names in the wording search on the Reference page. The home and search suites check them.

To roll back, revert this draft and refresh the offline fingerprint. It adds no stored data format.
