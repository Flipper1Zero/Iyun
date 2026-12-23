// study tool forms and messages: undo after deleting, a search with no result, which field is wrong, signed-out review links, an error that reads left to right, and a tour that does not cover its subject, run: node tests/browser/study-forms-test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
let failed = 0;
const ok = (n, c, d = '') => {
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || !d ? '' : ' → ' + d));
  if (!c) failed++;
};
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT, IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-forms-')) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const text = (s) => page.textContent(s);

  await page.goto(BASE + '/journal.html');
  for (const t of ['First thought', 'Second thought']) {
    await page.click('#jr-new');
    await page.fill('#jr-text', t);
    await page.click('#jr-form [type=submit]');
    await page.waitForFunction((t) => /Saved/.test(document.getElementById('jr-msg').textContent) && document.getElementById('jr-list').textContent.includes(t), t);
  }
  ok('two journal entries are saved', (await page.locator('#jr-list > li').count()) === 2);
  await page.fill('#jr-q', 'nothing like it');
  await page.waitForTimeout(400);
  ok('a journal search with no match says so', /No entry matches/.test(await text('#jr-summary')), await text('#jr-summary'));
  await page.fill('#jr-q', 'First');
  await page.waitForTimeout(400);
  ok('and one match is counted as one of two', /1 of 2/.test(await text('#jr-summary')), await text('#jr-summary'));
  await page.fill('#jr-q', '');
  await page.waitForTimeout(400);
  await page.locator('#jr-list button', { hasText: /./ }).first().click();
  const was = await page.inputValue('#jr-text');
  await page.click('#jr-delete');
  ok('deleting a journal entry removes it and offers undo', (await page.locator('#jr-list > li').count()) === 1 && (await page.locator('#jr-msg button').count()) === 1);
  await page.click('#jr-msg button');
  ok('undo brings it back as it was', (await page.locator('#jr-list > li').count()) === 2 && (await page.inputValue('#jr-text')) === was);

  await page.goto(BASE + '/bechina.html');
  await page.fill('#bc-name', 'Perek one');
  await page.click('#bc-form [type=submit]');
  ok('a test is saved', /1 test saved/.test(await text('#bc-summary')), await text('#bc-summary'));
  await page.click('#bc-delete');
  ok('deleting a test offers undo', /Perek one deleted/.test(await text('#bc-msg')) && /not added/.test(await text('#bc-summary')), await text('#bc-msg'));
  await page.locator('#bc-msg button').click();
  ok('undo brings the test back', /1 test saved/.test(await text('#bc-summary')) && (await page.inputValue('#bc-name')) === 'Perek one');

  // the form is laid out: fields apart from each other, wrapped buttons in line, hints readable, on a computer and a phone (V4-030)
  const size = page.viewportSize();
  for (const width of [1000, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const file of ['bechina', 'chiddush']) {
      await page.goto(BASE + '/' + file + '.html');
      await page.waitForSelector('.cd-answer');
      const bad = await page.evaluate(() => {
        const out = [];
        const box = (e) => e.getBoundingClientRect();
        for (const g of document.querySelectorAll('.cd-answer, fieldset, form > p')) {
          const kids = [...g.children].filter((e) => e.getClientRects().length && e.matches('input, select, textarea, .btn, .cd-answer'));
          for (let i = 1; i < kids.length; i++) {
            const a = box(kids[i - 1]), b = box(kids[i]);
            if (Math.max(b.left - a.right, b.top - a.bottom) < 6) out.push('touching: ' + (kids[i].id || kids[i].textContent.slice(0, 20) || kids[i].tagName));
          }
          if (kids.length > 1 && kids.every((e) => e.matches('.btn')))
            for (const k of kids) if (box(k).top > box(kids[0]).bottom && box(k).left < box(kids[0]).right && Math.abs(box(k).left - box(kids[0]).left) > 1) out.push('shifted: ' + k.textContent);
        }
        const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
        for (const e of document.querySelectorAll('.cd-answer [placeholder]')) {
          let n = e;
          while (n && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(n).backgroundColor)) n = n.parentElement;
          const l = [lum(getComputedStyle(e, '::placeholder').color), lum(n ? getComputedStyle(n).backgroundColor : 'rgb(255,255,255)')].sort((x, y) => y - x);
          if ((l[0] + 0.05) / (l[1] + 0.05) < 4.5) out.push('faint hint: ' + e.placeholder);
        }
        if (document.documentElement.scrollWidth > innerWidth) out.push('wider than the page');
        return out;
      });
      ok(file + ' form is laid out at ' + width, !bad.length, bad.join(', '));
    }
  }
  await page.setViewportSize(size);

  await page.goto(BASE + '/plans.html');
  await page.fill('#pl-from', '999a');
  await page.click('#pl-form [type=submit]');
  ok('a start past the end says where the tractate ends', /ends at \d+[ab]/.test(await text('#pl-error')) && (await page.getAttribute('#pl-from', 'aria-invalid')) === 'true', await text('#pl-error'));
  await page.fill('#pl-from', 'two');
  await page.click('#pl-form [type=submit]');
  ok('a start that is no daf shows the form it takes', /15b/.test(await text('#pl-error')), await text('#pl-error'));
  await page.fill('#pl-from', '2a');
  await page.click('#pl-form [type=submit]');
  ok('a good plan clears the error', !(await text('#pl-error')) && !(await page.getAttribute('#pl-from', 'aria-invalid')) && (await page.locator('#pl-list > li').count()) === 1);
  const before = await page.evaluate(() => localStorage.getItem(window.IYUN_PLANS.KEY));
  await page.getByRole('button', { name: /^Remove plan/ }).click();
  ok('removing a plan offers undo', /Plan removed/.test(await text('#pl-undo')) && (await page.locator('#pl-list > li').count()) === 0);
  await page.click('#pl-undo button');
  ok('undo puts the same plan back', (await page.evaluate(() => localStorage.getItem(window.IYUN_PLANS.KEY))) === before && (await page.locator('#pl-list > li').count()) === 1);

  await page.goto(BASE + '/review.html?tractate=Berakhot&daf=2a#dr-h');
  await page.waitForFunction(() => /Berakhot 2a/.test(document.getElementById('gate-h').textContent)).catch(() => {});
  const gate = await page.evaluate(() => {
    const r = document.getElementById('reviewGate').getBoundingClientRect();
    return { t: document.getElementById('gate-h').textContent, seen: r.top >= 0 && r.bottom <= innerHeight };
  });
  ok('a review link opened signed out says to sign in, on screen', /Sign in to review Berakhot 2a/.test(gate.t) && gate.seen, JSON.stringify(gate));

  await page.route('**/texts/**', (r) => r.abort());
  await page.goto(BASE + '/book.html?name=Genesis&category=Tanach&ref=1');
  await page.waitForFunction(() => /unavailable/.test(document.getElementById('bookTitle').textContent));
  ok('a message in place of a text reads left to right', await page.$eval('#bookText', (n) => n.dir === 'ltr' && n.lang === 'en'));
  await page.unroute('**/texts/**');

  for (const [w, h] of [[1280, 800], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/index.html?tour=1');
    await page.waitForSelector('#iyunTour');
    const covered = [];
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => {
        const t = document.querySelector('.tour-highlight'),
          p = document.getElementById('iyunTour').getBoundingClientRect();
        const next = document.querySelector('.tour-next').textContent,
          inside = p.top >= 0 && p.left >= 0 && p.right <= innerWidth && p.bottom <= innerHeight;
        if (!t) return { next, inside, part: 0 };
        const b = t.getBoundingClientRect(),
          x = Math.max(0, Math.min(p.right, b.right) - Math.max(p.left, b.left)) * Math.max(0, Math.min(p.bottom, b.bottom) - Math.max(p.top, b.top));
        return { next, inside, part: x / (b.width * b.height || 1), h: document.querySelector('#iyunTour h2').textContent };
      });
      if (r.part > 0.34 || !r.inside) covered.push(JSON.stringify(r));
      if (r.next !== 'Next') break;
      await page.click('.tour-next');
    }
    ok(`the tour does not cover what it points at, ${w}x${h}`, !covered.length, covered.join(' '));
  }
  ok('no script errors', !errors.length, errors.join(' / '));
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? failed + ' failed' : 'all passed');
process.exitCode = failed ? 1 : 0;
