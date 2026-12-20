// reader checks: the current phrase stays marked when the argument map is off, and bookmarks added in two tabs both survive; run: node tests/browser/reader-position-bookmarks-test.mjs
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'readerpb-'));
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
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const open = async (t, d) => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + '/gemara.html?tractate=' + t + '&daf=' + d);
    await p.waitForSelector('#colMain .w');
    return p;
  };
  for (const [t, d] of [
    ['Berakhot', '2a'],
    ['Nazir', '2a'],
    ['Shabbat', '2a'],
  ]) {
    const p = await open(t, d);
    const n = await p.evaluate(() => {
      document.getElementById('xlNext').click();
      document.getElementById('xlNext').click();
      return document.querySelectorAll('#colMain .xl-active').length;
    });
    ok(t + ' ' + d + ': next phrase leaves a marked word with the map off', n >= 1, String(n));
    await p.close();
  }
  // both tabs load before either bookmarks, so each starts from an empty list
  const a = await open('Berakhot', '2a');
  const b = await open('Berakhot', '3a');
  const toggle = (p) =>
    p.evaluate(() => {
      document.getElementById('qsBookmark').click();
      return JSON.parse(localStorage.getItem('iyun.daf.bm') || '[]');
    });
  await toggle(a);
  const after = await toggle(b);
  ok(
    "a bookmark added in a second tab keeps the first tab's bookmark",
    after.length === 2,
    JSON.stringify(after)
  );
  const seen = await a.evaluate(() => document.querySelectorAll('#bmList .bm-row').length);
  ok('the first tab list shows both after the storage event', seen === 2, String(seen));
  ok('no script errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
