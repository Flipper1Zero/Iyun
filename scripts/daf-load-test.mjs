// the daf reader must not wait for its files one after another. Every request is held back 400 ms, like a slow connection, and the text has to
// show up in well under what ten requests in a row would take (they took 5 to 6 seconds). Also: an alternate spelling of the tractate still gets
// its annotations, because the loader starts that request before it knows the spelling means Berakhot.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { freePort } from './free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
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
  const counts = {};
  for (const [name, url] of [
    ['Berakhot', '/gemara.html?tractate=Berakhot&daf=2a'],
    ['Berachos (another spelling)', '/gemara.html?tractate=Berachos&daf=2a'],
    ['Shabbat', '/gemara.html?tractate=Shabbat&daf=10a'],
  ]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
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
    counts[name] = await page.evaluate(
      () => Object.keys(window.IYUN_ANNOTATION_STATUS || {}).length
    );
    ok('no script errors on ' + name, errors.length === 0, errors.join(' | '));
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
