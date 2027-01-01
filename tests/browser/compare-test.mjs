// tests the compare page (two readers side by side): both panes load in embed mode, each moves on its own, the picker, swap, the layout on a phone, the entry buttons, + that only our own reader addresses can be framed run: node tests/browser/compare-test.mjs (needs the built library + playwright, like the smoke test)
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
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
if (!fs.existsSync(path.join(root, 'texts/names.json'))) {
  console.error('The library is missing. Run: npm run build');
  process.exit(1);
}
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'compare-'));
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
const browser = await chromium.launch();
const A = 'book.html?name=Genesis&category=Tanakh';
const B = 'gemara.html?tractate=Berakhot&daf=2a';
const enc = encodeURIComponent;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(url, viewport = { width: 1300, height: 800 }) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + url);
  return { page, ctx, errors };
}
// the frame for #frameA / #frameB, found through the element
async function pane(page, id) {
  const handle = await page.$('#' + id);
  return handle.contentFrame();
}
try {
  console.log('Two panes');
  {
    const { page, ctx, errors } = await open('/compare.html?a=' + enc(A) + '&b=' + enc(B));
    const fa = await pane(page, 'frameA'),
      fb = await pane(page, 'frameB');
    await fa.waitForSelector('.bk-row', { timeout: 20000 });
    await fb.waitForSelector('#colMain .w', { timeout: 20000 });
    // IF-044: each half used to carry its own Sign in | Sign up, another header style next to the compare page's own (a book that opens the reader, the first one lands on a book list that has no account links)
    {
      const q = await open('/compare.html?a=' + enc('book.html?name=Bereishit&category=Tanach') + '&b=' + enc(B));
      const qa = await pane(q.page, 'frameA'),
        qb = await pane(q.page, 'frameB');
      // each half is wide enough at this size that the account links are not already hidden by the narrow layout
      await q.page.setViewportSize({ width: 1440, height: 900 });
      await qa.waitForSelector('.reader-account', { state: 'attached', timeout: 20000 });
      await qb.waitForSelector('#colMain .w', { timeout: 20000 });
      // the links only show once the sign in check has answered, so wait for it or a pass here means nothing
      await q.page.waitForTimeout(2500);
      const shown = (f) => f.evaluate(() => [...document.querySelectorAll('.reader-account')].filter((e) => e.offsetParent !== null).length);
      ok('neither half shows its own Sign in or Sign up', (await shown(qa)) === 0 && (await shown(qb)) === 0);
      await q.ctx.close();
    }
    ok(
      'the left pane shows the first text',
      /Bereishis/.test(
        await fa.evaluate(() => document.title + document.body.innerText.slice(0, 400))
      )
    );
    ok('the right pane shows the daf', (await fb.$$('#colMain .w')).length > 20);
    ok(
      'both panes know they are framed',
      (await fa.evaluate(() => document.documentElement.classList.contains('is-embed'))) &&
        (await fb.evaluate(() => document.documentElement.classList.contains('is-embed')))
    );
    ok(
      'the footer is hidden inside a pane',
      (await fa.evaluate(
        () => getComputedStyle(document.querySelector('.site-footer')).display
      )) === 'none'
    );
    ok(
      'the top bar (book picker + prev/next) stays',
      await fa.evaluate(() => document.querySelector('.topbar').getBoundingClientRect().height > 0)
    );
    ok(
      'the pick box is hidden once the second text is set',
      await page.$eval('#pick', (e) => e.hidden)
    );
    // independent navigation: next in the left pane doesnt move the right one
    const before = await pane(page, 'frameB').then((f) => f.url());
    await fa.click('#next');
    await fa.waitForFunction(() => /ref=2/.test(location.search), null, { timeout: 15000 });
    await wait(900);
    ok('the left pane moved on its own', /ref=2/.test(fa.url()), fa.url());
    ok('the right pane stayed put', (await pane(page, 'frameB')).url() === before);
    ok(
      'the page address follows the panes',
      /ref%3D2|ref=2/.test(decodeURIComponent(new URL(page.url()).searchParams.get('a') || '')) ||
        /ref/.test(page.url()),
      page.url()
    );
    ok(
      'the left pane is still in embed mode after moving',
      await fa.evaluate(() => document.documentElement.classList.contains('is-embed'))
    );
    // swap
    const leftNow = decodeURIComponent(new URL(page.url()).searchParams.get('a'));
    await page.click('#swap');
    await wait(1500);
    const afterSwap = new URL(page.url()).searchParams;
    ok('swap puts the daf on the left', /^gemara\?/.test(afterSwap.get('a') || ''), page.url());
    ok(
      'swap puts the first text on the right',
      afterSwap.get('b') === leftNow,
      afterSwap.get('b') + ' vs ' + leftNow
    );
    ok('no script errors on the compare page', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Picker');
  {
    const { page, ctx } = await open('/compare.html?a=' + enc(A));
    await page.waitForSelector('#titleList option', { state: 'attached', timeout: 15000 });
    ok('only the left pane is open at first', await page.$eval('#frameB', (f) => f.hidden));
    await page.fill('#pickTitle', 'Not a real book');
    await page.click('#pick button');
    ok(
      'an unknown title is refused',
      /not in the library/.test(await page.textContent('#pickMsg'))
    );
    await page.fill('#pickTitle', 'Rashi on Genesis');
    await page.click('#pick button');
    const fb = await pane(page, 'frameB');
    await fb.waitForSelector('.bk-row', { timeout: 20000 });
    ok(
      'a picked book opens on the right',
      /Rashi on Genesis/.test(await fb.title()) ||
        /Rashi/.test(await fb.evaluate(() => document.getElementById('bookTitle').textContent))
    );
    ok(
      'a Bavli tractate opens as a daf',
      await (async () => {
        await page.evaluate(() => {
          document.getElementById('frameB').hidden = true;
          document.getElementById('pick').hidden = false;
        });
        await page.fill('#pickTitle', 'Shabbat');
        await page.click('#pick button');
        const f2 = await pane(page, 'frameB');
        await f2.waitForSelector('#colMain .w', { timeout: 25000 });
        return /\/gemara(\.html)?\?/.test(f2.url());
      })()
    );
    await ctx.close();
  }

  console.log('Safety');
  {
    const { page, ctx } = await open(
      '/compare.html?a=' + enc('https://example.com/') + '&b=' + enc('//evil.test/x')
    );
    await wait(800);
    const src = await page.$eval('#frameA', (f) => f.getAttribute('src') || '');
    ok('an outside address is never put in a frame', /^book\.html\?/.test(src), src);
    ok('a second outside address is dropped', await page.$eval('#frameB', (f) => f.hidden));
    await ctx.close();
    const t = await open('/compare.html?a=' + enc('gemara.html?x=1#"><script>'));
    await wait(500);
    ok(
      'an address with a fragment or markup is refused',
      (await t.page.$eval('#frameA', (f) => f.getAttribute('src') || '')).startsWith('book.html')
    );
    await t.ctx.close();
  }

  console.log('Phone');
  {
    const { page, ctx } = await open('/compare.html?a=' + enc(A) + '&b=' + enc(B), {
      width: 390,
      height: 844,
    });
    await wait(1200);
    await page.focus('#showReadings');
    await page.keyboard.press('Enter');
    await page.fill('#readingRef', 'sample passage');
    await page.fill('#editionA', 'A');
    await page.fill('#editionB', 'B');
    await page.fill('#placeA', '1');
    await page.fill('#placeB', '2');
    await page.fill('#textA', 'א <img> ב');
    await page.fill('#textB', 'א z ב');
    await page.click('#compareReadings');
    ok('the phone comparison renders literal text without overflow',
      await page.$eval('#readings', (d) => d.scrollWidth <= d.clientWidth &&
        !d.querySelector('img') && d.querySelector('ol').textContent.includes('<img>')));
    await page.locator('#readingList button').first().click();
    ok('jump selects the original reading',
      await page.$eval('#textA', (t) => t.value.slice(t.selectionStart, t.selectionEnd) === '<img>'));
    await page.fill('#textB', 'x');
    ok('an edit clears the old comparison', !await page.textContent('#readingList'));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#textA').value);
    ok('closing clears the texts and leaves the reader addresses alone',
      !await page.inputValue('#textB') && !page.url().includes('sample') &&
      await page.evaluate(() => document.activeElement.id === 'showReadings'));
    const cols = await page.$eval(
      '#panes',
      (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length
    );
    ok('the panes stack on a phone', cols === 1, String(cols));
    ok(
      'nothing scrolls sideways on a phone',
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
    );
    await ctx.close();
  }

  console.log('Stacked top and bottom on a wide screen');
  {
    // a frame that is wide but only half the screen high: the book reader's three columns used to leave its text about 24 px wide
    const { page, ctx, errors } = await open('/compare.html?a=' + enc(A) + '&b=' + enc(B));
    await page.waitForSelector('#layout');
    await page.click('#layout');
    await wait(2500);
    const frame = await pane(page, 'frameA');
    await frame.waitForSelector('.bk-he .word', { timeout: 20000 });
    const w = await frame.$eval('#bookText', (e) => e.getBoundingClientRect().width);
    ok('the book pane keeps a readable width when stacked', w > 500, String(w));
    const covered = await (
      await pane(page, 'frameB')
    ).evaluate(() => {
      const shown = (s) => {
        const e = document.querySelector(s);
        return !!e && getComputedStyle(e).display !== 'none';
      };
      return { markbar: shown('#markbar'), apps: shown('#appsToggle') };
    });
    ok(
      'the markup bar and the floating apps button do not cover the text of a pane',
      !covered.markbar && !covered.apps,
      JSON.stringify(covered)
    );
    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    ok('the compare page uses the site font', /Open Sans/.test(font), font);
    ok('no script errors when stacked', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Entry buttons');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=2');
    ok(
      'a normal page is not in embed mode',
      !(await page.evaluate(() => document.documentElement.classList.contains('is-embed')))
    );
    await page.waitForSelector('.bk-row');
    await page.click('#compareBtn');
    await page.waitForURL(/\/compare\?/);
    const a = new URL(page.url()).searchParams.get('a');
    ok(
      'the book page opens compare with itself on the left',
      /^book\?.*ref=2/.test(a || ''),
      a
    );
    await ctx.close();
    const d = await open('/gemara.html?tractate=Shabbat&daf=3b');
    await d.page.waitForSelector('#colMain .w', { timeout: 20000 });
    await d.page.click('#tbMore');
    await d.page.click('#tbMenu [data-proxy=compareBtn], #tbMenu #compareBtn');
    await d.page.waitForURL(/\/compare\?/);
    const da = new URL(d.page.url()).searchParams.get('a');
    ok(
      'the daf page opens compare with the daf on the left',
      /^gemara\?.*Shabbat.*daf=3b/.test(da || ''),
      da
    );
    await d.ctx.close();
    // a daf on the left offers the same tractate in the mishnah and the yerushalmi on the right
    const sg = await open(
      '/compare.html?a=' + encodeURIComponent('gemara.html?tractate=Berakhot&daf=46a')
    );
    await sg.page.waitForSelector('#suggestList button', { timeout: 15000 });
    const names = await sg.page.$$eval('#suggestList button', (b) => b.map((x) => x.textContent));
    ok(
      'a daf on the left suggests its Mishnah and Yerushalmi tractate',
      names.length === 2 && /^Mishnah /.test(names[0]) && /^Talmud Yerushalmi /.test(names[1]),
      names.join(' | ')
    );
    await sg.page.click('#suggestList button >> nth=0');
    await sg.page.waitForTimeout(800);
    const src = await sg.page.$eval('#frameB', (f) => f.getAttribute('src'));
    ok(
      'choosing the Mishnah opens it at chapter 1 on the right',
      /category=Mishnah/.test(src || '') &&
        /ref=1/.test(src || '') &&
        (await sg.page.$eval('#suggest', (e) => e.hidden)),
      src
    );
    await sg.ctx.close();
    const bk = await open(
      '/compare.html?a=' + encodeURIComponent('book.html?name=Bereishit&category=Tanach')
    );
    await bk.page.waitForTimeout(1200);
    ok(
      'a Tanach book on the left suggests nothing',
      await bk.page.$eval('#suggest', (e) => e.hidden)
    );
    await bk.ctx.close();
  }
  console.log('Hebrew interface');
  {
    const ctx = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 1300, height: 800 },
    });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('iyun.ui.lang', 'he');
      } catch (e) {}
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + '/compare.html?a=' + enc(B));
    await page.waitForTimeout(1200);
    const t = await page.evaluate(() => ({
      title: document.querySelector('h1').textContent,
      swap: document.getElementById('swap').textContent,
      layout: document.getElementById('layout').textContent,
      pick: document.querySelector('label[for=pickTitle]').textContent,
      ph: document.getElementById('pickTitle').placeholder,
      dir: getComputedStyle(document.querySelector('.compare-bar')).direction,
      lang: document.documentElement.lang,
      sugg: [...document.querySelectorAll('#suggestList button')]
        .map((b) => b.textContent)
        .join('|'),
    }));
    ok(
      'the heading, buttons and picker are in Hebrew',
      /[א-ת]/.test(t.title + t.swap + t.layout + t.pick + t.ph),
      JSON.stringify(t)
    );
    ok(
      'the bar reads right to left and the page language is he',
      t.dir === 'rtl' && t.lang === 'he',
      t.dir + ' ' + t.lang
    );
    ok('the suggestion buttons use the Hebrew tab names', /משנה/.test(t.sugg), t.sugg);
    await page.click('#layout');
    ok(
      'the layout button label stays Hebrew after a click',
      /[א-ת]/.test(await page.textContent('#layout'))
    );
    await page.fill('#pickTitle', 'no such title');
    await page.click('#pick button[type=submit]');
    ok(
      'the not-found message is Hebrew',
      /[א-ת]/.test(await page.textContent('#pickMsg')),
      await page.textContent('#pickMsg')
    );
    await page.click('[data-lang-toggle]');
    ok(
      'switching back to English restores the English message and labels',
      /not in the library/.test(await page.textContent('#pickMsg')) &&
        (await page.textContent('h1')) === 'Compare sefarim'
    );
    // IF-044: the tool had two names, the reference page called it "Compare texts" while the page itself says "Compare sefarim"
    {
      const ref = await ctx.newPage();
      await ref.goto(BASE + '/reference.html');
      const label = await ref.$eval('a[href="compare.html"]', (a) => a.textContent);
      const title = await page.$eval('h1', (h) => h.textContent.trim());
      ok('the reference page names the tool the way the page does', label.startsWith(title), label + ' vs ' + title);
      await ref.close();
    }
    ok('no script errors', errors.length === 0, errors.join('; '));
    await ctx.close();
  }
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
