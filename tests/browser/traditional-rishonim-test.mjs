// Rabbeinu Chananel and Rav Nissim Gaon in the margin of the opt-in traditional layout (printed beside Ein Mishpat): a labelled section for each book that has text on the amud, only for the tractates whose Sefaria version record is Vilna Edition, Public Domain, the margin scrolls inside the page height instead of making the page taller, and nothing is drawn for a book that is not on the list, the library answers are mocked so it does not depend on the build, run: node tests/browser/traditional-rishonim-test.mjs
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

const LONG = Array.from({ length: 6 }, (_, i) => 'פסקה ' + (i + 1) + ' ' + Array.from({ length: 150 }, (_, j) => 'מילה' + j).join(' '));
const SHORT = ['דוגמה קצרה לרבנו חננאל'];
const b = await chromium.launch();
const mock = async (ctx, books) => {
  await ctx.route('**/margins/ein-mishpat/*.json', (route) => route.fulfill({ status: 404, body: '' }));
  const index = {};
  for (const [title, , tractate] of books) (index[tractate] = index[tractate] || []).push({ t: title, h: 'x', a: '2a,2b' });
  await ctx.route('**/texts/commentary-index.json', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(index) }));
  await ctx.route('**/texts/names.json', async (route) => {
    const res = await route.fetch();
    const j = await res.json();
    j.books = j.books || {};
    books.forEach(([title], i) => (j.books[title] = 'rish-test-' + i));
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(j) });
  });
  for (const [title, notes, , i] of books.map((x, i) => [...x, i]))
    await ctx.route('**/texts/b/rish-test-' + i + '.json', (route) =>
      route.fulfill({ contentType: 'application/json', body: JSON.stringify({ title, outline: [{ id: '2a', i: 0 }], he: [notes], en: null }) })
    );
};
const snap = () => {
  const R = (e) => e.getBoundingClientRect().toJSON();
  const m = document.querySelector('.tw-margin-ein');
  return {
    tw: document.getElementById('dafGrid').classList.contains('tw'),
    grid: R(document.getElementById('dafGrid')),
    main: R(document.getElementById('colMain')),
    margin: m ? R(m) : null,
    heads: m ? [...m.querySelectorAll('.tw-margin-h')].map((h) => h.textContent) : [],
    paras: m ? [...m.querySelectorAll('p')].length : 0,
    label: m ? m.getAttribute('aria-label') : '',
    role: m ? m.getAttribute('role') : '',
    tab: m ? m.tabIndex : -9,
    scrolls: m ? m.scrollHeight > m.clientHeight + 2 : false
  };
};
async function run(books, tractate, daf, label) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
  await mock(ctx, books);
  const page = await ctx.newPage();
  await page.goto(base + '/gemara.html?tractate=' + tractate + '&daf=' + daf + '&traditional=1');
  await page.waitForSelector('#colMain .w', { timeout: 20000 });
  await page.waitForTimeout(2000);
  const r = await page.evaluate(snap);
  await ctx.close();
  return r;
}
try {
  const none = await run([], 'Berakhot', '2a', 'none');
  ok('no data: no margin', none.tw && !none.margin);
  const on = await run([['Rav Nissim Gaon on Berakhot', LONG, 'Berakhot']], 'Berakhot', '2a', 'rng');
  ok('Rav Nissim Gaon on Berakhot appears in the margin with its heading', !!on.margin && on.heads.join('|') === 'רב נסים גאון', JSON.stringify(on.heads));
  ok('every paragraph of the library text is there', on.paras === LONG.length, String(on.paras));
  ok('the margin is on the left on amud a, about a tenth of the page', on.margin && Math.abs(on.margin.left - on.grid.left) < 2 && on.margin.width > on.grid.width * 0.08 && on.margin.width < on.grid.width * 0.12, JSON.stringify(on.margin));
  const short = await run([['Rav Nissim Gaon on Berakhot', SHORT, 'Berakhot']], 'Berakhot', '2a', 'rng-short');
  ok('a long text does not make the page taller than a short one in the same margin', on.grid.height <= short.grid.height + 4 && on.margin.height <= on.grid.height + 2, on.grid.height + ' vs ' + short.grid.height + ', margin ' + on.margin.height);
  ok('the long margin scrolls, as a labelled region the keyboard can reach', on.scrolls && on.role === 'region' && on.tab === 0 && /רב נסים גאון/.test(on.label), JSON.stringify({ s: on.scrolls, r: on.role, t: on.tab, l: on.label }));
  ok('the gemara stays clear of it', on.main.left >= on.margin.right);
  // a book that is on the list for a different tractate, and one with no licence on record, are not drawn
  const eruvin = await run([['Rav Nissim Gaon on Eruvin', SHORT, 'Eruvin']], 'Eruvin', '2a', 'rng-eruvin');
  ok('Rav Nissim Gaon on Eruvin (Wien 1847, no licence recorded) is not drawn', !eruvin.margin, JSON.stringify(eruvin.heads));
  const shabbat = await run([['Rabbeinu Chananel on Shabbat', SHORT, 'Shabbat']], 'Shabbat', '2a', 'rc-shabbat');
  ok('Rabbeinu Chananel on Shabbat (no licence recorded) is not drawn', !shabbat.margin, JSON.stringify(shabbat.heads));
  const sukkah = await run([['Rabbeinu Chananel on Sukkah', SHORT, 'Sukkah']], 'Sukkah', '2a', 'rc-sukkah');
  ok('Rabbeinu Chananel on Sukkah (Vilna Edition, Public Domain) is drawn', !!sukkah.margin && sukkah.heads.join('|') === 'רבנו חננאל', JSON.stringify(sukkah.heads));
  ok('a short text needs no scrolling', !sukkah.scrolls);
} finally {
  await b.close();
  srv.close();
}
process.exit(fail ? 1 : 0);
