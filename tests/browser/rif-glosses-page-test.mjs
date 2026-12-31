// the glosses of the Bach and others in the commentary panel of the Rif, at phone width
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
const srv = spawn('node', ['--no-warnings', 'server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'rif-glosses-')) }, stdio: 'ignore' });
let n = 0, failed = 0;
const ok = (name, value, detail = '') => { n++; if (!value) failed++; console.log((value ? '  ✓ ' : '  ✗ ') + name + (value || !detail ? '' : ' :: ' + detail)); };
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
const pageOf = (title, i) => JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names.books[title] + '.json'), 'utf8')).he[i];
let browser;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + '/book.html?name=' + encodeURIComponent('Rif Berakhot') + '&category=Commentaries&ref=4a');
  await page.waitForSelector('#commentToggle:not([hidden])', { state: 'attached' });
  const list = await page.locator('#commentSelect option').allTextContents();
  ok('the Rif offers the three sets of glosses', ['Hagahot HaBach', 'Hagahot Chavot Yair', 'Hagahot MeAlfas Yashan'].every((x) => list.includes(x)), list.join(', '));
  await page.evaluate(() => document.getElementById('commentToggle').click());
  await page.selectOption('#commentSelect', 'Hagahot HaBach on Rif Berakhot');
  const want = pageOf('Hagahot HaBach on Rif Berakhot', 6).filter(Boolean);
  const drawn = () => page.locator('#commentBody .comment-he').allTextContents();
  await page.waitForFunction((k) => document.querySelectorAll('#commentBody .comment-he').length === k, want.length, { timeout: 8000 }).catch(() => {});
  ok('every gloss of the page is shown, ' + want.length + ' of them', want.length > 1 && (await drawn()).length === want.length, String((await drawn()).length));
  const text = await page.locator('#commentBody').innerText();
  ok('it says they are for the page, not for a line', /not matched to single lines/.test(text) && /Rif (on )?Bera\S+ 4a/.test(text), text.slice(0, 120));
  ok('the edition and its license are named', /Vilna Edition/.test(text) && /Public Domain/i.test(text), text.slice(-140));
  await page.evaluate(() => document.getElementById('commentPanel').scrollIntoView());
  ok('nothing is wider than the phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(BASE + '/gemara.html?daf=2a');
  await page.waitForFunction(() => window.IYUN_LIB);
  const onDaf = await page.evaluate(async () => { await window.IYUN_LIB.load(); return window.IYUN_LIB.commentaries('Berakhot'); });
  ok('the Gemara does not list them', onDaf.length > 5 && !onDaf.some((t) => /Hagahot (HaBach|Chavot|MeAlfas)/.test(t)));
  await page.goto(BASE + '/index.html');
  for (const q of ['hagahot habach on berachos', 'hagahot habach on rif berachos', 'hagahot chavot yair on berachos']) {
    await page.evaluate((v) => window.IYUN_OPEN_SEARCH ? window.IYUN_OPEN_SEARCH(v) : document.getElementById('openSearch')?.click(), q);
    await page.evaluate((v) => { const i = document.getElementById('searchInput'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, q);
    const hit = page.locator('#searchResults', { hasText: /on Rif on Berachos/ });
    ok('the search finds "' + q + '"', await hit.waitFor({ state: 'attached', timeout: 6000 }).then(() => true, () => false), (await page.locator('#searchResults').textContent()).slice(0, 150));
  }
  await page.goto(BASE + '/book.html?name=' + encodeURIComponent('Hagahot MeAlfas Yashan on Yoma') + '&category=Commentaries');
  await page.waitForFunction(() => /[א-ת]{3}/.test(document.querySelector('main')?.innerText || ''));
  ok('a short volume has pages and not chapters', !/Chapter/.test(await page.title() + (await page.locator('body').innerText())), await page.title());
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser?.close();
  srv.kill();
}
console.log(failed ? n - failed + '/' + n + ' checks passed, ' + failed + ' FAILED' : n + '/' + n + ' checks passed');
process.exit(failed ? 1 : 0);
