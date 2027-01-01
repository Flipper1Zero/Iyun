// the labelled unreviewed channel on a built site: drafts reach the reader, say they are unreviewed, and the map, categories and phrase translation work on them; run (needs a built dist): node tests/browser/unreviewed-channel-test.mjs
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'unrev-'));
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data, IYUN_SERVE_DIST: '1' },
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
  if (c) console.log('  ✓ ' + n);
  else {
    failed++;
    console.log('  ✗ ' + n + (d ? ' :: ' + d : ''));
  }
};
const browser = await chromium.launch();
try {
  const published = await (await fetch(BASE + '/annotations/unreviewed/published.json')).json();
  ok('the built site lists its unreviewed tractate files', published.channel === 'unreviewed' && published.tractates.length > 0, JSON.stringify(published).slice(0, 80));
  const reviewed = await (await fetch(BASE + '/annotations/published.json')).json();
  ok('the reviewed list stays empty while nothing is signed off', reviewed.tractates.length === 0, JSON.stringify(reviewed));
  for (const [tr, daf, slugHint] of [['Berakhot', '2a', 'berakhot'], ['Shabbat', '3a', 'shabbat'], ['Sukkah', '5a', 'sukkah']]) {
    const label = tr + ' ' + daf;
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = [],
      asked = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (r) => {
      if (/\/annotations\/.+\.json/.test(r.url())) asked.push(new URL(r.url()).pathname);
    });
    await page.goto(BASE + '/gemara.html?tractate=' + tr + '&daf=' + daf);
    await page.waitForSelector('#colMain .w[data-key="g0"]', { timeout: 40000 });
    await page.waitForTimeout(800);
    const info = await page.evaluate((d) => {
      const m = (window.IYUN_DEFAULT_MARKS || {})[window.IYUN_DAF_ID];
      return { id: window.IYUN_DAF_ID, status: (window.IYUN_ANNOTATION_STATUS || {})[window.IYUN_DAF_ID], ranges: m ? m.ranges.length : 0, reviewer: m && m.reviewer };
    }, daf);
    ok(label + ': the draft ranges reach the reader', info.ranges > 0, JSON.stringify(info));
    ok(label + ': the record is a draft with no reviewer', info.status === 'draft' && !info.reviewer, JSON.stringify(info));
    ok(label + ': only the unreviewed file is requested, never a reviewed one', asked.some((u) => u.includes('/annotations/unreviewed/' + slugHint)) && !asked.some((u) => /\/annotations\/(berakhot|shabbat|sukkah)[^/]*\.json$/.test(u)), asked.join(' '));
    const chip = await page.evaluate(() => [...document.querySelectorAll('.review-chip')].map((c) => (c.textContent || '').trim()).filter(Boolean));
    // the owner asked for no draft or review sign in the reader (jan 1)
    ok(label + ': no badge says the daf is a draft', chip.length === 0, JSON.stringify(chip));
    // a new reader starts with the map off, switching it on shows the role colours, off removes them
    ok(label + ': the map starts off', (await page.getAttribute('#fabAnnotate', 'aria-pressed')) === 'false');
    const coloured = () => page.$$eval('#colMain .w[data-cat]', (ws) => ws.filter((w) => (w.classList.contains('xl-active') ? !document.body.classList.contains('svt-off') && w.hasAttribute('data-cat-active') : !/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(w).backgroundColor)) || getComputedStyle(w).textDecorationLine !== 'none').length);
    ok(label + ': off shows no role colour', (await coloured()) === 0, String(await coloured()));
    await page.click('#fabAnnotate');
    await page.waitForTimeout(500);
    ok(label + ': on shows the role colours', (await coloured()) > 0, String(await coloured()));
    // the mode group and the six categories
    const modes = await page.$$eval('#mbModes [role=radio]', (bs) => bs.map((b) => b.dataset.mode));
    ok(label + ': the reading modes are there', modes.length >= 2, JSON.stringify(modes));
    const cats = await page.evaluate(() => [...new Set([...document.querySelectorAll('#colMain .w[data-cat]')].map((w) => w.dataset.cat))]);
    ok(label + ': categories come from the six roles only', cats.length > 0 && cats.every((c) => ['statement', 'proof', 'attack', 'defense', 'question', 'answer'].includes(c)), JSON.stringify(cats));
    // phrase-by-phrase translation: the strip shows the line with no draft label, next moves it
    const first = await page.evaluate(() => (document.getElementById('xlText') || {}).textContent || '');
    ok(label + ': the translation strip shows a line', first.trim().length > 0, JSON.stringify(first));
    ok(label + ': and carries no draft label', !/draft|not reviewed/i.test(await page.evaluate(() => (document.getElementById('xlation') || {}).textContent || '')));
    const before = await page.evaluate(() => [...document.querySelectorAll('#colMain .xl-active')].map((w) => w.dataset.key).join(','));
    await page.click('#xlNext');
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => [...document.querySelectorAll('#colMain .xl-active')].map((w) => w.dataset.key).join(','));
    ok(label + ': next moves the highlighted phrase', before !== after && after.length > 0, before + ' -> ' + after);
    await page.click('#fabAnnotate');
    await page.waitForTimeout(300);
    ok(label + ': switching the map off again removes the role colour', (await coloured()) === 0, String(await coloured()));
    ok(label + ': no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // a tractate the channel does not list is never asked for
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const missing = [];
  page.on('response', (r) => {
    if (/\/annotations\/unreviewed\//.test(r.url()) && r.status() === 404) missing.push(r.url());
  });
  await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=3a');
  await page.waitForSelector('#colMain .w[data-key="g0"]', { timeout: 40000 });
  ok('no failed request for an unreviewed file', missing.length === 0, missing.join(' '));
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? '\n' + failed + ' of ' + total + ' failed' : '\nall ' + total + ' passed');
process.exit(failed ? 1 : 0);
