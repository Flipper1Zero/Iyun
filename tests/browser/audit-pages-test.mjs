// audit faults on the home page, the verb page and the book reader (V4-001, V4-027, V4-053, V4-116), run: node tests/browser/audit-pages-test.mjs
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
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'audit-pages-')) },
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
const b = await chromium.launch();
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/index.html');
  const card = await page.evaluate(() => {
    const x = (s) => document.querySelector('.daf-page ' + s).getBoundingClientRect().left;
    return { ras: x('[data-part=ras1]'), gem: x('.daf-gem'), tos: x('[data-part=tos1]'), ras2: x('[data-part=ras2]'), tos2: x('[data-part=tos2]') };
  });
  ok('the home card of 2a has Rashi on the right and Tosafos on the left, as printed', card.ras > card.gem && card.gem > card.tos && card.ras2 > card.tos2, JSON.stringify(card));

  await page.goto(BASE + '/verbs.html');
  await page.waitForSelector('.drill-choice');
  const verb = () => page.evaluate(() => {
    const v = document.querySelector('.drill-verse'),
      r = v.getBoundingClientRect(),
      m = v.querySelector('mark').getBoundingClientRect();
    return { size: parseFloat(getComputedStyle(v).fontSize), body: parseFloat(getComputedStyle(document.querySelector('.page-main p')).fontSize), mid: Math.abs((r.left + r.right) / 2 - (document.querySelector('.drill-choices').getBoundingClientRect().left + 420)), mark: m.width > 0 };
  });
  const v = await verb();
  ok('the pasuk is at least twice the size of the text', v.size >= v.body * 1.9, JSON.stringify(v));
  const names = await page.$$eval('.drill-choice', (l) => l.map((e) => e.textContent));
  ok('the binyanim have the names taught in yeshivos, with the grammar name beside them', names.every((n) => /^(piel|pual|(kal \(qal|nifal \(niphal|hifil \(hiphil|hufal \(hophal|hispael \(hithpael)\))$/.test(n)), names.join());
  ok('the pasuk is named as the rest of the site names it', /^Bereishis \d+:\d+$/.test(await page.locator('#drill .muted').first().textContent()));
  await page.locator('.drill-choice').first().click();
  const read = await page.$$eval('.drill-choice', (l) => l.map((e) => {
    const c = getComputedStyle(e);
    return { off: e.disabled, op: c.opacity, right: e.classList.contains('drill-right') };
  }));
  ok('answered choices stay readable, one marked right', read.every((r) => r.off && r.op === '1') && read.filter((r) => r.right).length === 1, JSON.stringify(read));
  await page.selectOption('#drill-mode', 'form');
  ok('forms too', (await page.$$eval('.drill-choice', (l) => l.map((e) => e.textContent))).every((n) => /^(avar|asid|vav hahipuch|tzivui|beinoni|makor) \(\w+\)$/.test(n)));

  const labels = async (url, sel) => {
    await page.goto(BASE + url);
    return page.$$eval(sel + ' option', (l) => l.map((o) => o.textContent.trim()).join());
  };
  ok('the daf reader names its themes Day, Sepia, Night and the book reader Light, Sepia, Night', (await labels('/gemara.html?tractate=Berakhot&daf=2a', '#theme')) === 'Day,Sepia,Night' && (await labels('/book.html?name=Bereishit&category=Tanach&ref=1', '#theme')) === 'Light,Sepia,Night');
  await page.goto(BASE + '/index.html#appearance');
  await page.waitForSelector('#setTheme', { state: 'attached' });
  ok('and the site panel uses the same names', (await page.$$eval('#setTheme option', (l) => l.map((o) => o.textContent).join())) === 'Blue,Sepia,Light,Night');

  for (const width of [1160, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
    await page.waitForSelector('.bk-row, .verse');
    ok(width + ': the book opens on the text, the panel closed', !(await page.locator('#controls').isVisible()) && (await page.getAttribute('#settingsToggle', 'aria-expanded')) === 'false');
    const wide = await page.locator('.book-page').evaluate((e) => e.getBoundingClientRect().width);
    await page.click('#settingsToggle');
    const o = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const c = document.getElementById('controls');
      const strip = r('.translation-strip'), tools = r('.reader-tools #appsToggle');
      return {
        page: r('.book-page').width, panel: r('#controls').left, sideways: c.scrollWidth - c.clientWidth,
        strip: strip.right, actions: tools.right, gap: strip.top - tools.bottom,
        visible: tools.width > 0 && tools.height > 0 && strip.width > 0 && strip.height > 0,
      };
    });
    ok(width + ': the text had the free width, up to the width of the page', wide > o.page || wide === 1080, wide + ' ' + o.page);
    ok(width + ': the toolbar and translation strip stay apart and clear of the panel',
      o.visible && o.gap >= 0 && Math.max(o.strip, o.actions) <= o.panel && o.sideways <= 0, JSON.stringify(o));
  }
  // the chapter list and the strip under the text do not share a place, with the panel closed or open
  for (const width of [820, 1024, 1200, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanach&ref=1');
    await page.waitForSelector('.bk-row, .verse');
    const covered = () =>
      page.evaluate(() => {
        const list = document.querySelector('.sections');
        list.scrollTop = list.scrollHeight;
        const strip = document.querySelector('.translation-strip').getBoundingClientRect(),
          links = [...list.querySelectorAll('a')].filter((a) => {
            const r = a.getBoundingClientRect(),
              at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return r.bottom <= innerHeight && r.top >= 60 && at && !a.contains(at);
          });
        return { covered: links.map((a) => a.textContent), all: list.querySelectorAll('a').length, wide: Math.round(strip.width) };
      });
    const closed = await covered();
    ok(width + ': every chapter in the list can be reached', closed.all >= 50 && !closed.covered.length && closed.wide > 400, JSON.stringify(closed));
    if (width < 1151) continue; // there the panel lies over the page
    await page.click('#settingsToggle');
    const open = await covered();
    ok(width + ': also with the panel open', !open.covered.length && open.wide > 400, JSON.stringify(open));
  }
} finally {
  await b.close();
  srv.kill();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exitCode = fail ? 1 : 0;
