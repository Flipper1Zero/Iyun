// the opt-in traditional layout (?traditional=1): the gemara sits in the middle, rashi and tosafot wrap around it and widen underneath it, no word is lost or moved, nothing overlaps the gemara, and with the switch off the page is exactly as before, run: node tests/browser/traditional-wrap-test.mjs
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
  const R = (e) => e.getBoundingClientRect().toJSON();
  const grid = document.getElementById('dafGrid');
  const main = R(document.getElementById('colMain'));
  const cw = [...document.querySelectorAll('.cw')].map((e) => ({ src: e.dataset.src, ...R(e) }));
  const lh = parseFloat(getComputedStyle(document.getElementById('colRashi')).lineHeight) || 27;
  return {
    rashi: words('.cw[data-src="rashi"]'),
    tosafot: words('.cw[data-src="tosafot"]'),
    keys: [...document.querySelectorAll('#colMain .w[data-key]')].map((e) => e.dataset.key),
    stored: localStorage.getItem('iyun.labs.traditionalDaf'),
    tw: grid.classList.contains('tw'),
    grid: R(grid),
    padL: parseFloat(getComputedStyle(grid).paddingLeft) || 0,
    padR: parseFloat(getComputedStyle(grid).paddingRight) || 0,
    main,
    rCol: R(document.getElementById('colRashi')),
    tCol: R(document.getElementById('colTosafot')),
    cw,
    lh,
    gemSize: parseFloat(getComputedStyle(document.getElementById('colMain')).fontSize),
    comSize: parseFloat(getComputedStyle(document.getElementById('colRashi')).fontSize),
    tail: document.getElementById('dafBottom').classList.contains('tw-tail') ? R(document.getElementById('dafBottom')) : null,
    topShown: !document.getElementById('dafTop').hidden,
  };
};
try {
  let wrapped = 0, below = 0, above = 0;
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
    ok(name + ': the switch is off by default and nothing is stored', def.stored === null && !def.tw, JSON.stringify({ s: def.stored, t: def.tw }));
    ok(name + ': the usual layout keeps the gemara size the reader chose (not reset by the wrapped layout code)', def.gemSize === 23, String(def.gemSize));
    const on = await open('&traditional=1');
    ok(name + ': ?traditional=1 is remembered on this device', on.stored === '1');
    ok(name + ': no rashi word is lost, added or reordered', JSON.stringify(on.rashi) === JSON.stringify(def.rashi) && on.rashi.length > 0, on.rashi.length + ' vs ' + def.rashi.length);
    ok(name + ': no tosafot word is lost, added or reordered', JSON.stringify(on.tosafot) === JSON.stringify(def.tosafot) && on.tosafot.length > 0, on.tosafot.length + ' vs ' + def.tosafot.length);
    ok(name + ': the gemara word keys are untouched', JSON.stringify(on.keys) === JSON.stringify(def.keys) && on.keys.length > 0);
    if (on.tw) {
      wrapped++;
      const m = on.main, g = on.grid;
      // a Gilyon HaShas margin (where the library has notes for the amud) takes its width off one side, the daf is laid out in what is left
      const cl = g.left + on.padL, cw = g.width - on.padL - on.padR;
      ok(name + ': the gemara is centred', Math.abs(m.left + m.width / 2 - (cl + cw / 2)) < 2, JSON.stringify([m.left, m.width, cl, cw]));
      ok(name + ': the gemara takes about a third of the width', m.width > cw * 0.28 && m.width < cw * 0.36, m.width + ' of ' + cw);
      ok(name + ': the gemara type is clearly larger than the commentary, as on the printed page', on.gemSize >= on.comSize * 1.3, on.gemSize + ' against ' + on.comSize);
      const amudB = /b$/.test(daf);
      const rashiRight = on.rCol.left > on.tCol.left;
      ok(name + ': rashi sits toward the binding (' + (amudB ? 'left' : 'right') + ' on amud ' + (amudB ? 'b' : 'a') + ')', amudB ? !rashiRight : rashiRight);
      // no commentary word may touch the gemara box
      const hit = on.cw.filter((w) => w.src && w.right > m.left + 1 && w.left < m.right - 1 && w.bottom > m.top + 1 && w.top < m.bottom - 1);
      ok(name + ': no commentary word overlaps the gemara', hit.length === 0, hit.length + ' words overlap');
      const mid = (w) => w.left < m.right && w.right > m.left;
      const beside = on.cw.filter((w) => w.top >= m.top && w.bottom <= m.bottom);
      ok(name + ': beside the gemara the commentary stays in its own side column', beside.every((w) => !mid(w)));
      const under = on.cw.filter((w) => w.top >= m.bottom - 1 && mid(w));
      const over = on.cw.filter((w) => w.bottom <= m.top + 1 && mid(w));
      if (under.length) below++;
      if (over.length) above++;
      ok(name + ': the first lines run across the top, above the gemara', over.length > 0, 'none above');
      ok(name + ': the old top band is not used', !on.topShown);
      if (on.tail) ok(name + ': a leftover tail runs across the full width below', on.tail.width > g.width * 0.95 && on.tail.top >= Math.max(on.rCol.bottom, on.tCol.bottom) - on.lh * 0.6, JSON.stringify(on.tail));
    }
    const off = await open('&traditional=0');
    ok(name + ': ?traditional=0 turns it off again and the page is as before', off.stored === null && !off.tw && JSON.stringify(off.rashi) === JSON.stringify(def.rashi));
    await ctx.close();
  }
  ok('at least three dapim got the wrapped layout', wrapped >= 3, 'got ' + wrapped);
  ok('at least one daf has commentary widening under the gemara', below >= 1, 'got ' + below);
  // the catchword: the first word of the next amud under the page, display only
  for (const [daf, word] of [['2a', 'דילמא'], ['2b', 'קשיא']]) {
    const cctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
    const cp = await cctx.newPage();
    const count = () => cp.evaluate(() => ({ w: document.querySelectorAll('#colMain .w').length, keys: [...document.querySelectorAll('#colMain .w')].map((e) => e.dataset.key).join(','), c: [...document.querySelectorAll('.tw-catchword')].map((e) => ({ t: e.textContent, hidden: e.getAttribute('aria-hidden'), inMain: !!e.closest('#colMain'), keyed: !!e.dataset.key })) }));
    await cp.goto(base + '/gemara.html?tractate=Berakhot&daf=' + daf);
    await cp.waitForSelector('#colMain .w', { timeout: 20000 });
    await cp.waitForTimeout(800);
    const plain = await count();
    await cp.goto(base + '/gemara.html?tractate=Berakhot&daf=' + daf + '&traditional=1');
    await cp.waitForSelector('#colMain .w', { timeout: 20000 });
    await cp.waitForTimeout(1500);
    const on = await count();
    ok(daf + ': the usual layout has no catchword', plain.c.length === 0);
    ok(daf + ': the traditional page ends with the next amud\'s first word', on.c.length === 1 && on.c[0].t === word, JSON.stringify(on.c));
    ok(daf + ': the catchword is hidden from screen readers and is no word of the daf', on.c[0] && on.c[0].hidden === 'true' && !on.c[0].inMain && !on.c[0].keyed);
    ok(daf + ': the daf words and their keys are the same with it', on.w === plain.w && on.keys === plain.keys, on.w + ' vs ' + plain.w);
    await cctx.close();
  }
  // A reader can actually find and set the mode, rather than needing to know a URL.
  const uctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  const up = await uctx.newPage();
  await up.goto(base + '/gemara.html?tractate=Berakhot&daf=2a&traditional=0&phrase=5');
  await up.waitForSelector('#colMain .w', { timeout: 20000 });
  await up.evaluate(() => document.fonts.ready);
  const keyList = () => up.locator('#colMain .w[data-key]').evaluateAll((ws) => ws.map((w) => w.dataset.key).join(','));
  const expectedKeys = await keyList();
  await up.locator('#controlToggle').click();
  const toggle = up.locator('#traditionalLayout');
  await toggle.waitFor({ state: 'visible' });
  ok('the traditional layout control starts off', !(await toggle.isChecked()));
  const scan = up.locator('#traditionalFacsimile a');
  ok('Berakhot 2a identifies and links to the original printed facsimile', await scan.isVisible() && await scan.getAttribute('href') === 'https://commons.wikimedia.org/wiki/File:Berakhot2a.jpg');
  const phraseBefore = new URL(up.url()).searchParams.get('phrase');
  await toggle.check();
  await up.waitForSelector('#dafGrid.tw');
  ok('checking the control changes the actual reader layout and stores it', (await up.evaluate(() => localStorage.getItem('iyun.labs.traditionalDaf'))) === '1');
  ok('checking the control keeps the daf and phrase deep link and all word keys', new URL(up.url()).searchParams.get('daf') === '2a' && new URL(up.url()).searchParams.get('phrase') === phraseBefore && new URL(up.url()).searchParams.get('traditional') === '1' && await keyList() === expectedKeys);
  await toggle.uncheck();
  await up.waitForSelector('#dafGrid:not(.tw)');
  ok('the control turns off even when the URL previously said 1', new URL(up.url()).searchParams.get('traditional') === '0' && (await up.evaluate(() => localStorage.getItem('iyun.labs.traditionalDaf'))) === null && await keyList() === expectedKeys);
  await toggle.check();
  await up.goto(base + '/gemara.html?tractate=Berakhot&daf=2b');
  await up.waitForSelector('#dafGrid.tw', { timeout: 20000 });
  ok('the same device remembers the choice on another amud, but does not show the wrong facsimile', (await toggle.isChecked()) && !(await scan.isVisible()) && (await up.locator('#traditionalFacsimile').getAttribute('hidden')) !== null);
  await uctx.close();
  // a phone-sized window keeps the reading layout
  const mctx = await b.newContext({ viewport: { width: 390, height: 800 } });
  const mp = await mctx.newPage();
  await mp.goto(base + '/gemara.html?tractate=Berakhot&daf=2a&traditional=1');
  await mp.waitForSelector('#colMain .w', { timeout: 20000 });
  await mp.waitForTimeout(500);
  ok('on a phone the wrapped layout is not used', !(await mp.evaluate(() => document.getElementById('dafGrid').classList.contains('tw'))));
  await mctx.close();
} finally {
  await b.close();
  srv.close();
}
process.exit(fail ? 1 : 0);
