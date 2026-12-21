// run any browser test in another engine without editing it: node -r ./scripts/maintenance/use-browser.cjs tests/browser/x.mjs, with IYUN_BROWSER=firefox or webkit
// the tests all call require('playwright').chromium, this hands them the chosen engine instead. PLAYWRIGHT_MODULE can point at the playwright install the browsers were fetched with
const Module = require('module');
const want = process.env.IYUN_BROWSER;
if (want) {
  const load = Module._load;
  Module._load = function (request, parent, isMain) {
    const mod = request === 'playwright' && process.env.PLAYWRIGHT_MODULE ? load.call(this, process.env.PLAYWRIGHT_MODULE, parent, isMain) : load.apply(this, arguments);
    if (request === 'playwright' && mod && mod[want]) return Object.assign({}, mod, { chromium: mod[want] });
    return mod;
  };
}
