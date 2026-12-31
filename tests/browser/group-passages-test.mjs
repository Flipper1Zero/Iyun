// study groups: a passage saved in a local group remembers its daf, and a group's discussion finds the messages of the passage however many newer ones there are elsewhere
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'groups-'));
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
const NET = 'iyun.daf.networks.v1';
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const open = async (daf, tool) => {
    await page.goto(BASE + '/gemara.html?daf=' + daf + '&tool=' + tool);
    await page.waitForSelector('#toolPanel:not([hidden])');
  };
  const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), NET);
  await open('2a', 'networks');
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ 'Night seder': [3] })), NET);
  await page.reload();
  await page.waitForSelector('.group-passage');
  ok('an old entry without a daf says so and is not a link', (await page.locator('.group-passage').innerText()).startsWith('Saved without its daf, line 4') && (await page.locator('.group-passage a').count()) === 0);
  await page.getByRole('button', { name: 'Add current passage' }).click();
  await page.getByRole('button', { name: 'Add current passage' }).click();
  const list = (await saved())['Night seder'];
  ok('the passage is kept once, with its daf and its words', list.length === 2 && list[1].id === '2a' && list[1].tractate === 'Berakhot' && !!list[1].text, JSON.stringify(list));
  await open('5b', 'networks');
  const link = page.locator('.group-passage a');
  ok('on another daf it still names 2a', /2a · /.test(await link.innerText()), await link.innerText());
  await link.click();
  await page.waitForFunction(() => window.IYUN_READER && window.IYUN_READER.daf().dafEn === '2a');
  ok('and opens 2a at that line', (await page.evaluate(() => window.IYUN_READER.segment())) === list[1].segment);
  await open('2a', 'networks');
  await page.getByRole('button', { name: /^Remove Saved without/ }).click();
  ok('an entry can be removed', (await saved())['Night seder'].length === 1 && typeof (await saved())['Night seder'][0] === 'object');
  ok('the keyboard is on Undo afterwards', (await page.evaluate(() => document.activeElement.textContent)) === 'Undo');
  await page.keyboard.press('Enter');
  ok('and brought back where it was', (await saved())['Night seder'].length === 2 && (await saved())['Night seder'][0] === 3);
  await page.evaluate(() => window.IYUN_READER.openDaf('5b'));
  await page.waitForFunction(() => window.IYUN_READER.daf().dafEn === '5b');
  await page.locator('.group-passage a').click();
  ok('a passage opens its own daf when the reader has moved on under the panel', await page.waitForFunction(() => window.IYUN_READER?.daf().dafEn === '2a', null, { timeout: 8000 }).then(() => true, () => false));
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ Odd: [{ id: 'shabbat:', segment: 1 }, null, { id: 5 }] })), NET);
  await open('2a', 'networks');
  ok('damaged entries are listed and can be removed', (await page.locator('.group-passage').count()) === 3);
  ok('nothing is wider than a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // the discussion of one passage in a busy group
  const call = (method, where, body) => ctx.request.fetch(BASE + '/api/' + where, { method, data: body, headers: { origin: BASE } });
  const up = await call('POST', 'auth/signup', { name: 'Avi', email: 'avi@example.test', password: 'a long test password 1', ageConfirmed: true });
  ok('a test account is made', up.ok(), await up.text());
  const room = (await (await call('POST', 'rooms', { name: 'Busy group' })).json()).room;
  const say = (ref, body) => call('POST', 'rooms/' + room.id + '/messages', { ref, body });
  ok('a message on 2a is posted', (await say('Berakhot 2a:0', 'The early one')).ok());
  let sent = 0;
  for (let i = 0; i < 105; i += 15) sent += (await Promise.all(Array.from({ length: 15 }, (_, n) => say('Berakhot 9a:0', 'later ' + (i + n))))).filter((r) => r.ok()).length;
  ok('105 newer messages are on another daf', sent === 105, String(sent));
  await open('2a', 'chavruta');
  await page.waitForSelector('text=Shared discussion for');
  const seen = await page.waitForSelector('text=The early one', { timeout: 8000 }).then(() => true, () => false);
  ok('the older message still shows on its passage', seen);
  ok('and messages of the other daf do not', !(await page.locator('#toolContent').innerText()).includes('later 1'));
  const second = (await (await call('POST', 'rooms', { name: 'Other group' })).json()).room;
  await page.reload();
  await page.waitForSelector('text=Shared discussion for');
  const pick = page.locator('#toolContent select');
  await pick.selectOption(room.id);
  await page.waitForSelector('text=The early one');
  await page.route('**/api/rooms/' + second.id + '/messages*', (r) => r.abort());
  await pick.selectOption(second.id);
  await page.waitForFunction(() => /fetch|failed|connection/i.test(document.getElementById('toolContent').innerText), null, { timeout: 5000 }).catch(() => {});
  ok('one group’s messages never stay under another', !(await page.locator('#toolContent').innerText()).includes('The early one'));
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
