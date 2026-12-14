# Tests

Use the existing npm commands from the repository root. They are the stable entry points for local development and CI.

- `unit/`: standalone logic and fixture suites (37).
- `browser/`: Chromium and mixed reader/browser suites (54).
- `integration/`: server, Worker, generated-library and release integration suites (11).

Build tools live in `scripts/build/`; shared editorial helpers and fixtures remain in `scripts/`. Keep tests out of the public distribution. Every suite must retain its npm entry point and CI coverage.
