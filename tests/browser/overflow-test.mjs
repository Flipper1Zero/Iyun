// every main page at 320, 390 and 768 px wide: no sideways page scroll, no script or console errors, no 4xx or 5xx, run: node tests/browser/overflow-test.mjs (needs the built library and playwright)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  if (!condition) console.log('  ✗ ' + name + (detail ? '  → ' + detail : ''));
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'overflow-'));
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
const PAGES = [
  'index.html',
  'gemara.html?tractate=Berakhot&daf=46a',
  'gemara.html?tractate=Shabbat&daf=10b',
  'book.html?name=Bereishit&category=Tanach&group=Torah&ref=1',
  'book.html?name=Brachot&category=Mishnah&group=Zeraim&ref=1',
  'book.html?name=Brachot&category=Talmud%20Yerushalmi&group=Zeraim&ref=1',
  'book.html?name=Siddur%20Ashkenaz&category=Tefilla',
  'limud-yomi.html',
  'review.html',
  'review.html?tractate=Berakhot&daf=46a',
  'compare.html',
  'notes.html',
  'write.html',
  'markup.html',
  'sheet.html',
  'chavruta.html',
  'about.html',
  'contact.html',
  'letters.html',
  'glossary.html',
  'verbs.html',
  'sets.html',
  'chazarah.html',
  'wordlab.html',
  'plans.html',
  'chiddush.html',
  'board.html',
  'bechina.html',
  'tehillim.html',
  'flowchart.html',
  'tools.html',
  'journal.html',
  'selftest.html',
  'worksheet.html',
  'lesson.html',
  'present.html',
  'refcheck.html',
  'privacy.html',
  'terms.html',
];
const browser = await chromium.launch();
try {
  for (const [w, h, lang] of [
    [320, 640],
    [390, 800],
    [768, 1024],
    // right to left, something parked off the left edge makes the page scroll
    [390, 800, 'he'],
    [1280, 800, 'he'],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      isMobile: w < 600,
      hasTouch: w < 600,
      serviceWorkers: 'block',
    });
    if (lang) await ctx.addInitScript((l) => localStorage.setItem('iyun.ui.lang', l), lang);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 80));
    });
    for (const u of PAGES) {
      errs.length = 0;
      const res = await page.goto(BASE + '/' + u).catch(() => null);
      await page.waitForTimeout(700);
      const o = await page.evaluate(() => ({
        extra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      ok(
        w + 'px ' + (lang ? lang + ' ' : '') + u + ' loads cleanly and does not scroll sideways',
        res && res.status() < 400 && o.extra <= 1 && errs.length === 0,
        'status ' +
          (res && res.status()) +
          ', ' +
          o.extra +
          'px extra, ' +
          errs.slice(0, 2).join(' | ')
      );
    }
    await ctx.close();
  }
  // printing a daf, only the page itself, no toolbars or floating buttons, and it fits the paper width (also at 794 px, a real a4 page, where the phone layout kicks in and its prev and next arrows used to print over the text)
  for (const printWidth of [1000, 794]) {
    const ctx = await browser.newContext({
      viewport: { width: printWidth, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=46a');
    await page.waitForSelector('#colMain .w');
    await page.emulateMedia({ media: 'print' });
    const pr = await page.evaluate(() => {
      const shown = (sel) =>
        [...document.querySelectorAll(sel)].filter((e) => {
          const r = e.getBoundingClientRect();
          return getComputedStyle(e).display !== 'none' && r.width > 0 && r.height > 0;
        }).length;
      const daf = document.querySelector('.daf').getBoundingClientRect();
      return {
        floating: shown(
          '.markbar,.xlation,.page-rail,.chipus-fab,.fab-apps,.quick-toggle,#mobilePrev,#mobileNext,.pane-tabs,.mobile-amud'
        ),
        words: shown('.w'),
        width: Math.round(daf.width),
      };
    });
    ok(
      'a printed daf has no toolbars or floating buttons and fits a letter page (' +
        printWidth +
        ' px)',
      pr.floating === 0 && pr.words > 100 && pr.width <= 720 + (printWidth < 800 ? 80 : 0),
      JSON.stringify(pr)
    );
    await ctx.close();
  }
  // printing the info pages, sheets and the group page: dark text on white, no navigation or buttons
  for (const url of ['about.html', 'sheet.html', 'privacy.html', 'chavruta.html']) {
    const ctx = await browser.newContext({
      viewport: { width: 794, height: 1000 },
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/' + url);
    await page.waitForTimeout(500);
    await page.emulateMedia({ media: 'print' });
    const r = await page.evaluate(() => {
      const shown = (sel) =>
        [...document.querySelectorAll(sel)].filter(
          (e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0
        ).length;
      const h = document.querySelector('main h1, main h2, h1');
      const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number);
      const text = rgb(getComputedStyle(h).color),
        bg = rgb(getComputedStyle(document.body).backgroundColor);
      return {
        nav: shown('.page-head, .page-foot'),
        buttons: shown('main button, main .btn'),
        textDark: Math.max(...text) < 80,
        bgLight: Math.min(...bg) > 230,
      };
    });
    ok(
      'printing ' + url + ' gives dark text on white with no navigation or buttons',
      r.nav === 0 && r.buttons === 0 && r.textDark && r.bgLight,
      JSON.stringify(r)
    );
    await ctx.close();
  }
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? failed + ' failed of ' + total : 'All ' + total + ' checks passed');
process.exit(failed ? 1 : 0);
