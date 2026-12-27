// the real draft corpus, read the way a reviewer reads it: every sampled daf loads its draft map (never as reviewed), the argument being read is tinted lighter than the phrase itself, moving on follows, the map off removes the colour and keeps the position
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'corpus-'));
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
const DAFS = [['Berakhot', '2a'], ['Berakhot', '10b'], ['Shabbat', '3a'], ['Chagigah', '8b'], ['Bava Kamma', '20a'], ['Menachot', '40a']];
const browser = await chromium.launch();
try {
  for (const [tractate, daf] of DAFS) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '/gemara.html?tractate=' + encodeURIComponent(tractate) + '&daf=' + daf);
    await page.waitForSelector('#colMain .w[data-key]', { timeout: 40000 });
    await page.waitForTimeout(900);
    const label = tractate + ' ' + daf + ': ';
    const info = await page.evaluate((daf) => {
      const marks = window.IYUN_DEFAULT_MARKS || {};
      const m = marks[Object.keys(marks).find((k) => k === daf || k.endsWith(':' + daf))];
      return m && { status: m.status, ranges: m.ranges.length, withArg: m.ranges.filter((r) => r.arg).length, how: m.argSource || '' };
    }, daf);
    ok(label + 'the draft map loads', !!info && info.ranges > 3, JSON.stringify(info));
    // Method descriptions vary between draft generators. Verify the actual
    // reader discloses that method and independently says no person signed off.
    const provenance = await page.evaluate(() => {
      const chip = window.IYUN_REVIEW_CHIP;
      const status = chip.state();
      chip.open();
      const dialog = document.querySelector('.rc-dialog');
      const result = {
        status: status && status.key,
        disclaimer: dialog.querySelector('.rc-now')?.textContent || '',
        method: dialog.querySelector('.rc-arg-source')?.textContent || '',
      };
      chip.close();
      return result;
    });
    ok(label + 'it is a draft and says how its argument groups were made', !!info && info.status === 'draft' &&
      (!info.withArg || (Boolean(info.how.trim()) && provenance.method === 'Argument-group method: ' + info.how)) &&
      ['draft', 'ai', 'flagged'].includes(provenance.status) && /no person has reviewed/i.test(provenance.disclaimer),
      JSON.stringify(provenance));
    ok(label + 'argument groups exist for this daf', !!info && info.withArg > 3);
    // turn the map on with the round A button, then read phrase by phrase
    await page.click('#fabAnnotate');
    await page.waitForTimeout(400);
    ok(label + 'the map switches on', await page.evaluate(() => !document.body.classList.contains('svt-off')));
    let seenTint = 0, sameRange = 0, col = null;
    for (let i = 0; i < 14; i++) {
      const st = await page.evaluate(() => ({
        active: [...document.querySelectorAll('#colMain .xl-active')].map((w) => w.dataset.key),
        arg: [...document.querySelectorAll('#colMain .xl-arg')].map((w) => w.dataset.key),
      }));
      if (st.arg.length) seenTint++;
      if (st.active.every((k) => !st.arg.includes(k))) sameRange++;
      if (!col && st.arg.length) {
        await page.waitForTimeout(500); // the highlight fades in
        col = await page.evaluate(() => {
          const a = document.querySelector('#colMain .xl-active'), t = document.querySelector('#colMain .xl-arg');
          return [a && getComputedStyle(a).backgroundColor, t && getComputedStyle(t).backgroundColor];
        });
      }
      await page.click('#xlNext');
      await page.waitForTimeout(150);
    }
    ok(label + 'the argument being read is tinted while moving through phrases', seenTint >= 5, seenTint + ' of 14');
    ok(label + 'the phrase being read is never also tinted', sameRange === 14, sameRange + ' of 14');
    ok(label + 'strong and light highlights differ', !!col && !!col[0] && !!col[1] && col[0] !== col[1], String(col));
    // a phrase the reader selected is still there after a reload
    const before = await page.evaluate(() => new URL(location.href).searchParams.get('phrase'));
    await page.reload();
    await page.waitForSelector('#colMain .w[data-key]', { timeout: 40000 });
    await page.waitForTimeout(900);
    const after = await page.evaluate(() => new URL(location.href).searchParams.get('phrase'));
    ok(label + 'the phrase in the address survives a reload', before === after);
    // off: no argument colour, the position marker stays
    await page.click('#fabAnnotate').catch(() => {});
    await page.waitForTimeout(300);
    const off = await page.evaluate(() => {
      const on = document.body.classList.contains('svt-off');
      const coloured = [...document.querySelectorAll('#colMain .w[data-cat]:not(.xl-active)')].filter((w) => !/rgba?\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(w).backgroundColor) && !w.dataset.hl).length;
      const tint = [...document.querySelectorAll('#colMain .xl-arg')].filter((w) => !/rgba?\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(w).backgroundColor)).length;
      return { on, coloured, tint, active: document.querySelectorAll('#colMain .xl-active').length };
    });
    ok(label + 'switching it off drops the argument colour and the tint', off.on === true && off.coloured === 0 && off.tint === 0, JSON.stringify(off));
    ok(label + 'switching it off keeps the reading position', off.active > 0, JSON.stringify(off));
    ok(label + 'no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? failed + ' of ' + total + ' failed' : 'all ' + total + ' passed');
process.exit(failed ? 1 : 0);
