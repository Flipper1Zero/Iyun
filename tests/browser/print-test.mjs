// printing the daf reader: one clean amud per page, nothing but the daf, no colours; the other side behind it when asked run: node tests/browser/print-test.mjs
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
let failed = 0;
function ok(name, cond, detail = '') {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !detail ? '' : '  → ' + detail));
  if (!cond) failed++;
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'print-')),
  },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
// the page count is the count in the pdf's page tree
const pages = (pdf) => {
  const m = pdf.toString('latin1').match(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/);
  return m ? Number(m[1]) : -1;
};
const browser = await chromium.launch();
if (browser.browserType().name() !== 'chromium') {
  console.log('skipped: page.pdf is only available in Chromium, print output of other engines is checked by hand');
  await browser.close();
  process.exit(0);
}
try {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  const open = async (daf) => {
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=' + daf + (process.env.IYUN_SHARD_TEST === '1' ? '&dafShards=1' : ''));
    if(process.env.IYUN_SHARD_TEST === '1') await page.waitForFunction(()=>!!window.IYUN_DAF_STORE);
    await page.waitForFunction(
      () => window.IYUN_DAFS && document.querySelectorAll('#colMain .w').length > 20,
      null,
      { timeout: 30000 }
    );
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
  };
  for (const [daf, fmt] of [
    ['3a', 'Letter'],
    ['45b', 'Letter'],
    ['45b', 'A4'],
    ['64a', 'A4'],
  ]) {
    await open(daf);
    await page.evaluate(() => window.IYUN_PRINT.prepare());
    const pdf = await page.pdf({ format: fmt, printBackground: true });
    ok(
      'Berakhot ' + daf + ' prints on one ' + fmt + ' page',
      pages(pdf) === 1,
      pages(pdf) + ' pages'
    );
  }
  await open('3a');
  await page.emulateMedia({ media: 'print' });
  const r = await page.evaluate(() => {
    const vis = (s) =>
      [...document.querySelectorAll(s)].some(
        (e) => getComputedStyle(e).display !== 'none' && e.offsetParent !== null
      );
    const w = document.querySelector('#colMain .w');
    return {
      controls: vis('#controlCenter'),
      strip: vis('#xlation'),
      footer: vis('.site-footer'),
      markbar: vis('.markbar'),
      buttons: [...document.querySelectorAll('button')].filter((e) => e.getClientRects().length).map((e) => e.id || e.className).join(),
      colour: getComputedStyle(w).color,
      bg: getComputedStyle(w).backgroundColor,
    };
  });
  ok(
    'only the daf is printed: no controls, strip, footer, markup bar or button',
    !r.controls && !r.strip && !r.footer && !r.markbar && !r.buttons,
    JSON.stringify(r)
  );
  ok(
    'the text is black on white, no colours',
    r.colour === 'rgb(0, 0, 0)' && /rgba\(0, 0, 0, 0\)|transparent/.test(r.bg),
    JSON.stringify(r)
  );
  // paper carries the credit the licence asks for, the screen does not need it
  const credit = await page.evaluate(() => {
    window.IYUN_PRINT.prepare();
    const e = document.querySelector('#daf > .print-source');
    return { text: e ? e.textContent : '', shown: !!e && e.getClientRects().length > 0 };
  });
  ok(
    'the printed page says which daf it is, the edition and its licence, and the address',
    credit.shown && /^Berachos 3a\. Gemara: Vilna Talmud .*CC-BY-SA.*Rashi and Tosafot.*daf=3a$/.test(credit.text),
    JSON.stringify(credit)
  );
  await page.emulateMedia({ media: null });
  ok(
    'the printed credit is not shown on the screen',
    await page.evaluate(() => {
      const e = document.querySelector('.print-source');
      return !!e && !e.getClientRects().length;
    })
  );
  ok(
    'the Control Center has both Print buttons',
    (await page.$$eval('#printAmud, #printBoth', (a) => a.length)) === 2
  );
  await open('3a');
  await page.evaluate(() => window.IYUN_PRINT.loadOther());
  const both = await page.evaluate(() => ({
    copy: document.querySelectorAll('.daf.print-other').length,
    words: document.querySelectorAll('.daf.print-other .w').length,
    dupIds:
      new Set([...document.querySelectorAll('[id]')].map((e) => e.id)).size !==
      document.querySelectorAll('[id]').length,
  }));
  ok(
    'Print both sides brings in the other side of the daf (3b) behind this one, without repeating any id',
    both.copy === 1 && both.words > 20 && !both.dupIds,
    JSON.stringify(both)
  );
  await page.evaluate(() => window.IYUN_PRINT.prepare());
  const credits = await page.evaluate(() => [...document.querySelectorAll('.daf > .print-source')].map((e) => e.textContent.slice(0, 12)));
  ok(
    'each side carries its own credit, once',
    credits.join('|') === 'Berachos 3a.|Berachos 3b.',
    credits.join('|')
  );
  const pdf2 = await page.pdf({ format: 'Letter', printBackground: true });
  ok(
    'and the two sides print on two pages, one amud each',
    pages(pdf2) === 2,
    pages(pdf2) + ' pages'
  );
  // a book page: the text, and the commentaries printed beside it, each with its own edition
  // Onkelos is held back until Rashi is on the page: the order of the credits must not depend on which file arrives first
  let letOnkelos;
  const rashiShown = new Promise((r) => (letOnkelos = r));
  let held = 0;
  await page.route(/onkelos/i, async (route) => {
    held++;
    await rashiShown;
    await route.continue();
  });
  const credited = (name) =>
    page
      .waitForFunction((n) => (document.getElementById('printSource')?.textContent || '').includes(n + ': '), name, { timeout: 15000 })
      .then(() => true)
      .catch(() => false);
  await page.goto(BASE + '/book.html?name=Genesis&category=Tanach&ref=1');
  const rashiFirst = await credited('Rashi on Genesis');
  letOnkelos();
  await credited('Onkelos Genesis');
  ok('Onkelos was the last to arrive', held > 0 && rashiFirst, JSON.stringify({ held, rashiFirst }));
  const hidden = await page.evaluate(() => !document.getElementById('printSource')?.getClientRects().length);
  await page.emulateMedia({ media: 'print' });
  const bk = await page.evaluate(() => {
    const e = document.getElementById('printSource');
    return { text: e ? e.textContent : '', shown: !!e && e.getClientRects().length > 0 };
  });
  ok(
    'a printed book page credits the Hebrew, the English, Onkelos and Rashi with their licences and the address',
    bk.shown && hidden && /^Bereishis 1\. Hebrew: .*\(CC-BY-SA\)\. English: .*Public Domain.*Onkelos Genesis: .*\(CC.*Rashi on Genesis: .*\(CC.*ref=1$/.test(bk.text),
    JSON.stringify(bk)
  );
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} checks failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
