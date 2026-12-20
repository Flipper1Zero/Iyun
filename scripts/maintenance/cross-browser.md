# Running the browser tests in Firefox and WebKit

Playwright downloads the engines into its own folder, so keep them apart from the Chromium that comes with the machine:

```bash
export PLAYWRIGHT_BROWSERS_PATH=$HOME/pw-browsers-x
npx playwright install firefox webkit
npx playwright install-deps webkit   # Linux only: system libraries for WebKit
```

Then run a test in an engine without editing it:

```bash
IYUN_BROWSER=firefox node -r ./scripts/maintenance/use-browser.cjs tests/browser/layout-test.mjs
IYUN_BROWSER=webkit  node -r ./scripts/maintenance/use-browser.cjs tests/browser/layout-test.mjs
```

`use-browser.cjs` swaps the `chromium` export of `playwright` for the chosen engine. Results from these runs are recorded in the ledger (IY-T140), not in CI.
