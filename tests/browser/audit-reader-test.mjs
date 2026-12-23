// reader faults found by the December audit: Hebrew in "Search this daf", a chapter that opens in the middle of an amud, small type on a narrow screen, and an amud counted twice
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'audit-')) },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const library = fs.existsSync(path.join(root, 'texts/daf'));
const b = await chromium.launch();
const open = async (width, where, prefs) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
  if (prefs) await ctx.addInitScript((p) => localStorage.setItem('iyun.daf.prefs.v4', JSON.stringify(p)), prefs);
  const page = await ctx.newPage();
  await page.goto(BASE + where);
  return page;
};
const daf = (page) => page.waitForFunction(() => document.querySelectorAll('#colMain .w').length > 20, null, { timeout: 15000 });
const find = async (page, q) => {
  await page.fill('input[placeholder="Search this daf…"]', q);
  return page.locator('.tool-list button').count();
};
try {
  {
    const page = await open(1280, '/gemara.html?tractate=Berakhot&daf=2a');
    await daf(page);
    await page.waitForFunction(() => window.IYUN_OPEN_TOOL);
    await page.evaluate(() => window.IYUN_OPEN_TOOL('chipus'));
    ok('plain Hebrew finds the pointed text', (await find(page, 'מאימתי')) > 0);
    ok('so does pointed Hebrew', (await find(page, 'מֵאֵימָתַי')) > 0);
    ok('a word that is not on the daf finds nothing', (await find(page, 'קקקקק')) === 0);
    await page.context().close();
  }
  if (library) {
    const page = await open(1280, '/gemara.html?tractate=Shabbat&daf=4a');
    await daf(page);
    await page.waitForFunction(() => window.IYUN_OPEN_TOOL);
    await page.evaluate(() => window.IYUN_OPEN_TOOL('chipus'));
    ok('קלוטה is found on Shabbos 4a', (await find(page, 'קלוטה')) >= 2);
    ok('an abbreviation is found as it is printed', (await find(page, 'מר"נ')) === 1);
    await page.goto(BASE + '/gemara.html?tractate=Nazir&daf=34a');
    await page.waitForFunction(() => /^34a$/i.test(window.IYUN_READER?.daf()?.dafEn) && document.querySelector('#colMain .perek'), null, { timeout: 15000 });
    const r = await page.evaluate(() => {
      const words = [...document.querySelectorAll('#colMain .w')],
        frames = document.querySelectorAll('#colMain .perek');
      const at = words.findIndex((w) => frames[0].contains(w));
      return { frames: frames.length, before: at, framed: words[at]?.textContent.trim(), next: words[at + 1]?.textContent.trim() };
    });
    ok('Nazir 34a: chapter 6 is framed where it opens, after the end of chapter 5', r.frames === 1 && r.before > 100 && r.framed === 'שלשה' && r.next === 'מינין', JSON.stringify(r));
    await page.context().close();
  }
  const narrow = (page) => page.evaluate(() => ({ font: parseFloat(getComputedStyle(document.querySelector('#colMain .w')).fontSize), height: document.querySelector('#colMain .w').getBoundingClientRect().height, one: document.body.classList.contains('reading-mode') }));
  for (const width of [390, 500]) {
    const page = await open(width, '/gemara.html?tractate=Berakhot&daf=2b', { readingMode: 'off' });
    await daf(page);
    const r = await narrow(page);
    ok(width + 'px: a page view chosen on a computer still gives one column of readable type', r.one && r.font >= 16 && r.height >= 16, JSON.stringify(r));
    await page.context().close();
  }
  {
    const page = await open(500, '/gemara.html?tractate=Berakhot&daf=2b', { readingMode: 'off', readingOffNarrow: true });
    await daf(page);
    ok('a page view chosen on the narrow screen itself is kept', !(await narrow(page)).one);
    await page.context().close();
  }
  if (library) {
    const page = await open(1280, '/index.html#library=Talmud');
    await page.waitForFunction(() => [...document.querySelectorAll('.book-button')].some((x) => /^Bera/.test(x.textContent)), null, { timeout: 15000 });
    await page.evaluate(() => [...document.querySelectorAll('.book-button')].find((x) => /^Bera/.test(x.textContent)).click());
    const seen = await page.waitForSelector('.detail-progress-text', { timeout: 15000 }).then((e) => e.textContent(), () => 'no progress line');
    ok('Berachos has 125 amudim, not 133', /of 125 amudim/.test(seen), seen);
    await page.context().close();
  }
} finally {
  await b.close();
  srv.kill();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exitCode = fail ? 1 : 0;
