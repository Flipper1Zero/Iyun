// keyboard and control checks for the daf and book readers: held modifiers are left to the browser, escape closes and returns focus, small controls are named and big enough; run: node tests/browser/reader-keys-test.mjs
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'readerkeys-'));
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
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : ''));
};
const browser = await chromium.launch();
const errors = [];
const BOOK = '/book.html?name=Bereishit&category=Tanach&ref=2';
try {
  const open = async (url, opts = {}) => {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 850 }, ...opts });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + url);
    await p.waitForSelector(url.includes('gemara') ? '#colMain .w' : '.bk-he .word');
    await p.waitForTimeout(500);
    return p;
  };
  const focused = (p) => p.evaluate(() => document.activeElement.id || document.activeElement.className || document.activeElement.tagName);
  const press = async (p, k) => { await p.keyboard.press(k); await p.waitForTimeout(150); };

  console.log('daf reader');
  let p = await open('/gemara.html?daf=3a');
  const state = () => p.evaluate(() => [new URLSearchParams(location.search).get('daf'), document.getElementById('bookmarkBtn').classList.contains('on'), document.getElementById('xlText').textContent, document.activeElement.id].join('|'));
  // synthetic events, so the browser's own shortcut (back, bookmarks) does not also run
  for (const [key, mod] of [['ArrowRight', 'altKey'], ['ArrowLeft', 'altKey'], ['b', 'ctrlKey'], ['b', 'metaKey'], ['[', 'ctrlKey'], [']', 'metaKey'], ['j', 'ctrlKey']]) {
    await p.goto(BASE + '/gemara.html?daf=3a');
    await p.waitForSelector('#colMain .w');
    await p.waitForTimeout(400);
    await p.focus('#colMain');
    const before = await state();
    await p.evaluate(([key, mod]) => document.getElementById('colMain').dispatchEvent(new KeyboardEvent('keydown', { key, [mod]: true, bubbles: true, cancelable: true })), [key, mod]);
    await p.waitForTimeout(300);
    const after = await state();
    ok(mod.replace('Key', '') + '+' + key + ' is left to the browser', after === before, before + ' -> ' + after);
  }
  await p.goto(BASE + '/gemara.html?daf=3a');
  await p.waitForSelector('#colMain .w');
  await p.focus('#colMain');
  await press(p, 'b');
  ok('a plain b still bookmarks', (await state()).split('|')[1] === 'true', await state());
  await press(p, 'b');
  await p.click('#controlToggle');
  for (const [id, name] of [['ccMainSmaller', 'Smaller Gemara text'], ['ccMainLarger', 'Larger Gemara text'], ['ccXlSmaller', 'Smaller translation text'], ['ccXlLarger', 'Larger translation text']])
    ok(id + ' has a spoken name', (await p.getAttribute('#' + id, 'aria-label')) === name, await p.getAttribute('#' + id, 'aria-label'));
  await p.click('#ccMore > summary');
  await p.selectOption('#ccStep', 'words');
  await press(p, 'Escape');
  await p.click('#controlToggle');
  await p.locator('#showMarkbar').evaluate((n) => { if (!n.checked) n.click(); });
  await p.click('#controlToggle');
  await p.locator('.markbar [data-hl]').first().evaluate((n) => n.click());
  await p.focus('#colMain');
  await press(p, 'ArrowRight');
  const highlighted = () => p.evaluate(() => document.querySelectorAll('#colMain .w[data-hl]').length);
  const had = await highlighted();
  await press(p, 'Enter');
  ok('in words mode Enter highlights the lit word', (await highlighted()) === had + 1, had + ' -> ' + (await highlighted()));
  await p.context().close();

  console.log('book reader');
  p = await open(BOOK);
  const ref = () => p.textContent('#reference');
  const r0 = await ref();
  await press(p, 'PageDown');
  await p.waitForTimeout(600);
  ok('Page Down scrolls and does not leave the chapter', (await ref()) === r0, await ref());
  await p.focus('#helpBtn');
  await press(p, 'Enter');
  const line = () => p.textContent('#phraseText');
  const l0 = await line();
  await press(p, 'ArrowLeft');
  ok('arrows do not move the text behind the help dialog', (await line()) === l0);
  await press(p, 'Tab');
  ok('Tab stays in the help dialog', (await focused(p)) === 'helpClose', await focused(p));
  ok('help says which arrow is next', /Next \/ previous line/.test(await p.textContent('#helpDialog')));
  await press(p, 'Escape');
  ok('Escape closes help and focus returns to its button', (await p.isHidden('#helpDialog')) && (await focused(p)) === 'helpBtn', await focused(p));
  await p.focus('#appsToggle');
  await press(p, 'Enter');
  await press(p, 'Escape');
  ok('Escape closes the apps drawer and returns focus', (await p.isHidden('#appsDrawer')) && (await focused(p)) === 'appsToggle', await focused(p));
  await p.context().close();

  p = await open(BOOK, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  for (const id of ['phrasePrev', 'phraseNext']) {
    const box = await p.locator('#' + id).boundingBox();
    ok(id + ' is at least 40px wide on a phone', box.width >= 40, String(box.width));
  }
  await p.focus('#sectionsToggle');
  await press(p, 'Enter');
  ok('opening the sections drawer from the keyboard moves into it', await p.evaluate(() => document.getElementById('sectionsList').contains(document.activeElement)), await focused(p));
  await press(p, 'Escape');
  ok('Escape closes the sections drawer and returns focus', !(await p.evaluate(() => document.getElementById('sectionsPane').classList.contains('open'))) && (await focused(p)) === 'sectionsToggle', await focused(p));
  if (await p.isVisible('#controls')) await p.click('#settingsToggle');
  await p.focus('#settingsToggle');
  await press(p, 'Enter');
  ok('opening the control center from the keyboard moves into it', (await focused(p)) === 'controlsClose', await focused(p));
  await press(p, 'Escape');
  ok('Escape closes the floating control center and returns focus', (await p.isHidden('#controls')) && (await focused(p)) === 'settingsToggle', await focused(p));
  await p.context().close();
  ok('no script errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(total - failed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
