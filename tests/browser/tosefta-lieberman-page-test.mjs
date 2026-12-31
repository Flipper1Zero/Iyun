// Lieberman's Tosefta from the shelf to its notes, at phone width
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
const srv = spawn('node', ['--no-warnings', 'server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'tosefta-')) }, stdio: 'ignore' });
let n = 0, failed = 0;
const ok = (name, value, detail = '') => { n++; if (!value) failed++; console.log((value ? '  ✓ ' : '  ✗ ') + name + (value || !detail ? '' : ' :: ' + detail)); };
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
let browser;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // from the shelf, as a reader gets there
  await page.goto(BASE + '/index.html');
  await page.evaluate(() => window.IYUN_OPEN_LIBRARY('Tosefta'));
  await page.locator('#library .book-button', { hasText: 'Berachos (Lieberman)' }).first().click();
  await page.locator('#libraryBody a[href*="book.html"]').first().click();
  await page.waitForFunction(() => /מאמתי קורין/.test(document.body?.innerText));
  ok('the shelf opens the text of the Vienna manuscript', /Berachos \(Lieberman\)/.test(await page.locator('body').innerText()));
  await page.waitForSelector('#commentToggle:not([hidden])', { state: 'attached' });
  const list = await page.locator('#commentSelect option').allTextContents();
  ok('with both sets of notes', ['Brief Commentary', 'Masoret HaTosefta'].every((x) => list.includes(x)), list.join(', '));
  await page.evaluate(() => document.getElementById('commentToggle').click());
  await page.selectOption('#commentSelect', 'Masoret HaTosefta on Berakhot');
  const want = JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names.books['Masoret HaTosefta on Berakhot'] + '.json'), 'utf8')).he[0][0];
  await page.waitForFunction((k) => document.querySelectorAll('#commentBody .comment-he').length === k, want.length, { timeout: 8000 }).catch(() => {});
  ok('the notes of the first halacha stand beside it', (await page.locator('#commentBody .comment-he').allTextContents()).join() === want.join());
  const text = await page.locator('#commentBody').innerText();
  ok('the edition and its license are named', /codex Vienna/.test(text) && /CC-BY/i.test(text), text.slice(-160));
  ok('nothing is wider than the phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.goto(BASE + '/book.html?name=' + 'Brachot' + '&category=Tosefta&ref=1');
  await page.waitForFunction(() => /מאימתי קורין/.test(document.body?.innerText));
  const vilna = await page.locator('#commentSelect option').allTextContents();
  ok('the Vilna Tosefta stays as it was, without these notes', !vilna.some((x) => /Brief Commentary|Masoret/.test(x)), vilna.join(', '));
  await page.goto(BASE + '/index.html');
  const search = async (q) => {
    await page.evaluate((v) => { document.getElementById('openSearch')?.click(); const i = document.getElementById('searchInput'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, q);
    await page.waitForFunction(() => /Berach|Tosefta/.test(document.getElementById('searchResults').textContent), null, { timeout: 6000 }).catch(() => {});
    return page.locator('#searchResults').textContent();
  };
  const both = await search('tosefta berakhot');
  ok('the standard Tosefta is found first', both.includes('(Lieberman)') && /Berachos(?! \(Lieberman\))/.test(both.slice(0, both.indexOf('(Lieberman)') - 9)), both.slice(0, 200));
  ok('the notes are found by the name they show', /Brief Commentary on Tosefta Berachos/.test(await search('Brief Commentary on Tosefta Berachos')));
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser?.close();
  srv.kill();
}
console.log(failed ? n - failed + '/' + n + ' checks passed, ' + failed + ' FAILED' : n + '/' + n + ' checks passed');
process.exit(failed ? 1 : 0);
