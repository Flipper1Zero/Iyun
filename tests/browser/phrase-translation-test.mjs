// phrase-by-phrase translation (assignment part H section 23): a click picks the phrase, the exact Hebrew range is lit, only that phrase's translation shows with its attribution, next and previous and the arrow keys move, the phrase survives a reload, a comment with no open translation says so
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'phrase-'));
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
const browser = await chromium.launch();
try {
  for (const [tractate, daf] of [['Berakhot', '3a'], ['Shabbat', '3a'], ['Sukkah', '5a']]) {
    const label = tractate + ' ' + daf + ': ';
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const url = BASE + '/gemara.html?tractate=' + encodeURIComponent(tractate) + '&daf=' + daf;
    await page.goto(url);
    await page.waitForSelector('#colMain .w[data-key]', { timeout: 40000 });
    await page.waitForTimeout(900);
    const segs = await page.evaluate((DAF) => {
      const d = window.IYUN_DAFS.find((x) => x.dafEn === DAF);
      return d ? d.translations.map((t) => ({ en: t.en, credit: t.credit || '', range: t._range || null })) : null;
    }, daf);
    ok(label + 'the daf has phrase translations', !!segs && segs.length > 3, String(segs && segs.length));
    ok(label + 'phrases are meaningful stretches, not a split at every comma', !!segs && segs.some((s) => s.en) && segs.filter((s) => s.en).every((s) => s.en.length > 8) );
    // click a Hebrew word in the middle of the daf
    const words = await page.$$('#colMain .w[data-key]');
    const target = words[Math.floor(words.length / 2)];
    const key = await target.getAttribute('data-key');
    await target.click();
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({
      active: [...document.querySelectorAll('#colMain .xl-active')].map((w) => w.dataset.key),
      strip: document.getElementById('xlText') ? document.getElementById('xlText').innerText : '',
      phrase: new URL(location.href).searchParams.get('phrase'),
    }));
    ok(label + 'a click lights a phrase that holds the clicked word', after.active.includes(key) && after.active.length >= 1 && after.active.length < words.length / 3, after.active.length + ' words lit');
    ok(label + 'the lit words are one unbroken stretch', (() => { const idx = after.active.map((k) => +k.slice(1)); return idx.every((n, i) => i === 0 || n === idx[i - 1] + 1); })());
    ok(label + 'the strip shows one translation, not the whole daf', after.strip.length > 5 && after.strip.length < 900, String(after.strip.length));
    ok(label + 'the phrase number goes in the address', !!after.phrase, String(after.phrase));
    const attribution = await page.evaluate(() => /Davidson|Sefaria|translation|Translation|edition|Edition|CC/.test(document.getElementById('xlation') ? document.getElementById('xlation').innerText : ''));
    ok(label + 'the translation names where it comes from', attribution);
    // next, previous, arrow keys
    const first = after.strip;
    await page.click('#xlNext'); await page.waitForTimeout(250);
    const second = await page.evaluate(() => document.getElementById('xlText').innerText);
    ok(label + 'next moves to a different phrase', second !== first);
    await page.click('#xlPrev'); await page.waitForTimeout(250);
    ok(label + 'previous comes back to the same phrase', (await page.evaluate(() => document.getElementById('xlText').innerText)) === first);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(250);
    ok(label + 'the right arrow key moves on', (await page.evaluate(() => document.getElementById('xlText').innerText)) === second);
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(250);
    ok(label + 'the left arrow key moves back', (await page.evaluate(() => document.getElementById('xlText').innerText)) === first);
    // reload restores the phrase
    await page.reload();
    await page.waitForSelector('#colMain .w[data-key]', { timeout: 40000 });
    await page.waitForTimeout(1200);
    const restored = await page.evaluate(() => ({ strip: document.getElementById('xlText').innerText, active: [...document.querySelectorAll('#colMain .xl-active')].map((w) => w.dataset.key) }));
    ok(label + 'the phrase is restored on reload', restored.strip === first && restored.active.join() === after.active.join(), restored.active.join() + ' vs ' + after.active.join());
    ok(label + 'no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // a comment with no open translation says so instead of showing nothing or another comment's text
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=3a');
  await page.waitForSelector('#colRashi .cw, #colMain .w', { timeout: 40000 });
  await page.waitForTimeout(900);
  const noEn = await page.evaluate(() => {
    const d = window.IYUN_DAFS.find((x) => x.dafEn === '3a');
    const i = (d.rashi || []).findIndex((c) => !c.en);
    return i;
  });
  const drawn = noEn >= 0 && (await page.$('[data-src="rashi"][data-ci="' + noEn + '"]'));
  if (drawn) {
    await drawn.click();
    await page.waitForTimeout(400);
    const txt = await page.evaluate(() => document.getElementById('xlation').innerText);
    ok('a Rashi comment with no open translation says so', /No open translation/i.test(txt), txt.slice(0, 120));
  } else console.log('  (every Rashi comment on Shabbat 3a has an English translation, the unavailable state is not reachable here)');
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? failed + ' of ' + total + ' failed' : 'all ' + total + ' passed');
process.exit(failed ? 1 : 0);
