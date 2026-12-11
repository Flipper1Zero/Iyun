// the home page: the daily-learning cards open the text itself, each card has its own icon, the three featured pages look like
// a daf, a chumash and a rambam, and the library has no filter box and fits the screen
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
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
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/');
  await page.waitForFunction(() => document.querySelector('.stack-card [data-preview].is-ready'));
  const daily = await page.$$eval('.daily-item', (l) => l.map((a) => ({ href: a.getAttribute('href'), icon: a.querySelector('.meta use').getAttribute('href') })));
  ok('the daily cards go straight to the text', daily.length === 3 && daily.every((d) => /^(book|gemara)\.html\?/.test(d.href)), JSON.stringify(daily));
  ok('each daily card has its own icon', new Set(daily.map((d) => d.icon)).size === 3, JSON.stringify(daily.map((d) => d.icon)));
  const tools = await page.$$eval('.tool use', (l) => l.map((u) => u.getAttribute('href')));
  ok('every study tool has its own icon', tools.length === 8 && new Set(tools).size === 8, tools.join());
  ok('the gemara card has the three columns of a daf and Rashi script', (await page.locator('.daf-page .daf-tos, .daf-page .daf-gem, .daf-page .daf-ras').count()) >= 3);
  ok('the daf runs its commentary under the Gemara', (await page.locator('.daf-low').count()) === 2);
  await page.waitForFunction(() => document.querySelector('.daf-gem p').textContent.length > 120);
  ok('the daf shows real text from the library', true);
  await page.click('.stack-card[data-depth="0"] .stack-hit');
  await page.waitForTimeout(700);
  ok('the Chumash card shows Hebrew with verse numbers beside the translation', (await page.locator('.chumash-he .vnum').count()) >= 3 && (await page.locator('.chumash-en p').count()) >= 3);
  await page.click('.stack-card[data-depth="0"] .stack-hit');
  await page.waitForTimeout(700);
  ok('the Rambam card shows the book, chapter and lettered halachot', (await page.locator('.rambam-head h3').count()) === 1 && (await page.locator('.rambam-list li').count()) >= 2);
  ok('the search box has no explanation text under it', (await page.evaluate(() => { document.getElementById('heroInput').value = ''; window.IYUN_OPEN_SEARCH(''); return document.getElementById('searchHint').textContent; })) === '');
  await page.keyboard.press('Escape');
  await page.click('#browseAll');
  await page.waitForSelector('#library:not([hidden])');
  for (const tab of ['Tanach', 'Talmud', 'Halacha']) {
    await page.click('#libraryTabs button:has-text("' + tab + '")');
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const lib = document.getElementById('library');
      return { filter: !!lib.querySelector('input[type=search]'), over: lib.scrollWidth > lib.clientWidth, tall: lib.scrollHeight - lib.clientHeight, lone: [...lib.querySelectorAll('.book-col')].filter((c) => !c.children.length).length };
    });
    ok(tab + ': no filter box, nothing runs sideways, no empty column', !m.filter && !m.over && m.lone === 0, JSON.stringify(m));
    ok(tab + ': the whole list fits within 160 px of the screen', m.tall <= 160, String(m.tall));
  }
  await page.click('#libraryTabs button:has-text("Talmud")');
  const bar = await page.evaluate(() => { const s = document.querySelector('.library-subtabs'); return s ? s.getBoundingClientRect().height : 0; });
  ok('the Bavli / Yerushalmi switch is slim', bar > 0 && bar < 40, String(bar));
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
