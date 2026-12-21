// the Gilyon HaShas margin of the opt-in traditional layout: a note column on the outer edge (right on amud a, left on amud b), the gemara and commentary laid out in what is left, no word lost, nothing overlapping, and no margin at all when the amud has no notes, the library answers are mocked so it does not depend on the build, run: node tests/browser/traditional-gilyon-test.mjs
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

const NOTES = [
  'גמ\' מאימתי קורין. עיין בדוגמה א:',
  'תוס\' ד"ה משעה וכו\'. עיין בדוגמה ב:',
  'גמ\' משעה שהכהנים נכנסים. עיין בדוגמה ג:'
];
const b = await chromium.launch();
const mock = async (ctx, withNotes) => {
  // the Ein Mishpat data has its own test, this one is about the Gilyon margin alone
  await ctx.route('**/margins/ein-mishpat/*.json', (route) => route.fulfill({ status: 404, body: '' }));
  await ctx.route('**/texts/commentary-index.json', (route) =>
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(withNotes ? { Berakhot: [{ t: 'Gilyon HaShas on Berakhot', h: 'x', a: '2a,2b' }] } : {}) })
  );
  await ctx.route('**/texts/names.json', async (route) => {
    const res = await route.fetch();
    const j = await res.json();
    j.books = j.books || {};
    j.books['Gilyon HaShas on Berakhot'] = 'gilyon-test';
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(j) });
  });
  await ctx.route('**/texts/b/gilyon-test.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ title: 'Gilyon HaShas on Berakhot', outline: [{ id: '2a', i: 0 }, { id: '2b', i: 1 }], he: [NOTES, NOTES.slice(0, 1)], en: null })
    })
  );
};
const snap = () => {
  const R = (e) => e.getBoundingClientRect().toJSON();
  const m = document.querySelector('.tw-margin:not(.tw-margin-ein)');
  const g = R(document.getElementById('dafGrid'));
  return {
    tw: document.getElementById('dafGrid').classList.contains('tw'),
    grid: g,
    main: R(document.getElementById('colMain')),
    margin: m ? R(m) : null,
    marginText: m ? [...m.querySelectorAll('p')].map((p) => p.textContent) : [],
    marginLang: m ? m.lang + '/' + m.dir : '',
    words: [...document.querySelectorAll('.cw')].map((e) => ({ src: e.dataset.src, ...R(e) })),
    nWords: document.querySelectorAll('.cw').length
  };
};
try {
  for (const [daf, side] of [['2a', 'right'], ['2b', 'left']]) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    await mock(ctx, true);
    const page = await ctx.newPage();
    const open = async (qs) => {
      await page.goto(base + '/gemara.html?tractate=Berakhot&daf=' + daf + qs);
      await page.waitForSelector('#colMain .w', { timeout: 20000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
      return page.evaluate(snap);
    };
    const plain = await open('');
    ok(daf + ': the usual layout has no margin', !plain.margin);
    const on = await open('&traditional=1');
    ok(daf + ': the margin appears in the wrapped layout', on.tw && !!on.margin, JSON.stringify({ tw: on.tw }));
    if (on.margin) {
      ok(daf + ': the notes are shown exactly as the library has them, in order', JSON.stringify(on.marginText) === JSON.stringify(daf === '2a' ? NOTES : NOTES.slice(0, 1)), JSON.stringify(on.marginText));
      ok(daf + ': the margin is marked Hebrew and right to left', on.marginLang === 'he/rtl', on.marginLang);
      const g = on.grid, m = on.margin;
      ok(daf + ': the margin is on the ' + side + ' edge', side === 'right' ? Math.abs(m.right - g.right) < 2 : Math.abs(m.left - g.left) < 2, JSON.stringify([m.left, m.right, g.left, g.right]));
      ok(daf + ': the margin is about a tenth of the page wide', m.width > g.width * 0.08 && m.width < g.width * 0.12, m.width + ' of ' + g.width);
      ok(daf + ': the gemara stays clear of the margin', side === 'right' ? on.main.right <= m.left : on.main.left >= m.right, JSON.stringify([on.main.left, on.main.right, m.left, m.right]));
      const hit = on.words.filter((w) => w.right > m.left + 1 && w.left < m.right - 1 && w.bottom > m.top + 1 && w.top < m.bottom - 1);
      ok(daf + ': no commentary word runs into the margin', hit.length === 0, hit.length + ' words');
      ok(daf + ': no commentary word is lost', on.nWords === plain.nWords && on.nWords > 0, on.nWords + ' vs ' + plain.nWords);
    }
    const off = await open('&traditional=0');
    ok(daf + ': switching the layout off removes the margin and its padding', !off.margin && !off.tw);
    await ctx.close();
  }
  // an amud the library has no notes for gets no margin and the daf keeps its full width
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    await mock(ctx, false);
    const page = await ctx.newPage();
    await page.goto(base + '/gemara.html?tractate=Berakhot&daf=2a&traditional=1');
    await page.waitForSelector('#colMain .w', { timeout: 20000 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(snap);
    ok('no notes: no margin is drawn', r.tw && !r.margin);
    ok('no notes: the gemara stays centred on the full page', Math.abs(r.main.left + r.main.width / 2 - (r.grid.left + r.grid.width / 2)) < 2);
    await ctx.close();
  }
} finally {
  await b.close();
  srv.close();
}
process.exit(fail ? 1 : 0);
