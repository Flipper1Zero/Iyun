// the Ein Mishpat margin and reference markers of the opt-in traditional layout: lettered markers sit just before their word (the word and its key untouched), the notes stand in a margin on the edge opposite the Gilyon (left on amud a, right on amud b), hovering or focusing a marker lights its note, and a daf with no data draws neither, the data file is mocked so it does not depend on the import, run: node tests/browser/traditional-ein-mishpat-test.mjs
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

const NOTES = { 'א': 'מיי\' פא׳ מהל\' ק"ש הלכה ט׳', 'ב': 'טור ושו"ע או"ח סי\' רל״ה סעיף א׳' };
const REFS = [{ m: 'א', k: 'g2' }, { m: 'ב', k: 'g5' }, { m: 'ג', k: 'g99999' }];
const b = await chromium.launch();
const mock = async (ctx, withData) => {
  await ctx.route('**/margins/ein-mishpat/berakhot.json', (route) =>
    withData
      ? route.fulfill({ contentType: 'application/json', body: JSON.stringify({ tractate: 'berakhot', dapim: { '2a': { refs: REFS, notes: { ...NOTES, 'ג': 'x' } }, '2b': { refs: REFS.slice(0, 2), notes: NOTES } } }) })
      : route.fulfill({ status: 404, body: '' })
  );
  await ctx.route('**/texts/commentary-index.json', (route) => route.fulfill({ contentType: 'application/json', body: '{}' }));
};
const snap = () => {
  const R = (e) => e.getBoundingClientRect().toJSON();
  const m = document.querySelector('.tw-margin-ein');
  return {
    tw: document.getElementById('dafGrid').classList.contains('tw'),
    grid: R(document.getElementById('dafGrid')),
    main: R(document.getElementById('colMain')),
    margin: m ? R(m) : null,
    marginLang: m ? m.lang + '/' + m.dir : '',
    notes: m ? [...m.querySelectorAll('p')].map((p) => p.dataset.ref + ':' + p.textContent) : [],
    refs: [...document.querySelectorAll('#colMain .tw-ref')].map((e) => ({ m: e.dataset.ref, next: e.nextElementSibling && e.nextElementSibling.dataset.key, role: e.getAttribute('role'), label: e.getAttribute('aria-label'), tab: e.tabIndex })),
    words: [...document.querySelectorAll('#colMain .w')].map((e) => e.dataset.key + '=' + e.textContent),
    hot: [...document.querySelectorAll('.tw-hot')].map((e) => e.className.split(' ')[0] + ':' + e.dataset.ref)
  };
};
try {
  for (const [daf, side] of [['2a', 'left'], ['2b', 'right']]) {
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
    ok(daf + ': the usual layout has no markers and no margin', !plain.margin && plain.refs.length === 0);
    const on = await open('&traditional=1');
    const want = daf === '2a' ? ['א', 'ב'] : ['א', 'ב'];
    ok(daf + ': the margin appears', on.tw && !!on.margin, JSON.stringify({ tw: on.tw }));
    ok(daf + ': only markers whose word exists are drawn', JSON.stringify(on.refs.map((r) => r.m)) === JSON.stringify(want), JSON.stringify(on.refs));
    ok(daf + ': each marker sits right before its own word', on.refs.every((r, i) => r.next === ['g2', 'g5'][i]), JSON.stringify(on.refs));
    ok(daf + ': markers are buttons with a label and reachable by keyboard', on.refs.every((r) => r.role === 'button' && /Ein Mishpat/.test(r.label) && r.tab === 0));
    ok(daf + ': the words and their keys are exactly the usual ones', JSON.stringify(on.words) === JSON.stringify(plain.words), on.words.length + ' vs ' + plain.words.length);
    ok(daf + ': the notes are shown as imported, with their letter', JSON.stringify(on.notes) === JSON.stringify(want.map((m) => m + ':' + m + ' ' + NOTES[m])), JSON.stringify(on.notes));
    ok(daf + ': the margin is marked Hebrew and right to left', on.marginLang === 'he/rtl', on.marginLang);
    if (on.margin) {
      const g = on.grid, m = on.margin;
      ok(daf + ': the margin is on the ' + side + ' edge', side === 'right' ? Math.abs(m.right - g.right) < 2 : Math.abs(m.left - g.left) < 2, JSON.stringify([m.left, m.right, g.left, g.right]));
      ok(daf + ': the margin is about a tenth of the page wide', m.width > g.width * 0.08 && m.width < g.width * 0.12, m.width + ' of ' + g.width);
      ok(daf + ': the gemara stays clear of the margin', side === 'right' ? on.main.right <= m.left : on.main.left >= m.right, JSON.stringify([on.main.left, on.main.right, m.left, m.right]));
    }
    // the link between the word and the note
    await page.hover('#colMain .tw-ref[data-ref="א"]');
    let h = await page.evaluate(snap);
    ok(daf + ': hovering a marker lights it and its note', h.hot.includes('tw-ref:א') && h.hot.some((x) => x.endsWith(':א') && !x.startsWith('tw-ref')), JSON.stringify(h.hot));
    ok(daf + ': and no other note', !h.hot.some((x) => x.endsWith(':ב')), JSON.stringify(h.hot));
    await page.mouse.move(5, 5);
    h = await page.evaluate(snap);
    ok(daf + ': moving away clears it', h.hot.length === 0, JSON.stringify(h.hot));
    await page.focus('#colMain .tw-ref[data-ref="ב"]');
    h = await page.evaluate(snap);
    ok(daf + ': focusing a marker lights its note too', h.hot.some((x) => x.endsWith(':ב') && !x.startsWith('tw-ref')), JSON.stringify(h.hot));
    const off = await open('&traditional=0');
    ok(daf + ': switching the layout off removes markers and margin', !off.margin && off.refs.length === 0);
    await ctx.close();
  }
  // no data: nothing is drawn and the daf keeps its full width
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    await mock(ctx, false);
    const page = await ctx.newPage();
    await page.goto(base + '/gemara.html?tractate=Berakhot&daf=2a&traditional=1');
    await page.waitForSelector('#colMain .w', { timeout: 20000 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(snap);
    ok('no data: no margin and no markers', r.tw && !r.margin && r.refs.length === 0);
    ok('no data: the gemara stays centred on the full page', Math.abs(r.main.left + r.main.width / 2 - (r.grid.left + r.grid.width / 2)) < 2);
    await ctx.close();
  }
  // the shipped data for Berakhot 10b: marker א stands right before אל (אל יעמוד אדם, the Rambam note on standing for prayer) and marker ב before המתפלל, and nothing in the gemara text changes
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    await ctx.route('**/texts/commentary-index.json', (route) => route.fulfill({ contentType: 'application/json', body: '{}' }));
    const page = await ctx.newPage();
    await page.goto(base + '/gemara.html?tractate=Berakhot&daf=10b&traditional=1');
    await page.waitForSelector('#colMain .tw-ref', { timeout: 20000 });
    const r = await page.evaluate(() => {
      const refs = [...document.querySelectorAll('#colMain .tw-ref')];
      const word = (e) => e.nextElementSibling.textContent.replace(/[^\u05D0-\u05EA]/g, '');
      return { first: refs[0].dataset.ref + ':' + word(refs[0]), second: refs[1].dataset.ref + ':' + word(refs[1]), n: refs.length, notes: document.querySelectorAll('.tw-margin-ein p').length };
    });
    ok('Berakhot 10b: marker א stands before אל and ב before המתפלל', r.first === 'א:אל' && r.second === 'ב:המתפלל', JSON.stringify(r));
    ok('Berakhot 10b: every marker has its note', r.n >= 5 && r.n === r.notes, JSON.stringify(r));
    await ctx.close();
  }
  // a second tractate from the all-tractate import: Shabbat 41a has four markers, א before כל (the Rambam note on prohibited relations, כל האוחז באמה), ב before כל (כל העולה מבבל, kings), ג before אכל (ate and did not drink, character traits)
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    await ctx.route('**/texts/commentary-index.json', (route) => route.fulfill({ contentType: 'application/json', body: '{}' }));
    const page = await ctx.newPage();
    await page.goto(base + '/gemara.html?tractate=Shabbat&daf=41a&traditional=1');
    await page.waitForSelector('#colMain .tw-ref', { timeout: 20000 });
    const r = await page.evaluate(() => {
      const refs = [...document.querySelectorAll('#colMain .tw-ref')];
      const word = (e) => e.dataset.ref + ':' + e.nextElementSibling.textContent.replace(/[^\u05D0-\u05EA]/g, '');
      return { words: refs.slice(0, 3).map(word), n: refs.length, notes: document.querySelectorAll('.tw-margin-ein p').length };
    });
    ok('Shabbat 41a: markers א, ב and ג stand before כל, כל and אכל', r.words.join() === 'א:כל,ב:כל,ג:אכל', JSON.stringify(r));
    ok('Shabbat 41a: four markers, each with its note', r.n === 4 && r.notes === 4, JSON.stringify(r));
    await ctx.close();
  }
} finally {
  await b.close();
  srv.close();
}
process.exit(fail ? 1 : 0);
