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
    permissions: browser.browserType().name() === 'chromium' ? ['clipboard-read', 'clipboard-write'] : [], // other engines reject clipboard-read as a permission name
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

  console.log('Adding a source by its reference');
  const note = () => page.textContent('#wrCiteNote');
  await page.click('#wrCite button[type=submit]');
  ok('an empty reference box asks for a reference', /Type a reference/.test(await note()));
  await page.fill('#wrCiteInput', 'Bereishit 1:1');
  await page.press('#wrCiteInput', 'Enter');
  await page.waitForFunction(() => /Added|Nothing|could not/.test(document.getElementById('wrCiteNote').textContent), null, { timeout: 15000 });
  const cited = await page.$$eval('.wr-passage', (ns) =>
    ns.map((n) => ({ ref: n.querySelector('.ref')?.textContent, he: n.querySelector('.he')?.textContent || '', en: n.querySelector('.en')?.textContent || '' }))
  );
  const gen = cited.find((c) => c.ref === 'Bereishit 1:1');
  ok('Bereishit 1:1 is added with its Hebrew and English', !!gen && gen.he.replace(/[\u0591-\u05C7]/g, '').startsWith('בראשית ברא') && /beginning/i.test(gen.en), JSON.stringify(cited).slice(0, 300) + ' ' + (await note()));
  ok('the box clears after adding', (await page.inputValue('#wrCiteInput')) === '');
  await page.fill('#wrCiteInput', 'Bereishit 1:1');
  await page.press('#wrCiteInput', 'Enter');
  await page.waitForFunction(() => /already/.test(document.getElementById('wrCiteNote').textContent), null, { timeout: 15000 }).catch(() => {});
  ok('the same source is not added twice', (await page.$$eval('.wr-passage .ref', (ns) => ns.filter((n) => n.textContent === 'Bereishit 1:1').length)) === 1, await note());
  await page.fill('#wrCiteInput', 'Bereishit 1');
  await page.press('#wrCiteInput', 'Enter');
  await page.waitForFunction(() => /verse/.test(document.getElementById('wrCiteNote').textContent), null, { timeout: 15000 }).catch(() => {});
  ok('a whole chapter asks for a verse and adds nothing', /verse/.test(await note()) && (await page.$$('.wr-passage')).length === cited.length, await note());
  await page.fill('#wrCiteInput', 'Yerushalmi Berachos 6:2');
  await page.press('#wrCiteInput', 'Enter');
  await page.waitForFunction(() => /[אבגד]/.test([...document.querySelectorAll('.wr-block')].pop()?.textContent || '') && document.getElementById('wrCiteInput').value === '', null, { timeout: 15000 }).catch(() => {});
  const doc = (await page.textContent('#wrDoc')).replace(/[\u0591-\u05C7\u200d]/g, '');
  ok('a halachah of the Yerushalmi brings its own words', /בירך על פירות האילן/.test(doc) && !/כיצד מברכין על הפירות/.test(doc), (await note()) + ' :: ' + doc.slice(-200));
  await page.fill('#wrCiteInput', 'Notabook 3:4');
  await page.press('#wrCiteInput', 'Enter');
  await page.waitForFunction(() => /Nothing was added/.test(document.getElementById('wrCiteNote').textContent), null, { timeout: 15000 }).catch(() => {});
  ok('an unknown reference says nothing was added', /Nothing was added/.test(await note()), await note());
  await page.fill('#wrCiteInput', 'Berakhot 2a');
  await page.press('#wrCiteInput', 'Enter');
  await page.waitForFunction(() => /Berakhot 2a/.test(document.getElementById('wrCiteNote').textContent), null, { timeout: 15000 }).catch(() => {});
  ok('a daf is added by its reference with a pointer to the daf', /Add to sheet/.test(await note()) && (await page.$$eval('.wr-passage .ref', (ns) => ns.some((n) => n.textContent === 'Berakhot 2a'))), await note());
  await page.reload();
  ok('added sources are saved with the sheet', (await page.$$eval('.wr-passage .ref', (ns) => ns.map((n) => n.textContent))).includes('Bereishit 1:1'));
  ok(
    'a cited passage links back to the reader and names its licenses',
    await page.evaluate(() => {
      const box = [...document.querySelectorAll('.wr-passage')].find((n) => n.querySelector('.ref')?.textContent === 'Bereishit 1:1');
      return !!box && /^book\.html\?/.test(box.querySelector('.ref a')?.getAttribute('href') || '') && /Hebrew: .+English: /.test(box.querySelector('.lic')?.textContent || '');
    })
  );

  const source = page.locator('.wr-passage').filter({ hasText: 'Bereishit 1:1' }).first();
  const storedSheet = () => page.evaluate(() => localStorage.getItem('iyun.write.doc'));
  const originalSheet = await storedSheet();
  await source.locator('.wr-check button').click();
  await page.waitForFunction(() => !!document.querySelector('.wr-check p:not(:empty)') &&
    !document.querySelector('.wr-check button:disabled'));
  ok('source comparison reads the actual edition without rewriting the sheet',
    /match the displayed edition/.test(await source.locator('.wr-check p').textContent()) &&
    originalSheet === await storedSheet());
  await page.evaluate(() => {
    const resolver = window.IYUN_REF;
    const verify = resolver.verify;
    resolver.verify = async (...args) => {
      resolver.verify = verify;
      await new Promise((resolve) => { window.releaseLookup = resolve; });
      return verify.apply(resolver, args);
    };
  });
  await page.fill('#wrCiteInput', 'Bereishit 1:2');
  await page.press('#wrCiteInput', 'Enter');
  await page.waitForFunction(() => !!window.releaseLookup);
  await page.fill('#wrCiteInput', 'Berakhot 2a');
  await page.evaluate(() => window.releaseLookup());
  await page.waitForFunction(() => /changed/.test(document.getElementById('wrCiteNote').textContent));
  ok('a superseded lookup leaves the new reference and the sheet intact',
    await page.inputValue('#wrCiteInput') === 'Berakhot 2a' && originalSheet === await storedSheet());
  // an incomplete local edition must not turn into a quotation with only half its credit
  await page.evaluate(() => {
    const lib = window.IYUN_LIB;
    const original = lib.book;
    window.restoreBook = () => { lib.book = original; };
    lib.book = async (...args) => ({ ...await original.apply(lib, args), heV: null });
  });
  await page.fill('#wrCiteInput', 'Bereishit 1:2');
  await page.press('#wrCiteInput', 'Enter');
  await page.waitForFunction(() => /missing an edition credit/.test(document.getElementById('wrCiteNote').textContent));
  await page.evaluate(() => window.restoreBook());
  ok('an edition without its Hebrew credit leaves the sheet intact',
    await page.inputValue('#wrCiteInput') === 'Bereishit 1:2' && originalSheet === await storedSheet());
  console.log('Publish hands the sheet to the Notes draft');
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.sheet.draft') || '[]'));
  await Promise.all([page.waitForURL(/notes\.html#sheet$/), page.click('#wrPublish')]);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.sheet.draft') || '[]'));
  ok('what was already in the Notes draft is kept', before.every((b, i) => JSON.stringify(after[i]) === JSON.stringify(b)), JSON.stringify(after).slice(0, 200));
  ok('the sheet text and the cited passage join the Notes draft', after.some((b) => b.type === 'note' && b.text === 'A heading') && after.some((b) => b.type === 'passage' && b.ref === 'Bereishit 1:1' && /^book\.html\?/.test(b.url)), JSON.stringify(after).slice(0, 300));
  ok('a reference without words goes over as a note', after.some((b) => b.type === 'note' && b.text === 'Berakhot 2a'));
  ok('the sheet title fills the empty Notes title', (await page.inputValue('#sheetTitle')) === 'Shema sheet');
  await page.goto(BASE + '/write.html');
  await page.click('#wrPublish');
  await page.waitForURL(/notes\.html#sheet$/);
  ok('publishing twice does not repeat blocks', (await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.sheet.draft') || '[]').length)) === after.length);
  await page.goto(BASE + '/write.html');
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
    'opening the link shows the same sheet, with its passages',
    (await other.$$eval('.wr-passage .ref', (ns) => ns.map((n) => n.textContent).join('|'))) ===
      (await page.$$eval('.wr-passage .ref', (ns) => ns.map((n) => n.textContent).join('|'))) &&
      (await other.$$eval('.wr-block .wr-text', (ns) => ns.map((n) => n.textContent))).includes('A heading')
  );

  console.log('Print view');
  await page.emulateMedia({ media: 'print' });
  const hidden = await page.evaluate(() =>
    ['.wr-bar', '.wr-cite', '.iy-head', '.wr-handle'].every((s) => getComputedStyle(document.querySelector(s)).display === 'none')
  );
  ok('printing hides the toolbar, the reference box, the site bar and the handles', hidden);
  ok('no script errors', errs.length === 0, errs.join(' | '));
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? failed + ' check(s) failed' : 'All checks passed');
process.exit(failed ? 1 : 0);
