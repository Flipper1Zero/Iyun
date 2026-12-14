# Development scripts

Use the existing npm commands from the repository root.

- `build/`: text library, indexes, site assembly, metadata and data import tools.
- `editorial/`: draft annotation, sign-off, punctuation and vocalization tools.
- `lib/`: shared source-path, rights and test-port helpers.
- `maintenance/`: checks, reports and developer screenshots.
- `release/`: release manifest and upload tools, for the manual Deploy workflow.
- `fixtures/` and root JSON: shared inputs, configuration and cache fingerprint records.

None of these tools is published to the browser. Public pages and static modules are mapped from `src/` by the build and source server.
