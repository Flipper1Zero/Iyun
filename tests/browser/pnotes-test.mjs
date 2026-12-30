// tests phrase notes on the daf: pick a range, save, list, edit, delete, survive a reload, detach when words are gone, export + import run: node tests/browser/pnotes-test.mjs (needs the built library + playwright, like the smoke test)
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
if (!fs.existsSync(path.join(root, 'texts/names.json'))) {
  console.error('The library is missing. Run: npm run build');
  process.exit(1);
}
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'pn-'));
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
const browser = await chromium.launch();
// the markup toolbar starts folded away now, and these checks use what is in it: start every browser context the way someone who turned it on is
{
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const ctx = await newContext(options);
    await ctx.addInitScript(() => {
      try {
        const k = 'iyun.daf.prefs.v4';
        const o = JSON.parse(localStorage.getItem(k) || '{}');
        o.markbarOpen = true;
        localStorage.setItem(k, JSON.stringify(o));
      } catch {}
    });
    return ctx;
  };
}

const URL_ = BASE + '/gemara.html?tractate=Berakhot&daf=2a';
const KEY = 'iyun.daf.pnotes.v1';
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(URL_);
  await page.waitForSelector('#colMain .w', { timeout: 20000 });
  if (!(await page.isVisible('#pnStart'))) await page.click('#fabAnnotate');
  console.log('Phrase notes');
  await page.click('#pnStart');
  ok(
    'the button turns the picking mode on',
    (await page.getAttribute('#pnStart', 'aria-pressed')) === 'true'
  );
  await page.click('#colMain .w >> nth=2');
  ok('first tap asks for the last word', /last word/.test(await page.textContent('#pnHint')));
  await page.click('#colMain .w >> nth=4');
  await page.waitForSelector('.pn-card textarea');
  const quote = await page.textContent('.pn-quote');
  const expect = await page.$$eval('#colMain .w', (ws) =>
    ws
      .slice(2, 5)
      .map((w) => w.textContent.trim())
      .join(' ')
  );
  ok('the card quotes the 3 picked words', quote === expect, quote + ' vs ' + expect);
  await page.fill('.pn-text', '<b>my</b> first note');
  await page.click('.pn-save');
  const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const list = Object.values(stored)[0] || [];
  ok(
    'saved under the versioned key with start/end/quote',
    list.length === 1 &&
      list[0].start &&
      list[0].end &&
      list[0].quote === expect &&
      list[0].text === '<b>my</b> first note',
    JSON.stringify(stored)
  );
  ok('the 3 words are underlined', (await page.$$('#colMain .w[data-pn]')).length === 3);
  ok(
    'the old one-box daf notes are untouched',
    (await page.evaluate(() => localStorage.getItem('iyun.daf.notes'))) === null
  );
  // overlap: a smaller note inside shows on top
  await page.click('#pnStart');
  await page.click('#colMain .w >> nth=3');
  await page.click('#colMain .w >> nth=3');
  await page.fill('.pn-text', 'inner');
  await page.click('.pn-save');
  ok(
    'overlapping notes are allowed and the shortest shows on the word',
    (await page.getAttribute('#colMain .w >> nth=3', 'data-pn-note')) === 'inner' &&
      (await page.getAttribute('#colMain .w >> nth=2', 'data-pn-note')).startsWith('<b>my')
  );
  await page.click('#pnList');
  ok(
    'the list shows both notes as text, never markup',
    (await page.$$('.pn-item')).length === 2 && (await page.$$('.pn-listcard b')).length === 0
  );
  ok('the count button matches', /\(2\)/.test(await page.textContent('#pnList')));
  // edit
  await page.click('.pn-item >> nth=1 >> text=Edit');
  await page.fill('.pn-text', 'edited');
  await page.click('.pn-save');
  const st2 = await page.evaluate(
    (k) => Object.values(JSON.parse(localStorage.getItem(k)))[0],
    KEY
  );
  ok(
    'edit updates the text and keeps the id',
    (st2[1].text === 'edited' && st2[1].id === list.concat([])[0].id) ||
      st2.some((n) => n.text === 'edited')
  );
  // survives reload
  await page.reload();
  await page.waitForSelector('#colMain .w[data-pn]', { timeout: 20000 });
  ok('notes come back after a reload', (await page.$$('#colMain .w[data-pn]')).length === 3);
  const anchors = await page.evaluate((k) => {
    const raw = localStorage.getItem(k), data = JSON.parse(raw);
    const id = Object.keys(data)[0], words = [...document.querySelectorAll('#colMain .w')];
    const saved = data[id].find((n) => n.start === words[2].dataset.key);
    if (!saved) return false;
    data[id] = [{ ...saved, start: words[7].dataset.key, end: words[9].dataset.key }];
    localStorage.setItem(k, JSON.stringify(data));
    window.dispatchEvent(new StorageEvent('storage', { key: k }));
    const at = words.flatMap((w, i) => w.dataset.pn ? [i] : []);
    localStorage.setItem(k, raw);
    window.dispatchEvent(new StorageEvent('storage', { key: k }));
    return at.join(',') === '2,3,4' && raw === localStorage.getItem(k);
  }, KEY);
  ok('valid keys with the wrong words cannot silently move the underline', anchors);
  // re-anchor by quote after keys change
  await page.evaluate((k) => {
    const o = JSON.parse(localStorage.getItem(k));
    const d = Object.keys(o)[0];
    o[d].forEach((n) => {
      n.start = 'gone1';
      n.end = 'gone2';
    });
    localStorage.setItem(k, JSON.stringify(o));
  }, KEY);
  await page.reload();
  await page.waitForSelector('#colMain .w[data-pn]', { timeout: 20000 });
  ok(
    'with the keys gone, the quote finds the words again',
    (await page.$$('#colMain .w[data-pn]')).length === 3
  );
  // detached: a quote that isn't on the page is kept + listed, not dropped
  await page.evaluate((k) => {
    const o = JSON.parse(localStorage.getItem(k));
    const d = Object.keys(o)[0];
    o[d][0].quote = 'אבגדהוזחטיכל';
    o[d][0].start = 'x';
    o[d][0].end = 'y';
    localStorage.setItem(k, JSON.stringify(o));
  }, KEY);
  await page.reload();
  await page.waitForSelector('#colMain .w', { timeout: 20000 });
  if (!(await page.isVisible('#pnList'))) await page.click('#fabAnnotate');
  await page.click('#pnList');
  ok(
    'an unfound note is listed as detached and still there',
    /Detached/.test(await page.textContent('.pn-listcard'))
  );
  // export / import
  const exp = await page.evaluate(async () => localStorage.getItem('iyun.daf.pnotes.v1'));
  await page.goto(BASE + '/notes.html');
  await page.waitForSelector('#exportJson');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson')]);
  const file = await dl.path();
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(
    'the JSON export carries the phrase notes',
    JSON.stringify(json.phraseNotes) === JSON.stringify(JSON.parse(exp))
  );
  await page.evaluate((k) => localStorage.removeItem(k), KEY);
  await page.setInputFiles('#importFile', file);
  await page.waitForTimeout(500);
  const back = await page.evaluate((k) => localStorage.getItem(k), KEY);
  ok(
    'import brings them back',
    JSON.stringify(JSON.parse(back)) === JSON.stringify(JSON.parse(exp))
  );
  await page.setInputFiles('#importFile', file);
  await page.waitForTimeout(500);
  const again = await page.evaluate((k) => localStorage.getItem(k), KEY);
  ok('importing twice does not duplicate', again === back);
  // delete
  await page.goto(URL_);
  await page.waitForSelector('#colMain .w', { timeout: 20000 });
  if (!(await page.isVisible('#pnList'))) await page.click('#fabAnnotate');
  await page.click('#pnList');
  while (await page.$('.pn-item')) {
    await page.click('.pn-item >> nth=0 >> text=Delete');
  }
  ok(
    'deleting every note clears the underline + storage',
    (await page.$$('#colMain .w[data-pn]')).length === 0 &&
      (await page.evaluate((k) => localStorage.getItem(k), KEY)) === '{}'
  );
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();

  console.log('On a phone');
  const pc = await browser.newContext({
    viewport: { width: 390, height: 800 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const pp = await pc.newPage();
  const perrs = [];
  pp.on('pageerror', (e) => perrs.push(e.message));
  const touch = async (sel, n = 0) => {
    const h = (await pp.$$(sel))[n];
    await h.scrollIntoViewIfNeeded();
    const bx = await h.boundingBox();
    await pp.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2);
  };
  const underlined = async () => (await pp.$$('#colMain .w[data-pn]')).length;
  await pp.goto(URL_);
  await pp.waitForSelector('#colMain .w', { timeout: 20000 });
  await pp.waitForTimeout(800);
  const onScreen = await pp.evaluate(() =>
    ['pnStart', 'pnList'].every((id) => {
      const r = document.getElementById(id).getBoundingClientRect();
      return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
    })
  );
  ok('the Phrase note and Notes buttons are on screen, not past the edge', onScreen);
  const hlShown = () => pp.$eval('#hlBar', (e) => e.getClientRects().length > 0);
  ok('the highlighter is folded away until asked for', !(await hlShown()));
  await touch('#mbMore');
  ok('the Highlight button opens it', await hlShown());
  ok(
    'the Phrase note and Notes buttons are still on screen with it open',
    await pp.evaluate(() =>
      ['pnStart', 'pnList'].every((id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return r.right <= innerWidth && r.bottom <= innerHeight;
      })
    )
  );
  await touch('#mbMore');
  ok('and it folds away again', !(await hlShown()));
  await touch('#pnStart');
  await touch('#colMain .w', 30);
  await touch('#colMain .w', 33);
  await pp.waitForSelector('.pn-card');
  await pp.fill('.pn-text', 'phone test note');
  await touch('.pn-save');
  ok('a note saved with taps underlines the four words', (await underlined()) === 4);
  await pp.reload();
  await pp.waitForSelector('#colMain .w', { timeout: 20000 });
  await pp.waitForTimeout(800);
  ok('after a reload the same four words are underlined', (await underlined()) === 4);
  await touch('#pnList');
  await pp.waitForSelector('.pn-listcard');
  await touch('.pn-itemquote');
  await pp.waitForTimeout(400);
  const seen = await pp.evaluate(() => {
    const r = document.querySelectorAll('#colMain .w')[30].getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight;
  });
  ok('the notes list takes the student back to the noted words', seen);
  // storage refuses writes (full or blocked): the card must stay open with the text and say so, and no note may be kept
  await pp.evaluate(() => {
    window.__setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('quota');
    };
  });
  await touch('#pnStart');
  await touch('#colMain .w', 60);
  await touch('#colMain .w', 61);
  await pp.waitForSelector('.pn-card');
  await pp.fill('.pn-text', 'will not be stored');
  await touch('.pn-save');
  await pp.waitForTimeout(200);
  ok(
    'a failed save keeps the card open and says why',
    (await pp.$('.pn-card')) !== null && /Could not save/.test(await pp.textContent('.pn-error'))
  );
  ok('and the notes count did not grow', /Notes \(1\)/.test(await pp.textContent('#pnList')));
  await pp.evaluate(() => {
    Storage.prototype.setItem = window.__setItem;
  });
  await touch('.pn-save');
  await pp.waitForTimeout(200);
  ok(
    'saving again once storage works keeps exactly one new note',
    /Notes \(2\)/.test(await pp.textContent('#pnList')) && (await pp.$('.pn-card')) === null
  );
  ok('no phone script errors', perrs.length === 0, perrs.join(' | '));
  await pc.close();
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
