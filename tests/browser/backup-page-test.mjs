// the study backup on the notes page: download in one browser, restore in another, and the tools' own pages show the work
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-'));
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
  const lesson = (id, title) => ({ id, title, blocks: [{ type: 'note', text: 'Start here' }], at: 1 });
  const open = async (seed) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '/notes.html');
    await page.evaluate((s) => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), seed);
    return { ctx, page, errors };
  };
  const report = (page) => page.locator('#backupReport').innerText();
  const settled = (page) => page.waitForFunction(() => { const t = document.getElementById('backupMsg').textContent; return t && t !== 'Working…'; });

  const a = await open({ 'iyun.lessons.v1': [lesson('l1', 'Shema in the evening')], 'iyun.words.v1': [{ id: 'w1', form: 'מאימתי', head: 'מאימתי', gloss: 'from when', at: 1 }], 'iyun.daf.notes': { '2a': 'private note' } });
  const down = a.page.waitForEvent('download');
  await a.page.click('#backupSave');
  const file = path.join(data, 'backup.json');
  const got = await down;
  await got.saveAs(file);
  ok('the file name has the day', /^iyun-study-backup-\d{4}-\d\d-\d\d\.json$/.test(got.suggestedFilename()), got.suggestedFilename());
  ok('the page says what is in the file', /My words: 1/.test(await report(a.page)) && /Lessons: 1/.test(await report(a.page)), await report(a.page));
  ok('notes stay with their own export', !fs.readFileSync(file, 'utf8').includes('private note'));

  const b = await open({ 'iyun.lessons.v1': [lesson('l2', 'Already here')] });
  await b.page.setInputFiles('#backupFile', file);
  await settled(b.page);
  ok('the second browser says what was added', /Lessons: 1 added/.test(await report(b.page)) && /My words: 1 added/.test(await report(b.page)), await report(b.page));
  ok('the restored word is in the list without a reload', /from when/.test(await b.page.locator('#wordList').innerHTML()));
  await b.page.setInputFiles('#backupFile', file);
  await b.page.waitForFunction(() => /Nothing new/.test(document.getElementById('backupMsg').textContent));
  ok('the same file again adds nothing', /Lessons: 1 already here/.test(await report(b.page)), await report(b.page));
  const before = await b.page.evaluate(() => JSON.stringify(localStorage));
  const bad = path.join(data, 'bad.json');
  fs.writeFileSync(bad, '{"format":"iyun-ba');
  await b.page.setInputFiles('#backupFile', bad);
  await b.page.waitForFunction(() => /damaged/.test(document.getElementById('backupMsg').textContent));
  ok('a damaged file changes nothing', (await b.page.evaluate(() => JSON.stringify(localStorage))) === before);
  ok('the buttons work again after an error', (await b.page.locator('#backupSave').isEnabled()) && (await b.page.locator('#backupFile').isEnabled()));
  await b.page.locator('#backupSave').focus();
  await b.page.keyboard.press('Tab');
  ok('the file field can be reached with the keyboard and shows a ring', await b.page.evaluate(() => document.activeElement.id === 'backupFile' && getComputedStyle(document.querySelector('.backup-pick')).outlineStyle === 'solid'));
  ok('nothing is wider than a phone', await b.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await b.page.goto(BASE + '/lesson.html');
  await b.page.waitForSelector('#ls-list li');
  const list = await b.page.locator('#ls-list').innerText();
  ok('the lesson page shows both lessons', /Shema in the evening/.test(list) && /Already here/.test(list), list);

  const c = await open({});
  await c.page.click('#backupSave');
  await settled(c.page);
  ok('an empty browser downloads no file and says so', /nothing to back up/.test(await c.page.locator('#backupMsg').innerText()));
  await c.page.route('**/bechina.js', (r) => r.abort());
  await c.page.reload();
  await c.page.click('#backupSave');
  await settled(c.page);
  ok('a file that does not load is said plainly', /could not load/.test(await c.page.locator('#backupMsg').innerText()));
  await c.page.unroute('**/bechina.js');
  await c.page.click('#backupSave');
  await c.page.waitForFunction(() => /nothing to back up/.test(document.getElementById('backupMsg').textContent));
  ok('and trying again works', true);
  ok('no script errors', !a.errors.length && !b.errors.length && !c.errors.length, [...a.errors, ...b.errors, ...c.errors].join(' | '));
  if (process.env.SHOT) { await b.page.goto(BASE + '/notes.html#backup'); await b.page.setInputFiles('#backupFile', file); await settled(b.page); await b.page.locator('#backupReport').scrollIntoViewIfNeeded(); await b.page.screenshot({ path: process.env.SHOT }); }
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
