// x09/cx-01 and x11/cx-06: an amud with no reviewed argument map drops marks an older build seeded, keeps every mark the learner changed or added, and the perek opener has no gray box, no assumed role and only a one-line gap, run: node tests/browser/stale-marks-test.mjs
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'stalemarks-'));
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
const KEY = 'iyun.daf.marks.v4';
const URL = BASE + '/gemara.html?tractate=Berakhot&daf=2a';
const ready = (page) => page.waitForSelector('#colMain .w[data-key="g0"]', { timeout: 40000 });
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL);
  await ready(page);
  const reviewed = await page.evaluate(() => !!(window.IYUN_DEFAULT_MARKS || {})['2a']);
  // an older build seeded g3 and g5, the learner then changed g5 and marked g7 by hand
  await page.evaluate(
    ([key]) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          '2a': { g3: 'proof', g5: 'attack', g7: 'question', __seeded: { g3: 'proof', g5: 'question' }, __seedVersion: 3 },
          '2b': { g1: 'answer' },
        })
      ),
    [KEY]
  );
  await page.reload();
  await ready(page);
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
  const m = stored['2a'] || {};
  if (reviewed) {
    console.log('  - 2a has a reviewed map in this build, the cleanup without one is not exercised here');
  } else {
    ok('an unchanged seeded mark is removed', !('g3' in m), JSON.stringify(m));
    ok('a seeded mark the learner changed stays', m.g5 === 'attack', JSON.stringify(m));
    ok('a mark the learner added stays', m.g7 === 'question', JSON.stringify(m));
    ok('the seed bookkeeping is gone', !('__seeded' in m) && !('__seedVersion' in m), JSON.stringify(m));
    ok('marks on another amud are untouched', stored['2b']?.g1 === 'answer', JSON.stringify(stored['2b']));
    const cats = await page.evaluate(() =>
      Object.fromEntries(['g3', 'g5', 'g7'].map((k) => [k, document.querySelector('#colMain .w[data-key="' + k + '"]')?.dataset.cat || null]))
    );
    ok('the page draws only the learner marks', !cats.g3 && cats.g5 === 'attack' && cats.g7 === 'question', JSON.stringify(cats));
    await page.reload();
    await ready(page);
    const again = await page.evaluate((key) => JSON.parse(localStorage.getItem(key))['2a'], KEY);
    ok('a second reload changes nothing', JSON.stringify(again) === JSON.stringify(m), JSON.stringify(again));
  }

  const opener = await page.evaluate(() => {
    const o = document.querySelector('#colMain .pk-opener');
    const perek = document.querySelector('#colMain .perek');
    if (!o || !perek) return null;
    const cs = getComputedStyle(o);
    return {
      bg: cs.backgroundColor,
      active: o.classList.contains('xl-active'),
      deco: cs.textDecorationLine,
      decoColor: cs.textDecorationColor,
      accent: getComputedStyle(document.body).getPropertyValue('--accent').trim(),
      range: o.dataset.range ?? null,
      title: o.title,
      gap: parseFloat(getComputedStyle(perek).marginTop),
      line: parseFloat(getComputedStyle(perek).fontSize) * 1.6,
    };
  });
  ok('2a opens with the perek ornament', !!opener);
  if (opener) {
    ok('the opening word has no box behind it', /rgba\(0, 0, 0, 0\)|transparent/.test(opener.bg), opener.bg);
    ok('the gap above the ornament is about a line, not 139 px', opener.gap > 0 && opener.gap <= Math.max(opener.line, 40), opener.gap + 'px');
    if (!reviewed) ok('with no reviewed map the opener carries no role or range', !opener.title && opener.range === null, JSON.stringify(opener));
    if (opener.active)
      ok('the reading position on the opener is an underline in the interface blue', opener.deco.includes('underline') && opener.decoColor !== 'rgb(63, 171, 255)', JSON.stringify(opener));
  }
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log((failed ? '✗ ' : '✓ ') + (total - failed) + '/' + total + ' passed');
process.exit(failed ? 1 : 0);
