// pages keep working when browser storage is blocked (reading localStorage throws), full (setItem throws) or holds junk run: node tests/browser/storage-test.mjs (needs the built library + playwright)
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
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-'));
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
const pages = [
  'index.html',
  'gemara.html?tractate=Berakhot&daf=46a',
  'book.html?name=Bereishit&category=Tanach&group=Torah&ref=1',
  'limud-yomi.html',
  'notes.html',
  'markup.html',
  'sheet.html',
  'compare.html',
];
const modes = {
  blocked: () => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
  },
  full: () => {
    Storage.prototype.setItem = function () {
      throw new DOMException('full', 'QuotaExceededError');
    };
  },
  junk: () => {
    Storage.prototype.getItem = function () {
      return '{not json[';
    };
  },
};
const browser = await chromium.launch();
try {
  for (const [mode, setup] of Object.entries(modes)) {
    for (const f of pages) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 800 },
        serviceWorkers: 'block',
      });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', (e) => errs.push(e.message.slice(0, 100)));
      await p.addInitScript(setup);
      await p.goto(BASE + '/' + f);
      await p.waitForTimeout(1200);
      const text = await p.evaluate(() => document.body.innerText.length);
      ok(
        mode + ' storage: ' + f + ' loads without script errors',
        !errs.length && text > 50,
        errs[0]
      );
      await ctx.close();
    }
  }
  // the texts and api are unreachable: pages say so and offer a retry instead of sitting on "Loading…" or failing quietly
  for (const [f, label] of [
    ['book.html?name=Bereishit&category=Tanach&group=Torah&ref=1', 'book page'],
    ['compare.html', 'compare page'],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 800 },
      serviceWorkers: 'block',
    });
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message.slice(0, 100)));
    await p.route(/\/(texts|annotations|api)\//, (r) => r.abort());
    await p.goto(BASE + '/' + f);
    await p.waitForTimeout(1500);
    const st = await p.evaluate(() => ({
      loading: /Loading…/.test(document.body.innerText),
      retry: !!document.querySelector('.retry'),
      msg: (document.getElementById('pickMsg') || {}).textContent || '',
    }));
    if (label === 'book page')
      ok(
        'book page offers a retry and stops saying Loading when the text will not load',
        st.retry && !st.loading,
        JSON.stringify(st)
      );
    else
      ok(
        'compare page says when the library list will not load, with no script error',
        !!st.msg && !errs.length,
        JSON.stringify(st) + errs[0]
      );
    await ctx.close();
  }
  // slow connection: the daf page says it is loading and keeps the phone control panel out of the way until the text arrives
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 800 },
      serviceWorkers: 'block',
    });
    const p = await ctx.newPage();
    await p.route(/\/(texts|annotations|api)\//, async (r) => {
      await new Promise((s) => setTimeout(s, 2500));
      r.continue();
    });
    await p.goto(BASE + '/gemara.html?tractate=Berakhot&daf=46a', { waitUntil: 'commit' });
    await p.waitForTimeout(1200);
    const st = await p.evaluate(() => ({
      note: /Loading the daf/.test(document.body.innerText),
      hidden: document.body.classList.contains('control-hidden'),
    }));
    ok(
      'daf page shows a loading note and no open control panel while the text is slow',
      st.note && st.hidden,
      JSON.stringify(st)
    );
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log('\n' + (failed ? failed + ' failed, ' : 'All ') + total + ' checks passed');
process.exit(failed ? 1 : 0);
