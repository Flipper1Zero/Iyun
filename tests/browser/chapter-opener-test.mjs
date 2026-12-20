// chapter openings the source does not mark are drawn as openers without moving a single word key (OD-30): Berakhot 13a and 54a, Sanhedrin 68b (needs texts/daf)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'opener-')) },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const cases = [
  ['Berakhot', '13a', 'g244', 'היה'],
  ['Berakhot', '54a', 'm0', 'הרואה'],
];
if (fs.existsSync(path.join(root, 'texts/daf'))) cases.push(['Sanhedrin', '68b', 'm0', 'בן']);
const strip = (w) => w.replace(/[֑-ׇ]/g, '').replace(/[.,:?;]/g, '');
const b = await chromium.launch();
try {
  for (const [tr, daf, key, word] of cases) {
    const page = await (await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' })).newPage();
    await page.goto(BASE + '/gemara.html?tractate=' + tr + '&daf=' + daf);
    await page.waitForFunction(() => document.querySelectorAll('#colMain .w').length > 20, null, { timeout: 30000 });
    const r = await page.evaluate(() => ({
      marked: [...document.querySelectorAll('#colMain .w.pk-kept')].map((e) => e.dataset.key + ':' + e.textContent),
      firstKey: document.querySelector('#colMain .w').dataset.key,
      picker: [...document.querySelectorAll('#dafPicker option')].map((o) => o.textContent),
    }));
    const label = tr + ' ' + daf;
    ok(label + ': exactly one opener word, at its own key', r.marked.length === 1 && r.marked[0].split(':')[0] === key && strip(r.marked[0].split(':')[1]).trim() === word, JSON.stringify(r.marked));
    ok(label + ': the picker says a chapter opens here', r.picker.some((t) => t.includes(' ' + daf + ' · new chapter')), r.picker.filter((t) => t.includes(daf)).join('|'));
    await page.close();
  }
} finally {
  await b.close();
  srv.kill();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
