// the common gemara words game on glossary.html: ten words in a new random order each time, loose checking of what is typed, a way to count an answer as right, and nothing saved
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'glossquiz-'));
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
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/glossary.html');
  await page.waitForSelector('#glossQuizStart');
  ok('the list is shown first, with a Test yourself button', (await page.isVisible('#glossary')) && !(await page.isVisible('#glossQuiz')));
  await page.click('#glossQuizStart');
  ok('the game replaces the list', (await page.isVisible('#glossQuiz')) && !(await page.isVisible('#glossary')));
  const words = () => page.$$eval('.quiz-card .quiz-word', (l) => l.map((x) => x.textContent));
  const first = await words();
  ok('ten words are shown', first.length === 10 && new Set(first).size === 10, String(first.length));
  const orders = new Set([first.join('|')]);
  for (let i = 0; i < 4; i++) {
    await page.click('button:has-text("New words")');
    orders.add((await words()).join('|'));
  }
  ok('every round is a new random set', orders.size >= 4, String(orders.size));
  // answer from the glossary itself, in the loose ways a person would
  const meanings = await page.evaluate(() => Object.fromEntries(window.IYUN_GLOSSARY.ENTRIES.map((e) => [e.he, e.en])));
  const shown = await words();
  const inputs = page.locator('.quiz-card input');
  const plain = (en) => en.replace(/\s*\(.*?\)/g, '').replace(/[?.,]/g, '').trim();
  for (let i = 0; i < 6; i++) await inputs.nth(i).fill(plain(meanings[shown[i]]).toLowerCase().replace(/\bit is\b/, 'its'));
  await inputs.nth(6).fill('zebra');
  await page.click('button:has-text("Check my answers")');
  const score = await page.textContent('.quiz-score');
  ok('loose answers count as right and the rest do not', /^6 of 10 right \(3 left empty\)/.test(score), score);
  ok('a wrong answer shows the glossary wording', /Not quite\. Answer: /.test(await page.locator('.quiz-card').nth(6).innerText()));
  await page.locator('.quiz-card').nth(6).locator('button:has-text("I was right")').click();
  ok('I was right counts it and updates the score', /^7 of 10 right/.test(await page.textContent('.quiz-score')) && (await page.locator('.quiz-card.is-right').count()) === 7);
  await page.click('button:has-text("New words")');
  ok('new words clear the answers and the score', (await page.inputValue('.quiz-card input')) === '' && (await page.textContent('.quiz-score')) === '' && (await page.locator('.quiz-card.is-right, .quiz-card.is-wrong').count()) === 0);
  await page.click('button:has-text("Back to the list")');
  ok('back to the list brings the list back', (await page.isVisible('#glossary')) && !(await page.isVisible('#glossQuiz')));
  ok('nothing is stored by the game', (await page.evaluate(() => Object.keys(localStorage).filter((k) => /gloss|quiz/i.test(k)).length)) === 0);
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
