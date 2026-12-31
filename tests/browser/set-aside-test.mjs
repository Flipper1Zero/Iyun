// the set-aside copies on the notes page: shown only when there are some, downloaded as a file, used or deleted only after a second press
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'aside-'));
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
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, acceptDownloads: true });
  ctx.setDefaultTimeout(8000);
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const KEY = 'iyun.sets.v1', SLOT = 'iyun.stash.guest.iyun.sets.v1.guest';
  const get = (k) => page.evaluate((x) => localStorage.getItem(x), k);
  const set = (id, title) => JSON.stringify({ v: 1, sets: [{ id, title, updated: '', cards: [] }] });
  await page.goto(BASE + '/notes.html');
  await page.waitForTimeout(500);
  ok('nothing is shown when nothing was set aside', await page.locator('#setAside').isHidden());
  await page.evaluate(([k, a, s, b]) => { localStorage.setItem(k, a); localStorage.setItem(s, b); }, [KEY, set('s', 'In use'), SLOT, set('s', '<img src=x>')]);
  await page.reload();
  await page.waitForSelector('#setAsideList li');
  ok('the copy is named in plain words', (await page.locator('#setAsideList h3').innerText()) === 'Study sets');
  if (process.env.SHOT) await page.locator('#setAside').screenshot({ path: process.env.SHOT });
  const wait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download: Study sets' }).click();
  const file = JSON.parse(fs.readFileSync(await (await wait).path(), 'utf8'));
  ok('the download holds the copy', file.key === KEY && file.value.sets[0].title === '<img src=x>');
  await page.getByRole('button', { name: 'Use this copy: Study sets' }).click();
  ok('using it asks first, with the keyboard on Cancel', (await get(KEY)).includes('In use') && (await page.evaluate(() => document.activeElement.textContent)) === 'Cancel');
  await page.keyboard.press('Escape');
  ok('Escape goes back to the button that was pressed', (await page.evaluate(() => document.activeElement.textContent)) === 'Use this copy');
  await page.getByRole('button', { name: 'Use this copy: Study sets' }).click();
  await page.getByRole('button', { name: /^Use it/ }).click();
  ok('the two copies change places', (await get(KEY)).includes('<img') && (await get(SLOT)).includes('In use'));
  await page.getByRole('button', { name: 'Delete: Study sets' }).click();
  ok('deleting asks first', !!(await get(SLOT)));
  await page.getByRole('button', { name: /^Delete it/ }).click();
  ok('and then deletes only the copy', (await get(SLOT)) === null && (await get(KEY)).includes('<img'));
  ok('it says so', (await page.locator('#setAsideMsg').innerText()) === 'Deleted.');
  // a set that is open in another tab while its copy is put in use
  const cards = (id, title) => JSON.stringify({ v: 1, sets: [{ id, title, updated: '', cards: [{ id: 'c', t: title + ' term', d: 'meaning', star: false }] }] });
  const word = (w) => JSON.stringify([{ id: w, head: w, form: w, gloss: 'meaning' }]);
  await page.evaluate(([k, a, s, b, w1, w2]) => {
    localStorage.setItem(k, a);
    localStorage.setItem(s, b);
    localStorage.setItem('iyun.words.v1', w1);
    localStorage.setItem('iyun.stash.guest.iyun.words.v1.guest', w2);
  }, [KEY, cards('s', 'First'), SLOT, cards('s', 'Second'), word('oldword'), word('newword')]);
  const tab = await ctx.newPage();
  tab.on('pageerror', (e) => errors.push(String(e)));
  await tab.goto(BASE + '/sets.html');
  const openSet = (name) => tab.getByRole('button', { name }).click();
  await openSet(/^First/);
  await page.reload();
  for (const name of ['Study sets', 'My words']) {
    await page.getByRole('button', { name: 'Use this copy: ' + name }).click();
    await page.getByRole('button', { name: /^Use it/ }).click();
  }
  ok('the lists on the page show the copy at once', /newword/.test(await page.locator('#wordList').innerText()) && !/oldword/.test(await page.locator('#wordList').innerText()));
  await tab.getByRole('button', { name: 'Star', exact: true }).click();
  ok('a star in the other tab does not write over the copy', (await get(KEY)).includes('Second term') && (await get(SLOT)).includes('First term') && /changed in another tab/.test(await tab.locator('body').innerText()), await get(KEY));
  await tab.locator('#ss-mode-edit').click();
  await tab.getByRole('button', { name: 'Save changes' }).click();
  ok('nor does saving an edit', (await get(KEY)).includes('Second term') && /changed in another tab/.test(await tab.locator('body').innerText()));
  await tab.locator('#ss-back').click();
  await openSet(/^Second/);
  await tab.getByRole('button', { name: 'Star', exact: true }).click();
  ok('opened again, a star is saved', JSON.parse(await get(KEY)).sets[0].cards[0].star === true);
  ok('nothing is wider than a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
