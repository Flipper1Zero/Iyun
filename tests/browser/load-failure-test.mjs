// what a page says when its text or calendar does not arrive: the truth, in readable english, with a way to try again that works
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(import.meta.url)('playwright');
let failed = 0,
  total = 0;
const ok = (name, cond, detail = '') => {
  total++;
  if (!cond) failed++;
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
};
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT + '/',
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'load-failure-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + 'api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch();
const errors = [];
// a page whose library files (texts/) are cut off, or held back, until let through
async function cut(url, how = 'abort') {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } }),
    page = await ctx.newPage(),
    held = [];
  let on = true;
  page.on('pageerror', (e) => errors.push(url + ': ' + e.message));
  await page.route(/\/texts\//, (r) => (!on ? r.continue() : how === 'hold' ? held.push(r) : r.abort()));
  await page.goto(BASE + url);
  return {
    page,
    ctx,
    through: async () => {
      on = false;
      for (const r of held) await r.continue();
    },
  };
}
try {
  for (const [name, url, box, words] of [
    ['daf', 'gemara.html?tractate=Shabbat&daf=3a', '#dafGrid', '#dafGrid .g-token, #dafGrid .word, #dafGrid [data-w]'],
    ['book', 'book.html?name=Bereishit&category=Tanach', '#bookText', '.bk-row .word'],
  ]) {
    const { page, ctx, through } = await cut(url),
      again = page.locator(box + ' button:text-is("Try again")');
    await again.waitFor();
    const text = await page.textContent(box);
    ok(name + ': says the text did not load and names no file', /could not be loaded/.test(text) && !/texts\/|\.json/.test(text), text);
    const how = await again.evaluate((b, sel) => {
      const m = document.querySelector(sel),
        r = b.getBoundingClientRect(),
        c = m.getBoundingClientRect();
      return { dir: getComputedStyle(b.previousElementSibling || m).direction, off: Math.abs((r.left + r.right) / 2 - (c.left + c.right) / 2), h: r.height };
    }, box);
    ok(name + ': the english reads left to right, with the button in the middle', how.dir === 'ltr' && how.off < 12 && how.h >= 36, JSON.stringify(how));
    await through();
    await again.click();
    await page.waitForFunction((s) => /[א-ת]{2}/.test(document.querySelector(s)?.textContent || ''), box, { timeout: 15000 });
    ok(name + ': Try again brings the text', (await again.count()) === 0);
    await ctx.close();
  }
  {
    const { page, ctx, through } = await cut('book.html?name=Bereishit&category=Tanach');
    await page.locator('#bookText button').waitFor();
    ok('book: no gap is kept for a button that is not coming', (await page.evaluate(() => getComputedStyle(document.getElementById('commentToggle')).display)) === 'none');
    await through();
    await ctx.close();
  }
  const card = (page, name) => page.evaluate((n) => [...document.querySelectorAll('.limud-card')].find((c) => c.querySelector('h3').textContent === n).querySelector('.limud-ref').textContent, name);
  {
    const { page, ctx, through } = await cut('limud-yomi.html', 'hold');
    await page.waitForSelector('.limud-card');
    ok('limud: while the calendar is on its way the cards say so', (await card(page, 'Daf Yomi')) === 'Loading…', await card(page, 'Daf Yomi'));
    ok('limud: and the page does not say it failed', !/did not load/.test(await page.textContent('#ldStatus')));
    ok('limud: a cycle worked out on the device is there at once', /Psalms|Tehillim/.test(await card(page, 'Tehillim')), await card(page, 'Tehillim'));
    await through();
    await page.waitForFunction(() => /\d/.test([...document.querySelectorAll('.limud-card')].find((c) => c.querySelector('h3').textContent === 'Daf Yomi').querySelector('.limud-ref').textContent));
    ok('limud: the reading comes with the calendar', true);
    await ctx.close();
  }
  {
    const { page, ctx, through } = await cut('limud-yomi.html');
    await page.waitForSelector('#ldStatus button');
    const all = await page.locator('main').textContent();
    ok('limud: a calendar that failed is not a day with no reading', (await card(page, 'Daf Yomi')) === 'Could not be loaded' && !/Not published/.test(all), await card(page, 'Daf Yomi'));
    await page.click('#ldNext');
    ok('limud: the same on another day', (await card(page, 'Mishnah Yomi')) === 'Could not be loaded');
    await through();
    await page.click('#ldStatus button');
    await page.waitForFunction(() => /\d/.test([...document.querySelectorAll('.limud-card')].find((c) => c.querySelector('h3').textContent === 'Daf Yomi')?.querySelector('.limud-ref').textContent || ''));
    ok('limud: Try again brings the readings', true);
    await ctx.close();
  }
  ok('no page errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  ok('test ran to the end', false, String(e && e.stack ? e.stack : e));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
