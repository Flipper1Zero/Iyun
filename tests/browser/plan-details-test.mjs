// a copied passage names the source of each english text in it, and the write page's "/" menu opens at the caret inside the window, run: node tests/browser/plan-details-test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const port = await freePort(),
  BASE = 'http://127.0.0.1:' + port;
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'plan-')) }, stdio: 'ignore' });
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let failed = 0;
const ok = (n, c, d = '') => {
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage();
  await page.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => (window.__copied.push(t), Promise.resolve()) } });
  });
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await page.waitForSelector('#colMain .w');
  // selects the first words of the gemara or of one comment, and presses a button of the menu that opens
  const copy = async (src, ci, button, count = 3) => {
    await page.evaluate(({ src, ci, count }) => {
      const words = [...document.querySelectorAll(src ? '.cw[data-src="' + src + '"][data-ci="' + ci + '"]' : '#colMain .w')].slice(0, count),
        r = document.createRange();
      r.setStartBefore(words[0]);
      r.setEndAfter(words[words.length - 1]);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      document.dispatchEvent(new Event('selectionchange'));
      words[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      window.__copied = [];
    }, { src, ci, count });
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.waitForFunction(() => window.__copied.length);
    return page.evaluate(() => window.__copied[0]);
  };
  const D = await page.evaluate(() => {
    const d = Object.values(window.IYUN_DAFS).find((x) => x.dafEn === 'Berakhot 2a' || /2a$/.test(x.id || '')) || Object.values(window.IYUN_DAFS)[0],
      shown = (src, i) => !!document.querySelector('.cw[data-src="' + src + '"][data-ci="' + i + '"]'),
      list = (src) => d[src].map((c, i) => ({ i, en: c.en, credit: c.enCredit })).filter((c) => c.en && c.credit && shown(src, c.i));
    return { gemara: d.translations[0].credit, comments: [...list('rashi').map((c) => ({ ...c, src: 'rashi' })), ...list('tosafot').map((c) => ({ ...c, src: 'tosafot' }))] };
  });
  const g = await copy('', 0, 'Copy both');
  ok('copied Gemara names its translation', !!D.gemara && g.includes('English: ' + D.gemara), g);
  const other = [...new Map(D.comments.filter((c) => c.credit !== D.gemara).map((c) => [c.credit, c])).values()];
  ok('there are comments by other translators to try', other.length >= 2, JSON.stringify(D.comments.map((c) => c.credit)));
  for (const c of other) {
    const t = await copy(c.src, c.i, 'Copy both');
    ok('a copied ' + c.src + ' names its own source (' + c.credit + '), not the Gemara’s', t.includes('English: ' + c.credit) && !t.includes(D.gemara), t.slice(-200));
  }
  // a whole comment, its repeated words included, from the band over the columns into the column
  const long = await page.evaluate(() => {
    const d = Object.values(window.IYUN_DAFS)[0];
    for (const src of ['rashi', 'tosafot'])
      for (let i = 0; i < d[src].length; i++) {
        const words = (d[src][i].dh + ' ' + (d[src][i].text || '')).split(/\s+/).filter(Boolean),
          nodes = [...document.querySelectorAll('.cw[data-src="' + src + '"][data-ci="' + i + '"]')];
        if (new Set(words).size < words.length && nodes.length === words.length && nodes[0].closest('#dafTop') && !nodes[nodes.length - 1].closest('#dafTop')) return { src, i, n: words.length, text: words.join(' ') };
      }
    return null;
  });
  ok('a comment that runs from the top lines into its column was found', !!long);
  if (long) {
    const t = await copy(long.src, long.i, 'Copy selection', long.n);
    ok('all of its words are copied, in order, and nothing of the other commentary', t.split('\n')[0] === long.text, t.slice(0, 300) + ' / ' + long.text.slice(0, 300));
  }
  ok('Hebrew alone claims no translation', !/English:/.test(await copy('', 0, 'Copy selection')));

  for (const [w, h] of [[1280, 800], [390, 800], [390, 420]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/write.html');
    const line = page.locator('.wr-text').last();
    await line.click();
    await page.keyboard.type('Before');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/');
    const at = await page.evaluate(() => {
      const m = document.getElementById('wrMenu').getBoundingClientRect(),
        t = document.activeElement.getBoundingClientRect(),
        c = getSelection().getRangeAt(0).getBoundingClientRect(),
        k = c.height ? c : t;
      return { top: m.top, bottom: m.bottom, left: m.left, right: m.right, cTop: k.top, cBottom: k.bottom, cLeft: k.left, w: document.documentElement.clientWidth, h: innerHeight };
    });
    const gap = Math.min(Math.abs(at.top - at.cBottom), Math.abs(at.cTop - at.bottom));
    ok(`the "/" menu is within 8 px of the caret at ${w}x${h}`, gap <= 8, JSON.stringify(at));
    ok(`and inside the window at ${w}x${h}`, at.top >= 0 && at.bottom <= at.h && at.left >= 0 && at.right <= at.w, JSON.stringify(at));
  }
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? failed + ' failed' : 'all passed');
process.exitCode = failed ? 1 : 0;
