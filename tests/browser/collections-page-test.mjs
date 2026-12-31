// collections on the notes page: a passage saved in each reader is listed by collection, opens at its line, and can be renamed, removed and brought back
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'collections-'));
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
  ctx.setDefaultTimeout(8000);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + '/notes.html');
  ok('with nothing saved it says how to start', await page.locator('#collectionEmpty').isVisible());

  await page.goto(BASE + '/gemara.html?daf=2b&tool=collections');
  await page.waitForSelector('#toolPanel:not([hidden])');
  await page.getByPlaceholder('Collection name').fill('Zmanim');
  await page.getByRole('button', { name: 'Save passage' }).click();
  await page.goto(BASE + '/book.html?name=Bereishit&category=Tanach&group=Torah&ref=1&seg=3');
  await page.waitForFunction(() => window.IYUN_BOOK && window.IYUN_BOOK.active === 2, null, { timeout: 8000 });
  await page.locator('#appsToggle').click();
  await page.locator('#appsDrawer').getByRole('button', { name: 'Collections' }).click();
  const name = page.getByLabel('Collection name');
  await name.waitFor({ timeout: 5000 });
  await name.fill('Zmanim');
  await page.getByRole('button', { name: 'Save current line' }).click();
  await name.fill('<b>Second</b>');
  await page.getByRole('button', { name: 'Save current line' }).click();
  await page.getByRole('link', { name: 'All collections' }).click();
  await page.waitForSelector('.collection');
  const heads = () => page.locator('.collection summary').allInnerTexts();
  ok('both readers are in one list', (await heads()).join('|') === '<b>Second</b> 1 passage|Zmanim 2 passages', (await heads()).join('|'));
  ok('saved text is never read as html', (await page.locator('.collection b').count()) === 0);
  const group = (n) => page.locator('.collection', { has: page.locator('summary', { hasText: n }) });
  await group('Zmanim').locator('summary').click();
  const links = await group('Zmanim').locator('a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  ok('there is a link for each place', links.length === 2 && links.some((h) => /^gemara\.html\?tractate=Berakhot&daf=2b&phrase=1$/.test(h)) && links.some((h) => /^book\.html\?name=Bereishit&.*ref=1&seg=3$/.test(h)), links.join(' '));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  ok('nothing is wider than a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await page.getByRole('button', { name: 'Rename Zmanim' }).click();
  await page.getByLabel('New name').fill('Times of day');
  await page.keyboard.press('Enter');
  ok('a collection is renamed in both readers', (await heads()).includes('Times of day 2 passages'), (await heads()).join('|'));
  ok('the keyboard is on Undo', (await page.evaluate(() => document.activeElement.textContent)) === 'Undo');
  await page.keyboard.press('Enter');
  ok('and the name can be brought back', (await heads()).includes('Zmanim 2 passages'));

  await page.getByRole('button', { name: /^Remove Berachos 2b, line 1 from Zmanim/ }).click();
  ok('a passage is removed', (await heads()).includes('Zmanim 1 passage'));
  await page.getByRole('button', { name: 'Undo' }).click();
  ok('and brought back', (await heads()).includes('Zmanim 2 passages'));

  const other = await ctx.newPage();
  await other.goto(BASE + '/gemara.html?daf=5a&tool=collections');
  await other.waitForSelector('#toolPanel:not([hidden])');
  await other.getByPlaceholder('Collection name').fill('From another tab');
  await other.getByRole('button', { name: 'Save passage' }).click();
  ok('a passage saved in another tab appears', await page.waitForFunction(() => document.getElementById('collectionList').textContent.includes('From another tab'), null, { timeout: 5000 }).then(() => true, () => false));

  // a name being typed is kept
  await page.locator('.collection summary').evaluateAll((all) => all.forEach((s) => (s.parentNode.open = true)));
  await page.getByRole('button', { name: 'Rename Zmanim' }).click();
  await page.getByLabel('New name').fill('Half typed');
  await page.getByRole('button', { name: /^Remove .* from From another tab/ }).click();
  ok('a name being typed stays when something else changes', (await page.getByLabel('New name').inputValue().catch(() => '')) === 'Half typed');
  await other.getByPlaceholder('Collection name').fill('Saved meanwhile');
  await other.getByRole('button', { name: 'Save passage' }).click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Cancel' }).click();
  ok('leaving the name shows what another tab saved', (await heads()).some((h) => h.startsWith('Saved meanwhile')), (await heads()).join('|'));
  ok('and the keyboard is back on Rename', (await page.evaluate(() => document.activeElement.getAttribute('aria-label'))) === 'Rename Zmanim');

  await page.evaluate(() => { window.IYUN_ITEMS.save = () => { throw new Error('full'); }; });
  await group('Zmanim').locator('summary').evaluate((s) => (s.parentNode.open = true));
  await page.getByRole('button', { name: /^Remove Berachos 2b/ }).click();
  ok('a refused save is said and nothing is lost', /Nothing was changed/.test(await page.locator('#collectionMsg').innerText()) && (await heads()).includes('Zmanim 2 passages'));

  await page.goto(BASE + '/' + links.find((h) => h.startsWith('book.html')));
  ok('the book opens at the saved line', await page.waitForFunction(() => window.IYUN_BOOK && window.IYUN_BOOK.active === 2, null, { timeout: 8000 }).then(() => true, () => false));
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
