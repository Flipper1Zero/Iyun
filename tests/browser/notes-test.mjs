// the notes page as a notebook: filing in folders, tags, search, export, and import on a second device with folders and tags intact even when the text is already there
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
  ok('a note can be filed in a folder with tags', /Berakhot/.test(await page.locator('#noteFolder').textContent()) && /shema/.test(await page.locator('#noteTag').textContent()));
  await page.selectOption('#noteFolder', 'Berakhot');
  ok('filtering by folder shows only that folder', (await count()) === 1);
  await page.selectOption('#noteFolder', '');
  await page.fill('#q', 'watches');
  ok('search finds a note by its words', (await bodies()).includes('Watches of the night') && !(await bodies()).includes('Light before'), await bodies());
  await page.fill('#q', '');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportJson')]);
  const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  ok('the export carries each note\'s folder and tags', exported.notes.some((n) => n.organization && n.organization.folder === 'Berakhot' && n.organization.tags.includes('shema')));
  // the open format: every note, a phrase note with its words, and an argument map
  await page.evaluate(() => {
    localStorage.setItem('iyun.daf.pnotes.v1', JSON.stringify({ '2a': [{ id: 'p1', dafId: '2a', start: 'a', end: 'b', quote: 'מאימתי קורין', text: 'on the opening words', created: 1700000000000, updated: 1700000000000 }] }));
    localStorage.setItem('iyun.workspace.flow.v1', JSON.stringify({ 'daf:Berakhot:2a': [{ id: 's1', label: 'the question', parent: null }, { id: 's2', label: 'the answer', parent: 's1' }] }));
  });
  const [openFile] = await Promise.all([page.waitForEvent('download'), page.click('#exportOpen')]);
  const anno = JSON.parse(fs.readFileSync(await openFile.path(), 'utf8'));
  const said = (re) => anno.items.find((a) => a.body.some((x) => re.test(x.value)));
  ok('the open export holds every note and map', openFile.suggestedFilename() === 'iyun-annotations.jsonld' && anno.items.length === 5, String(anno.items.length));
  ok('a phrase note keeps its words and their credit', said(/opening words/).target.selector.exact === 'מאימתי קורין' && /Wikisource/.test(said(/opening words/).target.source['dc:source']));
  ok('a filed note keeps its folder and tags', said(/^shema$/) && said(/^shema$/).body.some((x) => x.value === 'Berakhot' && x.purpose === 'tagging'));
  ok('the map is there as an outline', /- the question\n {2}- the answer/.test(said(/the question/).body[0].value));
  ok('the addresses in the export are the short ones', !/\.html[?#"]/.test(JSON.stringify(anno)) && /\/gemara\?/.test(JSON.stringify(anno)));
  const opened = await page.context().newPage();
  await opened.goto(said(/opening words/).target.source.id);
  ok('its address opens the daf', !!(await opened.waitForSelector('#colMain .w', { timeout: 15000 }).catch(() => null)));
  await opened.close();
  await page.evaluate(() => { localStorage.removeItem('iyun.daf.pnotes.v1'); localStorage.removeItem('iyun.workspace.flow.v1'); });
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
  ok('the second device starts with no folders', !/Berakhot/.test(await other.locator('#noteFolder').textContent()));
  await other.setInputFiles('#importFile', file);
  await other.waitForFunction(() => /Berakhot/.test(document.getElementById('noteFolder').textContent));
  ok('importing brings the folder and tags even though the text was already there', /shema/.test(await other.locator('#noteTag').textContent()));
  // a note whose folder is already set here is left as the person arranged it
  await other.locator('#list details.note-organization').first().locator('summary').click();
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
  await ctx2.close();
  // phrase notes from the daf are listed with the other notes, and editing or deleting one here changes the phrase note itself
  const ctx3 = await browser.newContext({ serviceWorkers: 'block' });
  await ctx3.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('iyun.daf.notes', JSON.stringify({ '2a': 'Plain daf note' }));
      localStorage.setItem('iyun.daf.pnotes.v1', JSON.stringify({ '2a': [{ id: 'p1', dafId: '2a', start: 'w1', end: 'w3', quote: 'מאימתי קורין את שמע', text: 'When does the night start', created: 1, updated: 1 }] }));
      sessionStorage.setItem('seeded', '1');
    }
  });
  const third = await ctx3.newPage();
  const errors3 = [];
  third.on('pageerror', (e) => errors3.push(String(e)));
  await third.goto(BASE + '/notes.html');
  await third.waitForSelector('#list details.note-organization', { timeout: 10000 });
  const titles = await third.$$eval('#list > .card a.grow', (a) => a.map((x) => x.textContent));
  ok('a phrase note is listed with the plain notes', titles.some((t) => /מאימתי/.test(t) && /phrase note/.test(t)) && titles.some((t) => /Berachos 2a$/.test(t)), titles.join(' | '));
  const phraseCard = third.locator('#list > .card', { hasText: 'phrase note' });
  await phraseCard.locator('textarea').fill('When does the night start for shema');
  const edited = await third.evaluate(() => JSON.parse(localStorage.getItem('iyun.daf.pnotes.v1'))['2a'][0].text);
  ok('editing it here changes the phrase note itself', edited === 'When does the night start for shema', edited);
  third.once('dialog', (d) => d.accept());
  await phraseCard.locator('button:has-text("Delete")').click();
  await third.waitForFunction(() => !document.querySelector('#list').textContent.includes('phrase note'));
  const left = await third.evaluate(() => [localStorage.getItem('iyun.daf.pnotes.v1'), localStorage.getItem('iyun.daf.notes')]);
  ok('deleting it here removes only the phrase note', left[0] === '{}' && /Plain daf note/.test(left[1]), left.join(' | '));
  ok('with notes listed, the add-to-sheet button shows', await third.locator('#addSelected').isVisible());
  third.once('dialog', (d) => d.accept());
  await third.locator('#list > .card button:has-text("Delete")').first().click();
  await third.waitForFunction(() => !document.querySelector('#list .card'));
  ok('with no notes, the add-to-sheet button is gone', !(await third.locator('#addSelected').isVisible()));
  ok('no script errors with phrase notes', errors3.length === 0, errors3.join(' | '));
  await ctx3.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
