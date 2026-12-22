// reopening a book goes back to where the reader was, per book and per tractate, and a link to a spot always wins; run: node tests/browser/reader-place-test.mjs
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'readerplace-'));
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
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : ''));
};
const browser = await chromium.launch();
const errors = [];
const BOOK = '/book.html?category=Tanach&group=Torah&name=';
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 850 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  const open = async (url) => {
    await p.goto(BASE + url);
    await p.waitForSelector(url.includes('gemara') ? '#colMain .w' : '.bk-he .word');
    await p.waitForTimeout(1200);
  };
  const ref = () => p.textContent('#reference');
  const lit = () => p.evaluate(() => document.querySelector('.bk-he .word.selected')?.dataset.segment);
  const daf = () => p.evaluate(() => window.IYUN_DAF_NOW().daf);
  const phrase = () => p.evaluate(() => window.IYUN_READER.segment());

  await open(BOOK + 'Bereishit&ref=3&seg=8');
  await open(BOOK + 'Shemot&ref=5');
  await open(BOOK + 'Bereishit');
  ok('a book reopens at its chapter', /3$/.test(await ref()), await ref());
  ok('and at its line', (await lit()) === '7', String(await lit()));
  await open(BOOK + 'Shemot');
  ok('each book keeps its own place', /5$/.test(await ref()), await ref());
  await open(BOOK + 'Bereishit&ref=2');
  ok('a ref link wins', /2$/.test(await ref()), await ref());
  ok('without the old line', (await lit()) === undefined, String(await lit()));
  await open(BOOK + 'Bereishit&ref=4&seg=3');
  ok('a seg link wins', /4$/.test(await ref()) && (await lit()) === '2', (await ref()) + ' ' + (await lit()));

  // scrolled well down a chapter, without choosing a line
  await open(BOOK + 'Devarim&ref=1');
  await p.mouse.move(700, 500);
  await p.mouse.wheel(0, 1400);
  await p.waitForTimeout(900);
  const y = await p.evaluate(() => scrollY);
  await open(BOOK + 'Devarim');
  const y2 = await p.evaluate(() => scrollY);
  ok('the scroll position in a chapter comes back', y > 500 && Math.abs(y2 - y) < 150, y + ' -> ' + y2);

  await open(BOOK + 'Shemot');
  await p.locator('#translation').evaluate((n) => n.click());
  const shown = await p.isChecked('#translation');
  await p.waitForTimeout(800);
  await open(BOOK + 'Shemot');
  ok('the translation choice comes back with the book', (await p.isChecked('#translation')) === shown, String(shown));

  await open('/gemara.html?tractate=Berakhot&daf=5a');
  await p.evaluate(() => window.IYUN_READER.goSegment(4));
  await p.click('#xlNext');
  await p.waitForTimeout(800);
  const x = await phrase();
  await open('/gemara.html?tractate=Shabbat&daf=7b');
  await open('/gemara.html?tractate=Berakhot');
  ok('a tractate reopens at its daf', (await daf()) === '5a', await daf());
  ok('and at its phrase', x > 0 && (await phrase()) === x, x + ' -> ' + (await phrase()));
  await open('/gemara.html?tractate=Shabbat');
  ok('each tractate keeps its own place', (await daf()) === '7b', await daf());
  await open('/gemara.html?tractate=Berakhot&daf=3a');
  ok('a daf link wins', (await daf()) === '3a' && (await phrase()) === 0, (await daf()) + ' ' + (await phrase()));
  ok('the places are not in a synced key', await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('reader.place.v1.'))));
  ok('no script errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(total - failed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
