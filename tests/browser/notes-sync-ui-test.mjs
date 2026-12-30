// notes sync in real browsers against the node server: two devices (separate browser profiles) on one account changing the same and different notes, offline edits, the conflict screen, two tabs on one device, and a second account on the same server, run: node tests/browser/notes-sync-ui-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
if (!fs.existsSync(path.join(root, 'texts/names.json'))) {
  console.error('The library is missing. Run: npm run build');
  process.exit(1);
}
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? '  → ' + d : ''));
};
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-sync-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch();
const errors = [];
const DAF = 'iyun.daf.notes';
async function device() {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE + '/notes.html');
  await page.waitForFunction(() => window.IYUN_CLOUD && window.IYUN_CLOUD.ready);
  await page.evaluate(() => window.IYUN_CLOUD.ready);
  return { ctx, page };
}
// a sync that may reload the page when it brings in changes
async function sync(p) {
  try {
    await p.evaluate(() => window.IYUN_CLOUD.sync());
  } catch (e) {
    if (!/context was destroyed|navigation/i.test(String(e))) throw e;
  }
  // the reload can start a moment after the evaluate returns (Firefox is slower to begin it), so wait out a short quiet period and start again if the page navigates meanwhile
  for (let i = 0; i < 20; i++) {
    try {
      await p.waitForLoadState('load');
      await p.waitForFunction(() => window.IYUN_CLOUD && window.IYUN_CLOUD.ready);
      await p.evaluate(() => window.IYUN_CLOUD.ready);
      await p.waitForTimeout(400);
      await p.evaluate(() => 1);
      return;
    } catch (e) {
      if (!/context was destroyed|navigation/i.test(String(e))) throw e;
    }
  }
}
const notes = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), DAF);
const setNotes = (p, v) => p.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify(x)), [DAF, v]);
try {
  const A = await device();
  await A.page.evaluate(() => window.IYUN_CLOUD.signUp('Dev A', 'notes-sync@example.test', 'correct horse battery', true));
  await A.page.reload();
  await A.page.waitForFunction(() => window.IYUN_CLOUD.user);
  const B = await device();
  await B.page.evaluate(() => window.IYUN_CLOUD.signIn('notes-sync@example.test', 'correct horse battery'));
  await B.page.reload();
  await B.page.waitForFunction(() => window.IYUN_CLOUD.user);

  console.log('different notes on two devices');
  await setNotes(A.page, { '2a': 'from A' });
  await sync(A.page);
  await setNotes(B.page, { '3b': 'from B' });
  await sync(B.page);
  await sync(A.page);
  const nA = await notes(A.page),
    nB = await notes(B.page);
  ok('both devices end up with both notes', nA['2a'] === 'from A' && nA['3b'] === 'from B' && nB['2a'] === 'from A' && nB['3b'] === 'from B', JSON.stringify([nA, nB]));
  ok('no conflict screen', (await A.page.locator('#noteConflicts').isHidden()) && (await B.page.locator('#noteConflicts').isHidden()));

  console.log('the same note, one device offline');
  await A.ctx.setOffline(true);
  await setNotes(A.page, { ...(await notes(A.page)), '2a': 'A edited offline' });
  let offlineErr = false;
  await A.page.evaluate(() => window.IYUN_CLOUD.sync()).catch(() => (offlineErr = true));
  ok('syncing offline fails quietly and keeps the edit', (await notes(A.page))['2a'] === 'A edited offline');
  await setNotes(B.page, { ...(await notes(B.page)), '2a': 'B edited online' });
  await sync(B.page);
  await A.ctx.setOffline(false);
  await sync(A.page);
  await A.page.goto(BASE + '/notes.html');
  await A.page.waitForSelector('#noteConflicts:not([hidden])', { timeout: 10000 });
  const boxes = await A.page.$$eval('#noteConflicts .nc-version textarea', (l) => l.map((t) => t.value));
  ok('the conflict screen shows both versions', boxes.includes('A edited offline') && boxes.includes('B edited online'), JSON.stringify(boxes));
  ok('the note on this device is still the typed one', (await notes(A.page))['2a'] === 'A edited offline');
  ok('the account page counts it', await (async () => {
    await A.page.goto(BASE + '/account.html');
    await A.page.waitForSelector('#acctNotesCard:not([hidden])', { timeout: 10000 });
    return /1 note/.test(await A.page.textContent('#acctNotesMsg'));
  })());
  await A.page.goto(BASE + '/notes.html');
  await A.page.waitForSelector('#noteConflicts:not([hidden])');
  await A.page.fill('#noteConflicts textarea:not([readonly])', 'unsaved combination');
  await A.page.evaluate(() => {
    const storage = JSON.parse(localStorage.getItem('iyun.daf.notes'));
    storage['2a'] = 'changed in a second tab';
    localStorage.setItem('iyun.daf.notes', JSON.stringify(storage));
  });
  await A.page.click('#noteConflicts button:has-text("Save the combined note")');
  await A.page.waitForSelector('#noteConflicts [role=alert]', { timeout: 5000 });
  ok('a stale decision preserves the local edit and the unsent combination',
    (await notes(A.page))['2a'] === 'changed in a second tab' &&
    (await A.page.inputValue('#noteConflicts textarea:not([readonly])')) === 'unsaved combination');
  // combine them
  await A.page.fill('#noteConflicts textarea:not([readonly])', 'A edited offline\n\nB edited online');
  await A.page.click('#noteConflicts button:has-text("Save the combined note")');
  await A.page.waitForSelector('#noteConflicts', { state: 'hidden', timeout: 10000 });
  ok('combined text saved on this device', (await notes(A.page))['2a'] === 'A edited offline\n\nB edited online');
  await sync(B.page);
  ok('and arrives on the other device', (await notes(B.page))['2a'] === 'A edited offline\n\nB edited online');
  ok('where nothing is waiting', await B.page.locator('#noteConflicts').isHidden());

  console.log('deleting');
  await setNotes(B.page, { '2a': (await notes(B.page))['2a'] });
  await sync(B.page);
  await sync(A.page);
  ok('a deleted note leaves the other device too', !('3b' in (await notes(A.page))));
  ok('and stays gone after more syncs', await (async () => {
    await sync(A.page);
    await sync(B.page);
    return !('3b' in (await notes(A.page))) && !('3b' in (await notes(B.page)));
  })());

  console.log('two tabs on one device');
  const t1 = B.page,
    t2 = await B.ctx.newPage();
  t2.on('pageerror', (e) => errors.push(e.message));
  await t1.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await t2.goto(BASE + '/gemara.html?tractate=Berakhot&daf=3b');
  await t1.waitForSelector('#colMain .w', { timeout: 20000 });
  await t2.waitForSelector('#colMain .w', { timeout: 20000 });
  const type = (p, text) =>
    p.evaluate((t) => {
      const box = document.getElementById('notes');
      box.value = t;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
  await type(t1, 'tab one note on 2a');
  await type(t2, 'tab two note on 3b');
  await type(t1, 'tab one note on 2a, edited');
  const both = await notes(t1);
  ok('notes typed in two tabs on different dafs both survive', both['2a'] === 'tab one note on 2a, edited' && both['3b'] === 'tab two note on 3b', JSON.stringify(both));

  console.log('a second account on the same server');
  const C = await device();
  await C.page.evaluate(() => window.IYUN_CLOUD.signUp('Dev C', 'other-person@example.test', 'correct horse battery', true));
  await C.page.reload();
  await C.page.waitForFunction(() => window.IYUN_CLOUD.user);
  await setNotes(C.page, { '2a': 'C private' });
  await sync(C.page);
  const seen = await C.page.evaluate(() => fetch('/api/notes').then((r) => r.json()));
  ok('the other account holds only its own note', seen.items.length === 1 && seen.items[0].value === 'C private', JSON.stringify(seen).slice(0, 200));
  ok('and has no conflicts', await C.page.locator('#noteConflicts').isHidden());

  console.log('a page opened with no connection joins in when it is back (BUG-08)');
  // the same account in a browser of its own, so no other tab can do the saving
  const alone = await browser.newContext({ serviceWorkers: 'block', storageState: { cookies: (await C.ctx.storageState()).cookies, origins: [] } }),
    late = await alone.newPage();
  let down = true;
  await late.route('**/api/**', (r) => (down ? r.abort() : r.continue()));
  await late.goto(BASE + '/gemara.html?daf=2a');
  await late.waitForFunction(() => window.IYUN_CLOUD && window.IYUN_CLOUD.ready);
  await late.evaluate(() => window.IYUN_CLOUD.ready);
  ok('with no connection there is no account on the page', await late.evaluate(() => !window.IYUN_CLOUD.available && !window.IYUN_CLOUD.user));
  await setNotes(late, { '4a': 'written with no connection' });
  down = false;
  await late.evaluate(() => window.dispatchEvent(new Event('online')));
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    up = await C.page.evaluate(() => fetch('/api/notes').then((r) => r.json()).then((r) => r.items.some((n) => n.value === 'written with no connection')));
    if (!up) await new Promise((r) => setTimeout(r, 250));
  }
  ok('what was written meanwhile is saved to the account', up);
  // bringing in the account's other notes can reload the page, so it is read once that has settled
  let kept = null;
  for (let i = 0; i < 40 && !kept; i++) {
    kept = await notes(late).then((v) => (v['4a'] && v['2a'] ? v : null), () => null);
    if (!kept) await new Promise((r) => setTimeout(r, 250));
  }
  ok('it is still on this device, beside the note the account already had', !!kept && kept['4a'] === 'written with no connection' && kept['2a'] === 'C private', JSON.stringify(kept));
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  ok('test ran to the end', false, String(e && e.stack ? e.stack : e));
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
