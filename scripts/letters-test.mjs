// the rashi script page: "Test yourself" hides the table, shows the 22 rashi letters in a fresh random order each time,
// accepts a hebrew letter or a spelling of the name, and says which answers were right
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'letters-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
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
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + '/letters.html');
  // the answer key, read from the table before it is hidden: hebrew letter -> name
  const key = await page.$$eval('#letterTable tbody:first-of-type tr', (rows) => Object.fromEntries(rows.map((r) => [r.querySelector('.heb-print').textContent.trim(), r.querySelector('th').textContent.trim().toLowerCase()])));
  ok('the table has the 22 letters', Object.keys(key).length === 22);
  await page.click('#quizStart');
  ok('Test yourself hides the table with the print letters and names', !(await page.isVisible('#letterTable')) && (await page.isVisible('#letterQuiz')));
  const glyphs = () => page.$$eval('.quiz-glyph', (g) => g.map((x) => x.textContent));
  const first = await glyphs();
  ok('all 22 Rashi letters are there, once each', first.length === 22 && new Set(first).size === 22);
  ok('the letter names are not on the cards', !(await page.locator('.quiz-card').first().innerText()).match(/alef|bet|gimel/i));
  const orders = [first.join('')];
  for (let i = 0; i < 4; i++) {
    await page.click('button:has-text("Mix again")');
    orders.push((await glyphs()).join(''));
  }
  ok('every round is in a new order', new Set(orders).size === 5, orders.length + ' rounds, ' + new Set(orders).size + ' different');
  // answer: the first ten by name (with other spellings), the next six by hebrew letter, one wrong, the rest left empty
  const letters = await glyphs();
  const alt = { bet: 'beis', chet: 'het', qof: 'kuf', tav: 'sav', samekh: 'samech', tsadi: 'tzadi' };
  const inputs = page.locator('.quiz-card input');
  for (let i = 0; i < 10; i++) await inputs.nth(i).fill(alt[key[letters[i]]] || key[letters[i]]);
  for (let i = 10; i < 16; i++) await inputs.nth(i).fill(letters[i]);
  await inputs.nth(16).fill('zzz');
  await page.click('button:has-text("Check my answers")');
  const score = await page.textContent('.quiz-score');
  ok('the score counts what was right', /^16 of 22 right \(5 left empty\)/.test(score), score);
  ok('a wrong answer shows the right one', /Answer: /.test(await page.locator('.quiz-card').nth(16).innerText()));
  ok('right and wrong cards are marked', (await page.locator('.quiz-card.is-right').count()) === 16 && (await page.locator('.quiz-card.is-wrong').count()) === 6);
  await inputs.nth(0).fill('');
  await page.click('button:has-text("Mix again")');
  ok('Mix again clears the answers and the score', (await page.locator('.quiz-card.is-right, .quiz-card.is-wrong').count()) === 0 && (await page.inputValue('.quiz-card input')) === '' && (await page.textContent('.quiz-score')) === '');
  await page.fill('.quiz-card input >> nth=0', 'x');
  await page.keyboard.press('Enter');
  ok('Enter moves to the next letter', (await page.evaluate(() => document.activeElement === document.querySelectorAll('.quiz-card input')[1])));
  await page.click('button:has-text("Back to the table")');
  ok('Back to the table brings the table back', (await page.isVisible('#letterTable')) && !(await page.isVisible('#letterQuiz')));
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
