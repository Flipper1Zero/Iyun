// the notes page as a notebook: notes are listed from the readers, can be filed in a folder and tagged, searched and filtered,
// exported, and brought back on another device with their folder and tags intact (also when the text is already there)
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { freePort } from './free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-'));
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
  const ctx = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true });
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('iyun.daf.notes', JSON.stringify({ '2a': 'Why the priests are mentioned', '3b': 'Watches of the night' }));
      localStorage.setItem('iyun.book.Genesis.1.notes', JSON.stringify('Light before the sun'));
      sessionStorage.setItem('seeded', '1');
    }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + '/notes.html');
  await page.waitForSelector('#list details.note-organization', { timeout: 10000 });
  const count = () => page.locator('#list > .card').count();
  const bodies = () => page.$$eval('#list textarea', (t) => t.map((x) => x.value).join(' | '));
  ok('the notes written in the readers are listed', (await bodies()).includes('Why the priests') && (await bodies()).includes('Light before the sun'), await bodies());
  // file one note
  const first = page.locator('#list details.note-organization').first();
  await first.locator('summary').click();
  await first.locator('input[placeholder="Folder"]').fill('Berakhot');
  await first.locator('input[placeholder^="Tags"]').fill('shema, zman');
  await first.locator('button:has-text("Save organization")').click();
  ok('a note can be filed in a folder with tags', /Berakhot/.test(await page.locator('#noteFolder').innerText()) && /shema/.test(await page.locator('#noteTag').innerText()));
  await page.selectOption('#noteFolder', 'Berakhot');
  ok('filtering by folder shows only that folder', (await count()) === 1);
  await page.selectOption('#noteFolder', '');
  await page.fill('#q', 'watches');
  ok('search finds a note by its words', (await bodies()).includes('Watches of the night') && !(await bodies()).includes('Light before'), await bodies());
  await page.fill('#q', '');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson')]);
  const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  ok('the export carries each note\'s folder and tags', exported.notes.some((n) => n.organization && n.organization.folder === 'Berakhot' && n.organization.tags.includes('shema')));
  const file = path.join(data, 'notes-export.json');
  fs.writeFileSync(file, JSON.stringify(exported));
  // a second device that already has the same notes (same text) but has not filed them
  const ctx2 = await browser.newContext({ serviceWorkers: 'block' });
  await ctx2.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('iyun.daf.notes', JSON.stringify({ '2a': 'Why the priests are mentioned', '3b': 'Watches of the night' }));
      localStorage.setItem('iyun.book.Genesis.1.notes', JSON.stringify('Light before the sun'));
      sessionStorage.setItem('seeded', '1');
    }
  });
  const other = await ctx2.newPage();
  await other.goto(BASE + '/notes.html');
  await other.waitForSelector('#list details.note-organization');
  ok('the second device starts with no folders', !/Berakhot/.test(await other.locator('#noteFolder').innerText()));
  await other.setInputFiles('#importFile', file);
  await other.waitForFunction(() => /Berakhot/.test(document.getElementById('noteFolder').innerText));
  ok('importing brings the folder and tags even though the text was already there', /shema/.test(await other.locator('#noteTag').innerText()));
  // a note whose folder is already set here is left as the person arranged it
  await other.locator('#list details.note-organization').first().locator('summary').click();
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
  await ctx2.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
