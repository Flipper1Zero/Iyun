// the sheet block editor: typing, the slash menu, moving blocks, undo, autosave, file and link round trips, run: node tests/browser/write-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let failed = 0;
function ok(name, cond, detail = '') {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !detail ? '' : '  → ' + detail));
  if (!cond) failed++;
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'write-')),
  },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({
    viewport: { width: 1100, height: 800 },
    acceptDownloads: true,
    permissions: ['clipboard-read', 'clipboard-write'],
    reducedMotion: 'reduce',
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/write.html');
  const texts = () => page.$$eval('.wr-block .wr-text', (ns) => ns.map((n) => n.textContent));
  const types = () => page.$$eval('.wr-block', (ns) => ns.map((n) => n.dataset.type));

  console.log('Typing and the slash menu');
  await page.fill('#wrTitle', 'Shema sheet');
  await page.click('.wr-text');
  await page.keyboard.type('First paragraph');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/');
  ok('typing / at the start of an empty line opens the block menu', await page.isVisible('#wrMenu'));
  await page.keyboard.type('head');
  await page.keyboard.press('Enter');
  ok('choosing Heading 1 turns the line into a heading', (await types()).join() === 'p,h1');
  await page.keyboard.type('A heading');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/');
  await page.keyboard.type('bullet');
  await page.keyboard.press('Enter');
  await page.keyboard.type('one');
  await page.keyboard.press('Enter');
  await page.keyboard.type('two');
  ok('a bulleted list continues on Enter', (await types()).join() === 'p,h1,bullet,bullet', (await types()).join());
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  ok('Enter on an empty bullet ends the list', (await types()).slice(-1)[0] === 'p');

  console.log('Moving blocks and undo');
  await page.focus('[data-type="h1"] .wr-text');
  await page.keyboard.press('Alt+ArrowUp');
  ok('Alt + Up moves the block up', (await types())[0] === 'h1', (await types()).join());
  await page.waitForTimeout(700);
  await page.focus('.wr-text');
  await page.keyboard.press('Control+z');
  ok('Ctrl + Z undoes the move', (await types())[0] === 'p', (await types()).join());
  await page.click('#wrRedo');
  ok('Redo puts it back', (await types())[0] === 'h1');

  console.log('Autosave, file and link round trips');
  await page.waitForTimeout(800);
  await page.reload();
  ok('the sheet is still there after a reload', (await texts()).includes('A heading') && (await page.inputValue('#wrTitle')) === 'Shema sheet');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#wrSave')]);
  const file = await dl.path();
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok('Save file writes the sheet as JSON', saved.iyunSheet === 1 && saved.doc.title === 'Shema sheet');
  await page.click('#wrNew');
  ok('New sheet starts empty', (await page.inputValue('#wrTitle')) === '' && (await texts()).join('') === '');
  await page.setInputFiles('#wrFile', file);
  await page.waitForFunction(() => document.getElementById('wrTitle').value === 'Shema sheet');
  ok('Open file brings the sheet back', (await texts()).includes('A heading'));
  await page.evaluate(() => {
    localStorage.setItem(
      'iyun.sheet.draft',
      JSON.stringify([{ type: 'passage', ref: 'Genesis 1:1', he: 'בראשית', en: 'In the beginning' }])
    );
  });
  await page.reload();
  await page.click('#wrPassages');
  ok('collected passages are added once', (await page.$$('.wr-passage')).length === 1);
  await page.click('#wrPassages');
  ok('adding again does not repeat them', (await page.$$('.wr-passage')).length === 1);
  await page.evaluate(() => {
    navigator.clipboard.writeText = (t) => {
      window.__copied = t;
      return Promise.resolve();
    };
  });
  await page.click('#wrShare');
  await page.waitForFunction(() => window.__copied);
  const link = await page.evaluate(() => window.__copied);
  ok('the share link holds the sheet after a #', /\/write\.html#d=[zp][\w-]+$/.test(link), link.slice(0, 80));
  const other = await ctx.newPage();
  await other.goto(BASE + '/write.html');
  await other.evaluate(() => localStorage.clear());
  await other.goto(link);
  await other.waitForFunction(() => document.getElementById('wrTitle').value === 'Shema sheet');
  ok(
    'opening the link shows the same sheet, with its passage',
    (await other.$$('.wr-passage')).length === 1 &&
      (await other.$$eval('.wr-block .wr-text', (ns) => ns.map((n) => n.textContent))).includes('A heading')
  );

  console.log('Print view');
  await page.emulateMedia({ media: 'print' });
  const hidden = await page.evaluate(() =>
    ['.wr-bar', '.iy-head', '.wr-handle'].every((s) => getComputedStyle(document.querySelector(s)).display === 'none')
  );
  ok('printing hides the toolbar, the site bar and the handles', hidden);
  ok('no script errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? failed + ' check(s) failed' : 'All checks passed');
process.exit(failed ? 1 : 0);
