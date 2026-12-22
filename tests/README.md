# Tests

Use the existing npm commands from the repository root. They are the stable entry points for local development and CI.

- `unit/`: standalone logic and fixture suites (37).
- `browser/`: Chromium and mixed reader/browser suites (54).
- `integration/`: server, Worker, generated-library and release integration suites (12).

Development helpers live in `scripts/build/`, `scripts/editorial/`, `scripts/lib/`, `scripts/maintenance/` and `scripts/release/`; shared fixtures remain in `scripts/fixtures/`. Keep tests out of the public distribution. Every suite must retain its npm entry point and CI coverage.
