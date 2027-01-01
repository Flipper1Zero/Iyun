// checks the reading-mode tab bar (gemara / rashi / tosafot / all) in a phone-sized browser run: node tests/browser/panes-test.mjs [--base=http://localhost:8000] (needs the built library + playwright)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const baseArg = process.argv.find((a) => a.startsWith('--base='));
let BASE = baseArg ? baseArg.slice(7) : '';
let server = null;
let pass = 0;
let fail = 0;
function ok(name, cond, detail = '') {
  if (cond) pass++;
  else fail++;
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? ' — ' + detail : ''));
}
if (!BASE) {
  const port = await freePort();
  server = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: String(port), IYUN_DATA_DIR: '/tmp/iyun-panes-' + port },
    stdio: 'ignore',
  });
  BASE = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE + '/')).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
}
const browser = await chromium.launch();
// a real touch at the tab's position (page.tap scrolls the page first, which would hide what we are testing)
const tapTab = async (page, id) => {
  const box = await (await page.$('#' + id)).boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};
const shown = (page, id) =>
  page.$eval(
    '#' + id,
    (e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0
  );
try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 800 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await page.waitForSelector('#colMain .w', { timeout: 20000 });
  await page.waitForSelector('.pane-tab:not([hidden])');
  console.log('Reading mode tabs');
  const tabs = await page.$$eval('.pane-tab:not([hidden])', (b) => b.map((x) => x.textContent));
  ok(
    'tabs are Gemara, Rashi, Tosafos',
    tabs.join(',') === 'Gemara,Rashi,Tosafos',
    tabs.join(',')
  );
  ok(
    'Gemara is the default and the only text shown',
    (await shown(page, 'colMain')) &&
      !(await shown(page, 'colRashi')) &&
      !(await shown(page, 'colTosafot'))
  );
  const heights = await page.$$eval('.pane-tab:not([hidden])', (b) =>
    b.map((x) => Math.round(x.getBoundingClientRect().height))
  );
  ok(
    'every tab is at least 44px tall',
    heights.every((h) => h >= 44),
    heights.join(',')
  );
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  ok('no horizontal scrolling', noOverflow);
  // scroll the gemara, switch to rashi and back: gemara keeps its place
  await page.evaluate(() => window.scrollTo(0, 400));
  const g1 = await page.evaluate(() => scrollY);
  await tapTab(page, 'paneTab-rashi');
  await page.waitForTimeout(250);
  ok(
    'Rashi tab shows only Rashi',
    (await shown(page, 'colRashi')) &&
      !(await shown(page, 'colMain')) &&
      !(await shown(page, 'colTosafot'))
  );
  ok('a tab seen for the first time starts at its top', (await page.evaluate(() => scrollY)) < 5);
  await page.evaluate(() => window.scrollTo(0, 250));
  await tapTab(page, 'paneTab-gemara');
  await page.waitForTimeout(250);
  ok(
    'going back to Gemara restores its scroll spot',
    Math.abs((await page.evaluate(() => scrollY)) - g1) < 5,
    String(await page.evaluate(() => scrollY)) + ' vs ' + g1
  );
  await tapTab(page, 'paneTab-rashi');
  await page.waitForTimeout(250);
  ok('and Rashi restores its own', Math.abs((await page.evaluate(() => scrollY)) - 250) < 5);
  await tapTab(page, 'paneTab-tosafot');
  await page.waitForTimeout(200);
  ok(
    'Tosafot tab shows only Tosafot',
    (await shown(page, 'colTosafot')) &&
      !(await shown(page, 'colRashi')) &&
      !(await shown(page, 'colMain'))
  );
  console.log('Keyboard + state');
  await tapTab(page, 'paneTab-gemara');
  await page.focus('#paneTab-gemara');
  await page.keyboard.press('ArrowLeft');
  ok(
    'arrow keys move between tabs',
    await page.evaluate(
      () =>
        document.activeElement.id === 'paneTab-tosafot' && document.body.dataset.pane === 'tosafot'
    )
  );
  ok(
    'only the selected tab is in the tab order',
    await page.$$eval(
      '.pane-tab',
      (b) => b.filter((x) => !x.hidden && x.tabIndex === 0).length === 1
    )
  );
  ok(
    'the selected tab is marked for screen readers',
    await page.$eval('#paneTab-tosafot', (b) => b.getAttribute('aria-selected') === 'true')
  );
  await page.reload();
  // Layout is applied before data arrives; wait for the reader, not just visible tabs.
  await page.waitForFunction(() => !document.body.hasAttribute('data-reader-loading') && !!document.querySelector('#colMain .w'));
  await page.waitForSelector('.pane-tab:not([hidden])');
  ok(
    'the choice is remembered after a reload',
    await page.evaluate(() => document.body.dataset.pane === 'tosafot')
  );
  // the All tab of the earlier releases is gone, a device that still has it saved opens on the Gemara
  await page.evaluate(() => localStorage.setItem('iyun.reader.pane', 'all'));
  await page.reload();
  await page.waitForFunction(() => !document.body.hasAttribute('data-reader-loading') && !!document.querySelector('#colMain .w'));
  ok('a saved All tab opens on the Gemara', await page.evaluate(() => document.body.dataset.pane === 'gemara' && document.getElementById('paneTab-gemara').getAttribute('aria-selected') === 'true'));
  console.log('Words still work');
  await page.tap('#colMain .w >> nth=2');
  await page.waitForTimeout(600);
  ok(
    'tapping a word in the Gemara tab still shows the translation strip',
    await page.$eval('#xlText', (e) => e.innerText.trim().length > 10)
  );
  console.log('Desktop is untouched');
  const d = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
  });
  const dp = await d.newPage();
  await dp.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await dp.waitForSelector('#colMain .w', { timeout: 20000 });
  ok(
    'no tab bar on the desktop folio',
    await dp.$eval('.pane-tabs', (e) => getComputedStyle(e).display === 'none')
  );
  ok(
    'all three columns show on desktop',
    (await shown(dp, 'colMain')) && (await shown(dp, 'colRashi')) && (await shown(dp, 'colTosafot'))
  );
  // a link to a daf that doesn't exist says so instead of silently opening another
  const bp = await d.newPage();
  await bp.goto(BASE + '/gemara.html?tractate=Berakhot&daf=999b');
  await bp.waitForTimeout(1000);
  const bt = await bp.evaluate(() => document.getElementById('toast').textContent);
  ok('a missing daf link shows a notice', /999b is not in this edition/.test(bt), bt);
  // the toast fades, so the same words also stay on the page until dismissed
  await bp.waitForTimeout(3500);
  const pn = await bp.evaluate(() => (document.getElementById('dafMissingNote') || {}).textContent || '');
  ok('the missing-daf notice stays after the toast is gone', /999b is not in this edition/.test(pn), pn);
  await bp.click('#dafMissingNote button');
  ok('the notice can be dismissed', (await bp.$('#dafMissingNote')) === null);
  await bp.goto(BASE + '/gemara.html?tractate=Berakhot&daf=3a');
  await bp.waitForTimeout(1000);
  ok('a valid daf link has no persistent notice', (await bp.$('#dafMissingNote')) === null);
  // the ways people write a daf: these used to open 2a and say that the daf was not in the edition
  for (const [typed, tractate, want] of [['5', 'Berakhot', '5a'], ['3B', 'Shabbat', '3b'], ['7:', 'Shabbat', '7b'], ['7.', 'Berakhot', '7a']]) {
    await bp.goto(BASE + '/gemara.html?tractate=' + tractate + '&daf=' + encodeURIComponent(typed));
    await bp.waitForFunction(() => /\d[ab]/.test(document.title));
    const at = await bp.evaluate(() => ({ title: document.title, daf: new URLSearchParams(location.search).get('daf'), note: !!document.getElementById('dafMissingNote') }));
    ok('daf=' + typed + ' opens ' + want, at.title.includes(' ' + want + ' ') && at.daf === want && !at.note, JSON.stringify(at));
  }
  ok(
    'a valid daf link shows no notice',
    (await bp.evaluate(() => document.getElementById('toast').textContent)) === ''
  );
  console.log('Place on reload (phone)');
  const rp = await ctx.newPage();
  await rp.goto(BASE + '/gemara.html?tractate=Berakhot&daf=46a');
  await rp.waitForSelector('#colMain .w', { timeout: 20000 });
  await rp.waitForTimeout(800);
  await rp.evaluate(() => window.scrollTo(0, 700));
  await rp.waitForTimeout(600);
  await rp.reload();
  await rp.waitForSelector('#colMain .w', { timeout: 20000 });
  await rp.waitForTimeout(1200);
  const back = await rp.evaluate(() => Math.round(window.scrollY));
  ok('a reload returns to the same spot on the same daf', Math.abs(back - 700) <= 5, String(back));
  await rp.goto(BASE + '/gemara.html?tractate=Berakhot&daf=47a');
  await rp.waitForSelector('#colMain .w', { timeout: 20000 });
  await rp.waitForTimeout(1000);
  ok('a different daf starts at the top', (await rp.evaluate(() => window.scrollY)) === 0);
  await rp.close();
  // the Map button and the amud arrows stand beside the text, with the control center closed and open, in the daf and in the reading view
  console.log('Buttons beside the daf');
  const gp = await d.newPage();
  await gp.goto(BASE + '/gemara.html?tractate=Shabbat&daf=10a');
  await gp.waitForSelector('#colMain .w', { timeout: 20000 });
  const covered = () =>
    gp.evaluate(() =>
      [...document.querySelectorAll('.fab-annotate, .page-rail')]
        .filter((e) => e.getClientRects().length)
        .flatMap((e) => {
          const r = e.getBoundingClientRect();
          const n = [...document.querySelectorAll('.w, .cw')].filter((x) => {
            const q = x.getBoundingClientRect();
            return q.width && q.left < r.right - 2 && q.right > r.left + 2 && q.top < r.bottom - 2 && q.bottom > r.top + 2;
          }).length;
          return n ? [(e.id || e.className) + ' over ' + n + ' words'] : [];
        })
    );
  for (const view of ['daf', 'reading']) {
    const found = [];
    let seen = 0;
    for (const open of [false, true]) {
      await gp.evaluate(([v, o]) => {
        document.body.classList.contains('reading-mode') !== (v === 'reading') && document.querySelector(v === 'reading' ? '#qsReading' : '#qsDafView').click();
        document.body.classList.contains('control-hidden') === o && document.querySelector('#controlToggle').click();
      }, [view, open]);
      for (const w of [910, 1024, 1280, 1440, 1920]) {
        await gp.setViewportSize({ width: w, height: 800 });
        await gp.waitForTimeout(350);
        seen += await gp.evaluate(() => (document.querySelector('.fab-annotate').getClientRects().length ? 1 : 0));
        // the page is laid out again after a resize, which takes longer on a busy machine
        let over = await covered();
        for (let i = 0; over.length && i < 15; i++) {
          await gp.waitForTimeout(200);
          over = await covered();
        }
        found.push(...over.map((c) => `${w}${open ? ' open' : ''}: ${c}`));
      }
    }
    ok(`the Map button and the amud arrows cover no word (${view}, 910 to 1920, control center closed and open)`, seen === 10 && !found.length, seen + ' ' + found.join('; '));
  }
  await gp.close();
  // a link to one pasuk or mishnah opens on it, also after the targum and the commentaries were laid out beside the text
  console.log('Link to one line of a book');
  for (const [size, where] of [[{ width: 1280, height: 900 }, 'desktop'], [{ width: 390, height: 844 }, 'phone']])
    for (const [name, query, line] of [['a pasuk', 'name=Bereishit&category=Tanach&ref=44&seg=18', 17], ['a mishnah', 'name=Shabbat&category=Mishnah&ref=1&seg=9', 8]]) {
      const lp = await d.newPage();
      await lp.setViewportSize(size);
      await lp.goto(BASE + '/book.html?' + query);
      const at = '.verse[data-segment="' + line + '"]';
      await lp.waitForSelector(at, { timeout: 20000 });
      await lp.waitForTimeout(2000);
      const top = () => lp.$eval(at, (e) => Math.round(e.getBoundingClientRect().top));
      const y = await top();
      ok(`${name} is in view when its link opens (${where})`, y > 40 && y < size.height * 0.75, String(y));
      if (where === 'desktop') {
        await lp.mouse.move(400, 500);
        await lp.mouse.wheel(0, -300);
        await lp.waitForTimeout(400);
        await lp.evaluate(() => (document.querySelector('#bookText').style.paddingBottom = '90px'));
        await lp.waitForTimeout(400);
        ok(`and it lets go when the reader scrolls (${name})`, (await top()) > y + 150, y + ' then ' + (await top()));
      }
      await lp.close();
    }
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await d.close();
  await ctx.close();
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  if (server) server.kill();
}
console.log(
  '\n' + (fail ? fail + ' failed, ' : 'All ') + pass + ' checks passed' + (fail ? '' : '')
);
process.exit(fail ? 1 : 0);
