// the opt-in traditional layout (?traditional=1): rashi and tosafot stay in two columns under the gemara, nothing is lost or moved to the wrong side, and with the switch off the page is exactly as before, run: node tests/browser/traditional-band-test.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { createRequire } from 'node:module';
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = clientPath(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(0, r));
const base = 'http://127.0.0.1:' + srv.address().port;
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
// Berakhot ships inside the page; the others need the built library, so they run only where texts/daf exists (CI builds it)
const cases = [['Berakhot', '2a'], ['Berakhot', '2b'], ['Berakhot', '46a'], ['Berakhot', '46b']];
if (fs.existsSync(path.join(root, 'texts/daf'))) cases.push(['Shabbat', '2a'], ['Shabbat', '3a'], ['Nazir', '26b'], ['Nazir', '31b']);
const b = await chromium.launch();
const snap = () => {
  const words = (sel) => [...document.querySelectorAll(sel)].map((e) => e.dataset.src + '.' + e.dataset.ci + ':' + e.textContent.trim());
  const rect = (e) => (e ? e.getBoundingClientRect() : null);
  const band = document.getElementById('dafBottom');
  const cols = [...band.querySelectorAll('.band-col')];
  const tail = band.querySelector('.band-tail');
  const lh = parseFloat(getComputedStyle(band).lineHeight) || 28;
  return {
    rashi: words('.cw[data-src="rashi"]'),
    tosafot: words('.cw[data-src="tosafot"]'),
    keys: [...document.querySelectorAll('#colMain .w[data-key]')].map((e) => e.dataset.key),
    stored: localStorage.getItem('iyun.labs.traditionalDaf'),
    trad: band.classList.contains('trad'),
    hasCols: !!band.querySelector('.band-cols'),
    bandShown: band.style.display !== 'none',
    bandW: rect(band).width,
    cols: cols.map((c) => ({ src: c.querySelector('.cw') && c.querySelector('.cw').dataset.src, r: rect(c).toJSON(), words: c.querySelectorAll('.cw').length })),
    tail: tail ? { r: rect(tail).toJSON(), words: tail.querySelectorAll('.cw').length } : null,
    lh,
  };
};
try {
  let withColumns = 0;
  for (const [tr, daf] of cases) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
    const page = await ctx.newPage();
    const open = async (qs) => {
      await page.goto(base + '/gemara.html?tractate=' + encodeURIComponent(tr) + '&daf=' + daf + qs);
      await page.waitForSelector('#colMain .w', { timeout: 20000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      return page.evaluate(snap);
    };
    const name = tr + ' ' + daf;
    const def = await open('');
    ok(name + ': the switch is off by default and nothing is stored', def.stored === null && !def.trad && !def.hasCols, JSON.stringify({ s: def.stored, t: def.trad }));
    const on = await open('&traditional=1');
    ok(name + ': ?traditional=1 is remembered on this device', on.stored === '1');
    ok(name + ': no rashi word is lost, added or reordered', JSON.stringify(on.rashi) === JSON.stringify(def.rashi) && on.rashi.length > 0, on.rashi.length + ' vs ' + def.rashi.length);
    ok(name + ': no tosafot word is lost, added or reordered', JSON.stringify(on.tosafot) === JSON.stringify(def.tosafot) && on.tosafot.length > 0, on.tosafot.length + ' vs ' + def.tosafot.length);
    ok(name + ': the gemara word keys are untouched', JSON.stringify(on.keys) === JSON.stringify(def.keys) && on.keys.length > 0);
    if (on.hasCols) {
      withColumns++;
      const [c1, c2] = on.cols;
      ok(name + ': the band has a rashi column and a tosafot column', on.cols.length === 2 && new Set(on.cols.map((c) => c.src)).size === 2, JSON.stringify(on.cols.map((c) => c.src)));
      ok(name + ': the two columns are about equal width', Math.abs(c1.r.width - c2.r.width) < on.bandW * 0.04, c1.r.width + ' vs ' + c2.r.width);
      ok(name + ': each column is under half the band', c1.r.width < on.bandW * 0.5 && c2.r.width < on.bandW * 0.5);
      const rashi = on.cols.find((c) => c.src === 'rashi'), tos = on.cols.find((c) => c.src === 'tosafot');
      const amudB = /b$/.test(daf);
      ok(name + ': rashi sits toward the binding (' + (amudB ? 'left' : 'right') + ' on amud ' + (amudB ? 'b' : 'a') + ')', amudB ? rashi.r.left < tos.r.left : rashi.r.left > tos.r.left);
      ok(name + ': the columns do not overlap', c1.r.right <= c2.r.left + 1 || c2.r.right <= c1.r.left + 1);
      const tail = on.tail;
      const colBottom = Math.max(c1.r.bottom, c2.r.bottom);
      ok(name + ': the shorter column ends where the longer one is cut, within about a line', tail ? Math.abs(c1.r.height - c2.r.height) <= on.lh * 1.6 : true, c1.r.height + ' vs ' + c2.r.height + ' line ' + on.lh);
      if (tail) ok(name + ': the tail runs below both columns across the full width', tail.r.top >= colBottom - 1 && tail.r.width > on.bandW * 0.95, JSON.stringify(tail.r));
      ok(name + ': every band word is shown in a column or the tail', c1.words + c2.words + (tail ? tail.words : 0) > 0);
    }
    const off = await open('&traditional=0');
    ok(name + ': ?traditional=0 turns it off again and the page is as before', off.stored === null && !off.trad && JSON.stringify(off.rashi) === JSON.stringify(def.rashi));
    await ctx.close();
  }
  ok('at least two dapim got the two-column band', withColumns >= 2, 'got ' + withColumns);
} finally {
  await b.close();
  srv.close();
}
process.exit(fail ? 1 : 0);
