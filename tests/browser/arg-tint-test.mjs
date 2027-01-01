// the phrases of the argument being read get a lighter tint than the phrase itself, only where a preset names the argument (optional arg on its ranges); with the argument map off nothing is tinted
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'argtint-'));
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
const URL = BASE + '/gemara.html?tractate=Berakhot&daf=2a';
const browser = await chromium.launch();
try {
  // first open 2a with no preset to learn how many words and the text hash, then serve a test preset (draft, never published) for the same text
  const probe = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  await probe.route('**/annotations/berakhot.json', (r) => r.fulfill({ status: 404, body: '' }));
  const p0 = await probe.newPage();
  await p0.goto(URL);
  await p0.waitForSelector('#colMain .w[data-key="g0"]', { timeout: 40000 });
  const info = await p0.evaluate(() => {
    const d = window.IYUN_DAFS.find((x) => x.dafEn === '2a');
    return { hash: window.IYUN_ANNOTATION.textHash(d), keys: window.IYUN_ANNOTATION.tokenKeys(d) };
  });
  await probe.close();
  const cats = ['statement', 'question', 'answer', 'attack', 'defense', 'proof'];
  const ranges = [];
  for (let i = 0, n = 0; i < info.keys.length; i += 6, n++)
    ranges.push({ cat: cats[n % cats.length], start: info.keys[i], end: info.keys[Math.min(i + 5, info.keys.length - 1)], arg: n < 4 ? 'a' : 'b' });
  const preset = { schema: 1, tractate: 'Berakhot', dapim: { '2a': { version: 1, status: 'draft', source: 'test preset', textHash: info.hash, ranges } } };
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  await ctx.route('**/annotations/berakhot.json', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(preset) }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL);
  await page.waitForSelector('#colMain .w[data-key="g0"]', { timeout: 40000 });
  await page.waitForTimeout(800);
  const state = () =>
    page.evaluate(() => ({
      active: [...document.querySelectorAll('#colMain .xl-active')].map((w) => w.dataset.key),
      arg: [...document.querySelectorAll('#colMain .xl-arg')].map((w) => w.dataset.key),
    }));
  ok('the test preset is loaded for 2a', await page.evaluate(() => !!(window.IYUN_DEFAULT_MARKS || {})['2a']));
  // read the first phrase, then the one after it: the strong highlight moves, the tint stays on the rest of the same argument
  let a = await state();
  ok('the strong highlight is on the phrase being read', a.active.length > 0, JSON.stringify(a.active));
  ok('the rest of the argument is tinted lighter', a.arg.length > 0, JSON.stringify(a.arg));
  ok('the phrase being read is not also tinted', a.active.every((k) => !a.arg.includes(k)));
  const inFirstArg = (keys) => keys.every((k) => info.keys.indexOf(k) < 24);
  ok('only words of the same argument are tinted', inFirstArg(a.arg), JSON.stringify(a.arg));
  const colors = await page.evaluate(() => {
    document.body.classList.remove('svt-off'); // the argument map starts off, and without it there is no line
    // the phrase has a fill and a bar under it, the rest of its argument a thinner line only, so both parts of the mark are compared
    const look = (w) => { const c = getComputedStyle(w); return [c.backgroundColor, c.boxShadow]; };
    return [look(document.querySelector('#colMain .w.xl-active')), look(document.querySelector('#colMain .w.xl-arg'))];
  });
  ok('the phrase being read has a fill and a bar', colors[0][0] !== 'rgba(0, 0, 0, 0)' && colors[0][1] !== 'none', JSON.stringify(colors[0]));
  ok('the rest of the argument has its own lighter line', colors[1][1] !== 'none' && colors[0][1] !== colors[1][1], JSON.stringify(colors));
  // go to a phrase in the other argument
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('ArrowRight').catch(() => {});
  }
  await page.click('#xlNext').catch(() => {});
  await page.waitForTimeout(300);
  const b = await state();
  ok('moving on keeps one strong highlight and no stale tint', b.active.length > 0 && b.active.every((k) => !b.arg.includes(k)));
  // argument map off: no tint
  const off = await page.evaluate(async () => { document.body.classList.add('svt-off'); await Promise.all(document.getAnimations().map((x) => x.finished.catch(() => 0))); const t = document.querySelector('#colMain .w.xl-arg'); const c = t && getComputedStyle(t); return t ? [c.backgroundColor, c.boxShadow] : ['none', 'none']; });
  ok('with the argument map off the tint is gone', (off[0] === 'none' || off[0] === 'rgba(0, 0, 0, 0)') && off[1] === 'none', off.join(' | '));
  ok('no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? failed + ' of ' + total + ' failed' : 'all ' + total + ' passed');
process.exit(failed ? 1 : 0);
