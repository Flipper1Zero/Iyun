// two audit faults that show on every page: a signed-in person was shown "Sign in" for seconds, and night chosen on the site did not reach the readers (and left menus and fields unreadable)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'audit-theme-')) },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const b = await chromium.launch();
const GEMARA = '/gemara.html?tractate=Berakhot&daf=2a',
  BOOK = '/book.html?name=Bereishit&category=Tanach&ref=1';
try {
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/about.html');
    const made = await page.evaluate(async () => (await fetch('/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Reader One', email: 'one@example.org', password: 'long-enough-1', ageConfirmed: true }) })).status);
    ok('a test account is made', made < 300, String(made));
    // the saved work never arrives in this test, so nothing that waits for it can show the name
    await ctx.route('**/api/state', () => {});
    await page.goto(BASE + GEMARA);
    const link = page.locator('[data-account-link]');
    const named = await page.waitForFunction(() => document.querySelector('[data-account-link]').textContent.trim() === 'Reader One', null, { timeout: 6000 }).then(() => true, () => false);
    ok('the daf shows the name without waiting for the saved work', named, await link.textContent());
    ok('and no Sign up beside it', !(await page.locator('[data-signed-out-only]').first().isVisible()));
    // from the next page on the name is there before the account service answers
    await ctx.route('**/api/auth/me', () => {});
    for (const url of [GEMARA, BOOK, '/notes.html', '/index.html', '/chavruta.html', '/account.html']) {
      await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
      const r = await page.evaluate(() => {
        const seen = [];
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const t = walk.currentNode.textContent.trim(),
            e = walk.currentNode.parentElement;
          if (/^Sign (in|up)\b/.test(t) && e.checkVisibility()) seen.push(t);
        }
        return { seen, name: document.body.innerText.includes('Reader One') };
      });
      ok(url.split('?')[0] + ' never says Sign in to someone who is signed in', !r.seen.length && (r.name || url === '/account.html'), JSON.stringify(r));
    }
    ok('the account page says it is opening', await page.locator('#acctWait').isVisible());
    // signed out on another device: the page corrects itself
    await ctx.unroute('**/api/auth/me');
    await ctx.route('**/api/auth/me', (r) => r.fulfill({ json: { user: null } }));
    await page.evaluate(() => localStorage.removeItem('iyun.cloud.owner'));
    await page.goto(BASE + GEMARA);
    const back = await page.waitForFunction(() => document.querySelector('[data-account-link]').textContent.trim() === 'Sign in' && !localStorage.getItem('iyun-ui-user'), null, { timeout: 6000 }).then(() => true, () => false);
    ok('a session that has ended goes back to Sign in', back, await link.textContent());
    await ctx.close();
  }
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const theme = async (url) => {
      await page.goto(BASE + url);
      await page.waitForFunction(() => document.getElementById('theme')?.value && (document.documentElement.dataset.theme || document.body.dataset.theme));
      return page.evaluate(() => document.documentElement.dataset.theme || document.body.dataset.theme);
    };
    ok('before anyone picks a theme the daf opens in day', (await theme(GEMARA)) === 'light' && (await theme(BOOK)) === 'day');
    const press = async () => {
      await page.goto(BASE + '/tools.html');
      await page.click('#iyTheme');
      return page.evaluate(() => document.body.dataset.theme);
    };
    ok('the header button turns the site light', (await press()) === 'light');
    ok('and then night', (await press()) === 'blue');
    ok('night reaches the daf and the book reader', (await theme(GEMARA)) === 'night' && (await theme(BOOK)) === 'night');
    const site = async () => {
      await page.goto(BASE + '/tools.html');
      return page.evaluate(() => document.body.dataset.theme);
    };
    await page.selectOption('#theme', 'sepia').catch(() => page.evaluate(() => {
      const t = document.getElementById('theme');
      t.value = 'sepia';
      t.dispatchEvent(new Event('change', { bubbles: true }));
    }));
    ok('sepia chosen in the book reader reaches the site and the daf', (await site()) === 'sepia' && (await theme(GEMARA)) === 'sepia');
    await press();
    await press();
    // contrast of what is typed and picked, in the dark theme
    const poor = () => page.evaluate(() => {
      const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m; };
      const over = (f, g) => f.slice(0, 3).map((v, i) => v * f[3] + g[i] * (1 - f[3]));
      const lum = (c) => { const a = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
      const back = (e) => { const st = []; for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3]) st.push(c); if (c[3] === 1) break; } return st.reverse().reduce((g, c) => over(c, g), [255, 255, 255]); };
      return [...document.querySelectorAll('.wr-menu button')].filter((e) => { const g = back(e), l = [lum(g), lum(over(rgb(getComputedStyle(e).color), g))].sort((p, q) => q - p); return (l[0] + 0.05) / (l[1] + 0.05) < 4.5; }).length;
    });
    await page.goto(BASE + '/write.html');
    await page.locator('[contenteditable=true]').first().click();
    await page.keyboard.type('/');
    await page.waitForSelector('.wr-menu button');
    ok('the sheet editor menu can be read at night', (await poor()) === 0, String(await poor()));
    for (const url of ['/plans.html', '/journal.html', '/lesson.html', '/bechina.html']) {
      await page.goto(BASE + url);
      const looks = await page.evaluate(() => {
        const add = document.createElement('input');
        add.type = 'number';
        document.querySelector('main').append(add);
        const fields = [...document.querySelectorAll('main input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file], [type=button], [type=submit]), main textarea, main select')];
        return [...new Set(fields.map((e) => { const c = getComputedStyle(e); return c.backgroundColor + ' ' + c.color + ' ' + c.borderTopColor; }))];
      });
      ok(url + ': every field, dates and numbers too, has the same colours', looks.length === 1, JSON.stringify(looks));
    }
    await ctx.close();
  }
  {
    // the Rosh is arranged by chapter, and its chapters were listed as if they were amudim
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const book = async (q) => {
      await page.goto(BASE + '/book.html?category=Talmud&' + q);
      await page.waitForFunction(() => /\d/.test(document.getElementById('bookTitle')?.textContent || ''));
      return page.evaluate(() => ({ title: document.getElementById('bookTitle').textContent, list: [...document.querySelectorAll('#sectionsList a')].slice(0, 3).map((a) => a.textContent), text: document.querySelector('#text, main').textContent }));
    };
    const first = await book('name=Rosh%20on%20Shabbat');
    ok('the Rosh opens at its first chapter', /Chapter 1$/.test(first.title) && first.text.replace(/[\u0591-\u05C7]/g, '').includes('יציאות השבת'), first.title);
    ok('its list names chapters', first.list.join() === 'Chapter 1,Chapter 2,Chapter 3', first.list.join());
    ok('an old link to 2a still opens the same words, named chapter 3', /Chapter 3$/.test((await book('name=Rosh%20on%20Shabbat&ref=2a')).title));
    ok('a link to chapter 3 opens it', /Chapter 3$/.test((await book('name=Rosh%20on%20Shabbat&ref=3')).title));
    ok('the Rif keeps its pages', /2a$/.test((await book('name=Rif%20Shabbat&ref=2a')).title));
    await ctx.close();
  }
} finally {
  await b.close();
  srv.kill();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exitCode = fail ? 1 : 0;
