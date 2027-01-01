// checks that the reader shows no markup status badge or draft label anywhere (the owner asked for none, jan 1), that the status is still known to the code, and that the status dialog still reads well in the night theme run: node tests/browser/status-chip-test.mjs [--base=http://localhost:8000]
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
    env: { ...process.env, PORT: String(port), IYUN_DATA_DIR: '/tmp/iyun-chip-' + port },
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
// the markup toolbar starts folded away now, and these checks use what is in it: start every browser context the way someone who turned it on is
{
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const ctx = await newContext(options);
    await ctx.addInitScript(() => {
      try {
        const k = 'iyun.daf.prefs.v4';
        const o = JSON.parse(localStorage.getItem(k) || '{}');
        o.markbarOpen = true;
        localStorage.setItem(k, JSON.stringify(o));
      } catch {}
    });
    return ctx;
  };
}

try {
  const visibleText = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText || '').join(' '), sel);
  for (const [name, options] of [
    ['phone', { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }],
    ['desktop', { viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }],
  ]) {
    console.log('A draft daf on a ' + name);
    const ctx = await browser.newContext(options);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForSelector('#colMain .w', { timeout: 20000 });
    await page.waitForTimeout(800);
    ok(name + ': no status badge is on the page', (await page.$$('.review-chip')).length === 0);
    ok(name + ': the code still knows the daf is a draft', await page.evaluate(() => !!window.IYUN_REVIEW_CHIP && window.IYUN_REVIEW_CHIP.state().key === 'draft'));
    const shown = await visibleText(page, '#xlation, #markbar, #mobileAmud');
    ok(name + ': the strip and the bars say nothing about a draft', !/draft|not reviewed/i.test(shown), shown.slice(0, 200));
    await page.click('#controlToggle');
    await page.waitForTimeout(400);
    const card = await visibleText(page, '#controlCenter');
    ok(name + ': the settings card says nothing about a draft', !/draft|not reviewed|editorial review/i.test(card), card.slice(0, 200));
    ok(name + ': the markup draft download is not offered', await page.$eval('#exportMarkup', (b) => b.hidden && !b.offsetParent));
    ok(name + ': no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // the status dialog is still there for the code that opens it, and follows the night theme (it used to fall back to a light background under light text)
  const d = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  const dp = await d.newPage();
  await dp.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await dp.waitForSelector('#colMain .w', { timeout: 20000 });
  await dp.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'night');
    document.body.dataset.theme = 'night';
    window.IYUN_REVIEW_CHIP.open(document.body);
  });
  await dp.waitForSelector('.rc-dialog:not([hidden])', { state: 'attached' });
  ok('the daf reader keeps the markup dialog off the screen', !(await dp.isVisible('.rc-dialog')));
  const nightDlg = await dp.evaluate(() => {
    const lum = (c) => {
      const m = c.match(/\d+/g).map(Number);
      return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000;
    };
    const s = getComputedStyle(document.querySelector('.rc-dialog'));
    return { bg: lum(s.backgroundColor), fg: lum(s.color) };
  });
  ok('the markup dialog is dark with light text in the night theme', nightDlg.bg < 90 && nightDlg.fg > 150, JSON.stringify(nightDlg));
  await d.close();
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  if (server) server.kill();
}
console.log('\n' + (fail ? fail + ' failed, ' : 'All ') + pass + ' checks passed');
process.exit(fail ? 1 : 0);
