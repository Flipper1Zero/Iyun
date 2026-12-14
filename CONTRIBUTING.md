# Contributing to Iyun

Contributions are welcome, whether you are a developer, talmid, rebbe or someone who enjoys learning Torah.

## How to help

- Report bugs, suggest features or point out errors in texts through [GitHub Issues](https://github.com/Flipper1Zero/Iyun/issues). Include the source reference or steps to reproduce the problem.
- Help review Gemara annotations, following [the review guide](docs/REVIEW.md). A public sign-off must be signed by a registered human reviewer. AI checks do not count as human review.
- Improve the code, documentation, accessibility or library with a pull request. Open an issue first for larger changes.

## Getting started

Use Node.js 24 or newer.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:8000 for local development. For public self-hosting, build with `IYUN_PRODUCTION=1 npm run build:site` and use `npm run start:public`. The initial build downloads the text library. Iyun uses HTML, CSS and JavaScript, with a local Node server and a Cloudflare Worker for production.

Before submitting a PR, run the relevant tests from [package.json](package.json), including library and annotation checks if your change affects texts. Browser tests require Playwright and Chromium; see [CI](.github/workflows/ci.yml) for setup.

See [the documentation index](docs/README.md) for data layout, testing, review and development guides.

## A few ground rules

Keep changes focused, respect text licenses and add attribution in [NOTICE.md](NOTICE.md). Do not copy proprietary material, commit secrets or use real people's data in tests. Never mark unreviewed Torah material as reviewed.

Code contributions are GPL-3.0-or-later; annotation contributions are CC BY-SA 4.0. Other resources retain their own licenses. Please follow our [Code of Conduct](CODE_OF_CONDUCT.md).
