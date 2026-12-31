// marking chapters of a chumash or mishnah book learned on its library page, and that a tractate still counts amudim and nothing else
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'chapters-'));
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
  const open = async (tab, name) => {
    await page.goto(BASE + '/index.html');
    await page.evaluate((t) => window.IYUN_OPEN_LIBRARY(t), tab);
    await page.locator('#library .book-button', { hasText: name }).first().click();
    await page.waitForSelector('#libraryBody .detail-grid a');
  };
  const text = () => page.locator('.detail-progress-text').innerText();
  const chapter = (n) => page.locator('#libraryBody .detail-grid button[data-ref="' + n + '"]');
  await open('Tanach', /^Bereishi[ts]/);
  ok('the book starts with nothing learned', (await text()) === '0 of 50 chapters learned · 0%', await text());
  await page.getByRole('button', { name: 'Checklist' }).click();
  const twice = await chapter(6).count();
  await chapter(6).first().click();
  ok('a chapter in two portions is marked in both and counts once', twice === 2 && (await chapter(6).evaluateAll((all) => all.every((b) => b.getAttribute('aria-pressed') === 'true'))) && (await text()) === '1 of 50 chapters learned · 2%', twice + ' ' + (await text()));
  await chapter(1).first().click();
  await chapter(1).first().click();
  ok('a mark can be taken away', (await text()).startsWith('1 of 50'));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.getByRole('button', { name: 'Done' }).click();
  ok('the learned chapter is said in its link', (await page.locator('#libraryBody .detail-grid a[aria-label="6, learned"]').count()) === 2);
  await open('Mishnah', /^(Mishnah )?Bera(khot|chos|chot)/);
  await page.getByRole('button', { name: 'Checklist' }).click();
  await page.locator('#libraryBody .detail-grid button').first().click();
  ok('a mishnah chapter is marked', /^1 of 9 chapters/.test(await text()), await text());
  await open('Talmud', /^Bera(khot|chos|chot)/);
  await page.waitForSelector('.detail-progress-text');
  ok('the tractate still counts amudim, none learned', (await text()) === '0 of 125 amudim learned · 0%', await text());
  await page.getByRole('button', { name: 'Checklist' }).click();
  await chapter('2a').first().click();
  ok('and marks them as before', (await text()).startsWith('1 of 125'), await text());
  const keys = await page.evaluate(() => [JSON.parse(localStorage.getItem('iyun.learned.chapters.v1')), JSON.parse(localStorage.getItem('iyun.progress.berakhot'))]);
  ok('the two are stored apart', Object.keys(keys[0]).sort().join() === 'Genesis,Mishnah Berakhot' && Object.keys(keys[1].learned).join() === '2a', JSON.stringify(keys));

  // Mishnah Brachot is still loading when the tractate of the same name is opened
  await page.goto(BASE + '/index.html');
  let go;
  const held = new Promise((r) => (go = r));
  await page.route('**/texts/b/mishnah-berakhot*', async (r) => (await held, r.continue()));
  await page.evaluate(() => window.IYUN_OPEN_LIBRARY('Mishnah'));
  await page.locator('#library .book-button', { hasText: /^(Mishnah )?Bera(khot|chos|chot)/ }).first().click();
  await page.evaluate(() => window.IYUN_OPEN_LIBRARY('Talmud'));
  await page.locator('#library .book-button', { hasText: /^Bera(khot|chos|chot)/ }).first().click();
  await page.waitForSelector('.detail-progress-text');
  go();
  await page.waitForTimeout(1200);
  ok('a mishnah that arrives late does not change the tractate', (await text()).startsWith('1 of 125') && (await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.progress.berakhot')).total)) === 125, await text());

  // a second device of the same account
  const sign = (c, route, more) => c.request.post(BASE + '/api/auth/' + route, { data: { email: 'learner@example.test', password: 'a long test password 1', ...more }, headers: { origin: BASE } });
  ok('a test account is made', (await sign(ctx, 'signup', { name: 'Learner', ageConfirmed: true })).ok());
  const saved = page.waitForResponse((r) => r.url().includes('/api/state') && r.request().method() === 'PUT' && (r.request().postData() || '').includes('learned.chapters') && r.ok(), { timeout: 15000 }).then(() => true, () => false);
  await page.goto(BASE + '/index.html');
  if (await page.getByRole('button', { name: /^(Add|Yes|Keep)/ }).first().isVisible().catch(() => false)) await page.getByRole('button', { name: /^(Add|Yes|Keep)/ }).first().click();
  ok('the marks are sent to the account', await saved);
  const other = await browser.newContext({ serviceWorkers: 'block' });
  await sign(other, 'signin');
  const p2 = await other.newPage();
  await p2.goto(BASE + '/index.html');
  ok('and reach another device', await p2.waitForFunction(() => /Mishnah Berakhot/.test(localStorage.getItem('iyun.learned.chapters.v1') || ''), null, { timeout: 8000 }).then(() => true, () => false));
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
