# Tests

Use the existing npm commands from the repository root. They are the stable entry points for local development and CI.

- `unit/`: standalone tests of application logic (15 suites).
- `browser/`: browser tests of learning, teaching and offline tools (16 suites).
- Other suites remain under `scripts/` until migrated with their helpers and references.

Keep tests out of the public distribution. New or moved suites must remain covered by CI, and moving a file must not change what its tests assert.
