// the daf reader must not wait for its files one after another, every request is held back 400 ms, like a slow connection, and the text has to show up in well under what ten requests in a row would take (they took 5 to 6 seconds), also: an alternate spelling of the tractate still gets its annotations, b/c the loader starts that request before it knows the spelling means berakhot
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'dafload-'));
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let total = 0,
  failed = 0;
function ok(name, cond, detail = '') {
  total++;
  if (cond) console.log('  ✓ ' + name);
  else {
    failed++;
    console.log('  ✗ ' + name + (detail ? ' :: ' + detail : ''));
  }
}
const LIMIT = 4200;
const browser = await chromium.launch();
try {
  const counts = {},
    fetchedData = {};
  for (const [name, url] of [
    ['Berakhot', '/gemara.html?tractate=Berakhot&daf=2a'],
    ['Berachos (another spelling)', '/gemara.html?tractate=Berachos&daf=2a'],
    ['Shabbat', '/gemara.html?tractate=Shabbat&daf=10a'],
  ]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    // a long task blocks the page whatever the network does (laying the commentary columns out once took about 2 secs), so it is measured on its own
    await page.addInitScript(() => {
      window.__longest = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__longest = Math.max(window.__longest, e.duration)))).observe({
        entryTypes: ['longtask'],
      });
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (r) => {
      if (/\/daf-data\.js/.test(r.url())) fetchedData[name] = true;
    });
    await page.route('**/*', async (route) => {
      await new Promise((r) => setTimeout(r, 400));
      await route.continue();
    });
    const t0 = Date.now();
    await page.goto(BASE + url, { waitUntil: 'commit' });
    await page.waitForFunction(
      () =>
        window.IYUN_DAFS &&
        document.body.innerText.length > 800 &&
        !/Loading the daf/.test(document.body.innerText),
      null,
      { timeout: 40000 }
    );
    const took = Date.now() - t0;
    ok(
      name + ' shows its text within ' + LIMIT + ' ms with every request held back',
      took < LIMIT,
      took + ' ms'
    );
    const longest = await page.evaluate(() => Math.round(window.__longest));
    ok(name + ' never blocks the page for more than 600 ms in one go', longest < 600, longest + ' ms');
    counts[name] = await page.evaluate(
      () => Object.keys(window.IYUN_ANNOTATION_STATUS || {}).length
    );
    ok('no script errors on ' + name, errors.length === 0, errors.join(' | '));
    ok(
      name + ' has the argument palette',
      await page.evaluate(() => !!(window.IYUN_PALETTE && window.IYUN_PALETTE.categories.length))
    );
    await ctx.close();
  }
  ok(
    'Berakhot (in either spelling) loads its own 1.6 MB data file and Shabbat does not',
    !!fetchedData['Berakhot'] &&
      !!fetchedData['Berachos (another spelling)'] &&
      !fetchedData['Shabbat'],
    JSON.stringify(fetchedData)
  );
  {
    const vm = await import('node:vm');
    const grab = (f) => {
      const box = {};
      vm.runInNewContext(fs.readFileSync(clientPath(root, f), 'utf8'), { window: box });
      return JSON.stringify([box.IYUN_PALETTE, box.IYUN_DEFAULT_MARKS]);
    };
    ok(
      'daf-palette.js and daf-data.js carry the same palette and default marks',
      grab('daf-palette.js') === grab('daf-data.js')
    );
  }
  // the page stands in its own colours while the daf is on its way: the default page, a theme picked on the site, and one kept only by the reader
  for (const [name, key, value] of [
    ['nothing chosen', 'x', {}],
    ['the blue site theme', 'iyun.workspace.appearance.v1', { theme: 'blue', themePicked: true }],
    ['night', 'iyun.workspace.appearance.v1', { theme: 'night', themePicked: true }],
    ['sepia', 'iyun.workspace.appearance.v1', { theme: 'sepia', themePicked: true }],
    ['a theme kept by the reader', 'iyun.daf.prefs.v4', { theme: 'night' }],
  ]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, value]);
    const page = await ctx.newPage();
    let release;
    const held = new Promise((r) => (release = r));
    await page.route(/\/(gemara|daf-data|daf-loader)\.js|\/texts\//, async (route) => {
      await held;
      await route.continue().catch(() => {});
    });
    await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=10a', { waitUntil: 'commit' });
    await page.waitForSelector('.loading-note', { state: 'attached' });
    await page.waitForTimeout(300);
    const paint = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const before = await paint();
    release();
    await page.waitForSelector('#colMain .w', { timeout: 20000 });
    await page.waitForTimeout(400);
    const after = await paint();
    ok('the page waits in the colours of the daf (' + name + ')', before === after, before + ' then ' + after);
    await ctx.close();
  }
  ok(
    'the other spelling gets the same annotations as Berakhot',
    counts['Berakhot'] > 0 && counts['Berachos (another spelling)'] === counts['Berakhot'],
    JSON.stringify(counts)
  );
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
