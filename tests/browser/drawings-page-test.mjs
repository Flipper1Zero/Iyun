// the drawings of an edition stand under the line they belong to, in a book, in the commentary panel and on the daf, at phone width
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const port = await freePort(), BASE = 'http://127.0.0.1:' + port;
const srv = spawn('node', ['--no-warnings', 'server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'drawings-')) }, stdio: 'ignore' });
let n = 0, failed = 0;
const ok = (name, value, detail = '') => { n++; if (!value) failed++; console.log((value ? '  ✓ ' : '  ✗ ') + name + (value || !detail ? '' : ' :: ' + detail)); };
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
const book = (t) => JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names.books[t] + '.json'), 'utf8'));
const shabbat = JSON.parse(fs.readFileSync(path.join(root, 'texts/daf', fs.readdirSync(path.join(root, 'texts/daf')).find((f) => /^shabbat-/.test(f))), 'utf8')).dapim.find((d) => d.dafEn === '85a');
const DAF = { ci: shabbat.tosafot.findIndex((c) => c.pics) };
let browser;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const loaded = (where) => page.waitForFunction((w) => { const i = document.querySelector(w + ' .text-drawings img'); return i && i.naturalWidth > 0; }, where, { timeout: 15000 }).then(() => true, () => false);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const shot = async (name) => { fs.mkdirSync(path.join(root, '.smoke'), { recursive: true }); await page.screenshot({ path: path.join(root, '.smoke', name + '.png') }); };
  // a line of a book, found by its own text
  const kilayim = book('Rambam on Mishnah Kilayim'), [line, pics] = kilayim.drawings.he[0];
  const chapter = kilayim.he.findIndex((c) => [c].flat(9).includes(line));
  await page.goto(BASE + '/book.html?name=' + encodeURIComponent('Rambam on Mishnah Kilayim') + '&category=Mishnah&ref=' + (chapter + 1));
  ok('a book shows the drawing of its line', await loaded('.bk-he'));
  const under = await page.locator('.bk-row', { has: page.locator('.bk-he .text-drawings') }).first().evaluate((r) => [r.querySelector('.verse').textContent, [...r.querySelectorAll('.text-drawings img')].map((i) => i.getAttribute('src'))]);
  const bare = (x) => x.replace(/[^\u05d0-\u05ea]/g, '');
  ok('and it is under the right line', bare(under[0]).includes(bare(line)) && under[1].join() === pics.filter(Boolean).join(), under[0].slice(0, 80));
  ok('the book is not wider than the phone', await fits());
  await page.locator('.bk-he .text-drawings').first().scrollIntoViewIfNeeded();
  await shot('drawings-book');
  const sub = 'Levushei Serad on Shulchan Arukh, Orach Chayim';
  await page.goto(BASE + '/book.html?name=' + encodeURIComponent('Shulchan Arukh, Orach Chayim') + '&category=Halacha&ref=3');
  await page.waitForSelector('#commentToggle:not([hidden])', { state: 'attached' });
  await page.evaluate(() => document.getElementById('commentPanel').hidden && document.getElementById('commentToggle').click());
  await page.selectOption('#commentSelect', sub);
  ok('the commentary panel shows one too', await loaded('#commentBody'));
  ok('with words for a reader who cannot see it', (await page.locator('#commentBody .text-drawings img').first().getAttribute('alt')) === 'Drawing from this edition');
  // an edition whose drawings are only links
  await page.goto(BASE + '/book.html?name=' + encodeURIComponent('Rambam on Mishnah Middot') + '&category=Mishnah&ref=1');
  const said = await page.waitForSelector('.bk-he .text-drawings p', { timeout: 15000 }).then((e) => e.textContent(), () => '');
  ok('a drawing that is not in the file is said to be missing', said === 'This edition has a drawing here that is not shown.', said);
  // tosafot on shabbat 85a
  await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=85a');
  await page.waitForSelector('.cw[data-src="tosafot"][data-ci="' + DAF.ci + '"]', { state: 'attached', timeout: 20000 });
  await page.evaluate((ci) => document.querySelector('.cw[data-src="tosafot"][data-ci="' + ci + '"]').click(), DAF.ci);
  const more = () => page.locator('#xlExpand').textContent();
  const tall = () => page.evaluate(() => { const r = document.querySelector('.xlation').getBoundingClientRect(); return { top: r.top, height: r.height, of: innerHeight }; });
  const folded = await tall();
  ok('a chosen comment does not cover the daf', folded.height < folded.of * 0.4, JSON.stringify(folded));
  ok('the button says there is a drawing', (await more()) === 'Drawing' && (await page.locator('#xlExpand').isVisible()));
  await page.click('#xlExpand');
  ok('and opens it', (await loaded('#xlText')) && (await page.locator('#xlText .text-drawings img').first().isVisible()));
  await page.locator('#xlText .text-drawings').scrollIntoViewIfNeeded().catch(() => {});
  await shot('drawings-daf');
  ok('the daf is not wider than the phone', await fits());
  // three drawings in one comment, on a phone lying on its side
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(BASE + '/gemara.html?tractate=Bava%20Batra&daf=101a');
  await page.waitForSelector('.cw[data-src="tosafot"][data-ci="4"]', { state: 'attached', timeout: 20000 });
  await page.evaluate(() => document.querySelector('.cw[data-src="tosafot"][data-ci="4"]').click());
  await page.click('#xlExpand');
  await loaded('#xlText');
  const open = await tall();
  ok('opened on its side the strip stays on the screen', open.top >= 0 && (await page.evaluate(() => { const t = document.getElementById('xlText'); return t.scrollHeight <= t.clientHeight + 2 || getComputedStyle(t).overflowY === 'auto'; })), JSON.stringify(open));
  // the gemara of sukkah 7b has its own, at the line about a sukkah like a kiln
  const sukkah = JSON.parse(fs.readFileSync(path.join(root, 'texts/daf', fs.readdirSync(path.join(root, 'texts/daf')).find((f) => /^sukkah-/.test(f))), 'utf8')).dapim;
  const own = sukkah.find((d) => d.dafEn === '7b').translations.find((t) => t.pics);
  ok('the drawing of the gemara itself is at its own line', /ככבשן/.test((own?.he || '').replace(/[\u0591-\u05c7]/g, '')) && sukkah.flatMap((d) => d.translations).filter((t) => t.pics).length === 5);
  // on eruvin 9a the phrase begins a line before the one with the drawing
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(BASE + '/gemara.html?tractate=Eruvin&daf=9a');
  await page.waitForFunction(() => /\d+ \/ \d+/.test(document.querySelector('#xlText .xl-count')?.textContent || ''), null, { timeout: 20000 });
  let met = false;
  for (let i = 0; i < 40 && !met; i++) { await page.evaluate(() => document.getElementById('xlNext').click()); met = (await page.locator('#xlText .text-drawings').count()) > 0; }
  ok('the arrows reach the drawing of Eruvin 9a', met, await page.locator('#xlText').innerText());
  ok('no page errors', !errors.length, errors.join(' | '));
} catch (e) { failed++; console.log(e); } finally { await browser?.close(); srv.kill(); }
console.log(failed ? '\n' + failed + ' failed' : '\nall ' + n + ' passed');
process.exit(failed ? 1 : 0);
