// words of a verse or a mishnah typed in the site search: the match says its book, line and edition and opens on that line, needs the built index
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'verses-'));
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
function ok(name, cond, detail = '') {
  total++;
  if (cond) console.log('  ✓ ' + name);
  else {
    failed++;
    console.log('  ✗ ' + name + (detail ? ' :: ' + detail : ''));
  }
}
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  ctx.setDefaultTimeout(10000);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + '/index.html#search');
  const group = page.locator('#searchResults [aria-label="Tanach and Mishnah"]'), hits = group.locator('a');
  const settled = () => page.waitForFunction(() => { const g = document.querySelector('#searchResults [aria-label="Tanach and Mishnah"]'); return g && (g.querySelector('a') || /^No /.test(g.querySelector('p')?.textContent)); });
  const ask = async (q) => { await page.fill('#searchInput', q); await settled(); };
  await ask('בראשית ברא אלהים');
  ok('a verse is found from plain typing', /1:1$/.test(await hits.first().locator('strong').innerText()), await group.innerText());
  ok('with its edition', (await hits.first().locator('small').innerText()) === 'Tanach · Miqra according to the Masorah', await hits.first().locator('small').innerText());
  const box = await hits.first().locator('mark').boundingBox();
  ok('the found words can be seen on a phone', box && box.width > 60, JSON.stringify(box));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await ask('והאיש משה ענו מאד');
  ok('the link names the line', /name=Bamidbar&category=Tanach&ref=12&group=Torah&seg=3$/.test(await hits.first().getAttribute('href')), await hits.first().getAttribute('href'));
  await hits.first().click();
  await page.waitForSelector('.verse[data-segment="2"], .bk-row[data-segment="2"]');
  ok('and the book opens on it', await page.waitForFunction(() => document.querySelector('.verse[data-segment="2"].active, .verse[data-segment="2"].selected, .bk-row[data-segment="2"].active') || document.querySelector('[data-segment="2"].active, [data-segment="2"][aria-current]'), null, { timeout: 6000 }).then(() => true, () => false));
  await page.goto(BASE + '/index.html#search');
  await ask('על שלשה דברים העולם עומד');
  ok('a mishnah is found', /^Pirkei Avo[ts] 1:2$/.test(await hits.first().locator('strong').innerText()), await group.innerText());
  await ask('ויאמר משה');
  ok('six are shown first', (await hits.count()) === 6);
  await group.getByRole('option', { name: 'Show more matches' }).click();
  ok('and twenty more when asked', await page.waitForFunction(() => document.querySelectorAll('#searchResults [aria-label="Tanach and Mishnah"] a').length === 26).then(() => true, () => false));
  // the connection drops on the next page of matches
  await page.route('**/search-books/*/t/**', (r) => r.abort());
  await page.evaluate(() => { document.querySelector('.verse-more').dataset.old = '1'; });
  let failed1 = false;
  for (let i = 0; i < 12 && !failed1; i++) {
    await group.getByRole('option', { name: 'Show more matches' }).click();
    failed1 = await page.waitForFunction(() => /could not be loaded/.test(document.querySelector('#searchResults [aria-label="Tanach and Mishnah"]').innerText), null, { timeout: 1500 }).then(() => true, () => false);
  }
  ok('a lost connection is said', failed1);
  const was = await hits.count();
  await page.unroute('**/search-books/*/t/**');
  await group.getByRole('option', { name: 'Show more matches' }).click();
  ok('and the search goes on from there', await page.waitForFunction((n) => { const g = document.querySelector('#searchResults [aria-label="Tanach and Mishnah"]'); return g.querySelectorAll('a').length > n && !/could not/.test(g.innerText); }, was).then(() => true, () => false), was + ' ' + (await hits.count()));
  const more = group.getByRole('option', { name: 'Show more matches' });
  for (let i = 0; i < 20 && (await more.count()); i++) {
    const had = await hits.count();
    await more.click();
    await page.waitForFunction((n) => { const g = document.querySelector('#searchResults [aria-label="Tanach and Mishnah"]'); return g.querySelectorAll('a').length > n || !g.querySelector('button'); }, had);
  }
  const all = await page.evaluate(async () => (await (await window.IYUN_DAF_SEARCH.searchBooks('ויאמר משה')).more(5000)).length);
  ok('until every match is shown', (await hits.count()) === all && all > 26, (await hits.count()) + ' of ' + all);
  ok('no line is listed twice', await hits.evaluateAll((all) => new Set(all.map((a) => a.href)).size === all.length));
  await ask('זזז גגג טטט');
  ok('nothing found is said plainly', /^No matches in Tanach or Mishnah\.$/.test(await group.locator('p').innerText()), await group.innerText());
  await page.fill('#searchInput', 'א ב');
  ok('single letters are not called missing', await page.waitForFunction(() => /at least two letters/.test(document.querySelector('#searchResults [aria-label="Tanach and Mishnah"]')?.innerText)).then(() => true, () => false));
  await page.fill('#searchInput', 'בראשית');
  await page.fill('#searchInput', 'והאיש משה ענו');
  await settled();
  await page.waitForTimeout(800);
  ok('only the last thing typed is answered', (await hits.count()) === 1 && (await group.count()) === 1, String(await hits.count()));
  ok('the Talmud results are still there', (await page.locator('#searchResults [aria-label="Talmud"] a').count()) > 0);
  ok('nothing is wider than a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // the verses arrive after a daf was chosen with the keyboard
  let go;
  const held = new Promise((r) => (go = r));
  await page.route('**/search-books/**', async (r) => (await held, r.continue()));
  await page.goto(BASE + '/index.html#search');
  await page.fill('#searchInput', 'מאימתי קורין');
  await page.waitForSelector('#searchResults a.talmud-hit');
  await page.keyboard.press('ArrowDown');
  const picked = () => page.locator('#searchResults [aria-selected="true"]').getAttribute('href');
  const before = await picked();
  go();
  await hits.first().waitFor();
  ok('results that arrive above do not move the choice', /gemara\.html/.test(before) && (await picked()) === before, before + ' / ' + (await picked()));
  await page.unroute('**/search-books/**');
  await page.route('**/search-books/**', (r) => r.fulfill({ status: 404, body: '' }));
  // going to the same address keeps the page, and what it already loaded of the index could answer this search
  await page.reload();
  await page.fill('#searchInput', 'בראשית ברא');
  ok('a missing index is said', await page.waitForFunction(() => /not available here/.test(document.querySelector('#searchResults [aria-label="Tanach and Mishnah"] p')?.textContent)).then(() => true, () => false));
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
