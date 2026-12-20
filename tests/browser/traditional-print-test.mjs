// the opt-in traditional layout (Rashi and Tosafot side by side under the gemara) must print: both columns side by side, every word, no extra page. needs the built library (texts/daf), skipped without it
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
if (!fs.existsSync(path.join(root, 'texts/daf'))) {
  console.log('skipped: texts/daf is not built');
  process.exit(0);
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'tradprint-')) },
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
const pages = (pdf) => {
  const m = pdf.toString('latin1').match(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/);
  return m ? Number(m[1]) : -1;
};
const b = await chromium.launch();
try {
  let withColumns = 0;
  for (const [tr, daf] of [['Shabbat', '3a'], ['Shabbat', '2a'], ['Nazir', '26b']]) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const open = async (qs) => {
      await page.goto(BASE + '/gemara.html?tractate=' + tr + '&daf=' + daf + qs);
      await page.waitForFunction(() => document.querySelectorAll('#colMain .w').length > 20, null, { timeout: 30000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(900);
    };
    const measure = () =>
      page.evaluate(() => {
        const band = document.getElementById('dafBottom');
        const cols = [...band.querySelectorAll('.band-col')].map((c) => c.getBoundingClientRect().toJSON());
        return {
          words: document.querySelectorAll('.cw').length,
          cols,
          shown: getComputedStyle(band).display !== 'none',
        };
      });
    await open('&traditional=0');
    await page.emulateMedia({ media: 'print' });
    const plain = await measure();
    const plainPages = pages(await page.pdf({ format: 'Letter', printBackground: true }));
    await page.emulateMedia({ media: null });
    await open('&traditional=1');
    await page.emulateMedia({ media: 'print' });
    const trad = await measure();
    const tradPages = pages(await page.pdf({ format: 'Letter', printBackground: true }));
    const label = tr + ' ' + daf;
    ok(label + ': every commentary word is still there when printed', trad.words === plain.words, plain.words + ' vs ' + trad.words);
    if (trad.cols.length === 2) {
      withColumns++;
      const [x, y] = trad.cols;
      ok(label + ': the two columns print side by side', x.right <= y.left + 1 || y.right <= x.left + 1, JSON.stringify([x.left, x.right, y.left, y.right]));
      ok(label + ': the columns are not clipped by the page', Math.min(x.left, y.left) >= 0 && trad.shown);
    }
    ok(label + ': no more pages than the plain layout', tradPages > 0 && tradPages <= plainPages, plainPages + ' vs ' + tradPages);
    await ctx.close();
  }
  ok('the traditional columns were printed on at least one daf', withColumns > 0, 'none of the dapim used the columns');
} finally {
  await b.close();
  srv.kill();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
