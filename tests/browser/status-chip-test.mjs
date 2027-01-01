// checks the markup status badge: states + wording (an ai check is never shown as a person's review), the dialog, and that the old per-tap "Draft markup" line is gone from the translation strip run: node tests/browser/status-chip-test.mjs [--base=http://localhost:8000]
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
// a real touch at the element (page.tap scrolls first and can time out on fixed bars)
const touch = async (page, sel) => {
  const box = await (await page.$(sel)).boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};
// this design shows no review status in the reader; what the labels and their window say is still worked out underneath, so these checks take that one rule away and read it
const reveal = (page) => page.evaluate(() => {
  const named = (r) => r.selectorText && /(^|, )\.review-chip, /.test(r.selectorText) && r.style.display === 'none';
  for (const sheet of document.styleSheets) for (let i = sheet.cssRules.length - 1; i >= 0; i--) if (named(sheet.cssRules[i])) sheet.deleteRule(i);
});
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
  const chip = '.review-chip-amud';
  await page.waitForSelector(chip + ':not([hidden])', { state: 'attached' });
  ok('no review status stands in the reader', await page.evaluate(() => [...document.querySelectorAll('.review-chip, .xl-prov, .rc-dialog')].every((e) => !e.getClientRects().length)));
  await reveal(page);
  console.log('A draft daf');
  ok(
    'the badge says Draft and not reviewed',
    (await page.textContent(chip)) === 'Draft · not reviewed'
  );
  await page.tap('#colMain .w >> nth=2');
  await page.waitForTimeout(500);
  const strip = await page.$eval('#xlText', (e) => e.innerText);
  ok(
    'the translation strip no longer repeats the draft warning',
    !/Draft markup|awaiting review/.test(strip),
    strip
  );
  await page.keyboard.press('Escape'); // closes the dictionary card the word tap opened, it sits over the badge
  await page.waitForTimeout(200);
  const box = await (await page.$(chip)).boundingBox();
  ok('the badge is a 44px touch target', box.height >= 44, String(box.height));
  await touch(page, chip);
  await page.waitForSelector('.rc-dialog:not([hidden])');
  const dlg = await page.$eval('.rc-dialog', (e) => e.innerText);
  ok(
    'the dialog explains draft / AI-checked / reviewed',
    /Draft/.test(dlg) && /AI-checked/.test(dlg) && /Reviewed by a person/.test(dlg)
  );
  const cov = await page.$eval('.rc-cov', (e) => e.innerText);
  ok(
    'the dialog counts what this daf has: Gemara, Rashi, Tosafot, markup',
    /Gemara translation\s+all \d+/.test(cov) &&
      /Rashi translation/.test(cov) &&
      /Tosafot translation/.test(cov) &&
      /Argument markup\s+\d+ phrases/.test(cov),
    cov
  );
  ok(
    'the dialog says an AI check is not a review',
    /not a review/.test(dlg) && /never does/.test(dlg)
  );
  ok(
    'focus moves into the dialog',
    await page.evaluate(() => document.activeElement.classList.contains('rc-x'))
  );
  ok(
    'the dialog links to the review page for this daf',
    await page.$eval('.rc-link', (a) =>
      /review\.html\?tractate=Berakhot&daf=2a/.test(a.getAttribute('href'))
    )
  );
  await page.keyboard.press('Escape');
  ok(
    'Escape closes it and focus returns to the badge',
    await page.evaluate(
      () =>
        document.querySelector('.rc-dialog').hidden &&
        document.activeElement.classList.contains('review-chip')
    )
  );
  console.log('Other states (the data is set in the page, the wording is what is checked)');
  const label = async () => page.textContent(chip);
  await page.evaluate(() => {
    window.IYUN_AI_CHECK[window.IYUN_DAF_ID] = { actor: 'TestAI', verdict: 'agrees' };
    window.dispatchEvent(
      new CustomEvent('iyun:daf', { detail: { id: window.IYUN_DAF_ID, daf: '2a' } })
    );
  });
  ok(
    'an AI check reads "AI-checked · needs a person"',
    (await label()) === 'AI-checked · needs a person',
    await label()
  );
  ok('and never says reviewed', !/Reviewed/.test(await label()));
  await page.evaluate(() => {
    window.IYUN_AI_CHECK[window.IYUN_DAF_ID].verdict = 'issues';
    window.dispatchEvent(
      new CustomEvent('iyun:daf', { detail: { id: window.IYUN_DAF_ID, daf: '2a' } })
    );
  });
  ok(
    'flagged issues read as needing a person',
    (await label()) === 'AI flagged issues · needs a person',
    await label()
  );
  await page.evaluate(() => {
    window.IYUN_ANNOTATION_STATUS[window.IYUN_DAF_ID] = 'reviewed';
    window.IYUN_DEFAULT_MARKS[window.IYUN_DAF_ID] = Object.assign(
      {},
      window.IYUN_DEFAULT_MARKS[window.IYUN_DAF_ID],
      { reviewer: 'Test Reviewer', reviewedAt: '2026-01-02' }
    );
    window.dispatchEvent(
      new CustomEvent('iyun:daf', { detail: { id: window.IYUN_DAF_ID, daf: '2a' } })
    );
  });
  ok(
    'a signed-off daf reads "Reviewed by a person"',
    (await label()) === 'Reviewed by a person',
    await label()
  );
  await touch(page, chip);
  await page.waitForSelector('.rc-dialog:not([hidden])');
  const rd = await page.$eval('.rc-now', (e) => e.innerText);
  ok(
    'the dialog names the reviewer and date',
    /Test Reviewer/.test(rd) && /2026-01-02/.test(rd),
    rd
  );
  await page.keyboard.press('Escape');
  console.log('A daf with no preset');
  await page.evaluate(() => {
    delete window.IYUN_ANNOTATION_STATUS[window.IYUN_DAF_ID];
    window.dispatchEvent(
      new CustomEvent('iyun:daf', { detail: { id: window.IYUN_DAF_ID, daf: '2a' } })
    );
  });
  ok('no badge when there is nothing to label', await page.$eval(chip, (e) => e.hidden));
  console.log('A daf where a layer is missing');
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=46a');
  await page.waitForSelector('#colMain .w', { timeout: 20000 });
  await reveal(page);
  await page.waitForSelector(chip + ':not([hidden])');
  await touch(page, chip);
  await page.waitForSelector('.rc-dialog:not([hidden])');
  const miss = await page.$eval('.rc-cov', (e) => e.innerText);
  ok(
    'Tosafot with no English reads "none yet (0 of 4)", not blank',
    /Tosafot translation\s+none yet \(0 of 4\)/.test(miss),
    miss
  );
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
  const d = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
  });
  const dp = await d.newPage();
  await dp.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await dp.waitForSelector('#colMain .w', { timeout: 20000 });
  await reveal(dp);
  await dp.waitForSelector('.review-chip-bar:not([hidden])');
  ok(
    'desktop shows the badge by the markup bar',
    (await dp.textContent('.review-chip-bar')) === 'Draft · not reviewed'
  );
  // everything in the fixed-height markup bar has to stay inside it (the badge and phrase-note buttons used to spill out)
  const spill = await dp.evaluate(() => {
    const m = document.getElementById('markbar').getBoundingClientRect();
    return [
      ...document.querySelectorAll('#markbar button, #markbar .mb-name, #markbar .review-chip'),
    ]
      .filter((e) => e.getClientRects().length)
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return (
          r.left < m.left - 1 ||
          r.right > m.right + 1 ||
          r.top < m.top - 1 ||
          r.bottom > m.bottom + 1
        );
      })
      .map((e) => e.id || e.className);
  });
  ok('desktop: nothing spills out of the markup bar', spill.length === 0, spill.join(', '));
  ok(
    'and not the phone one',
    await dp.$eval(
      '.review-chip-amud',
      (e) => getComputedStyle(e).display === 'none' || e.getBoundingClientRect().width === 0
    )
  );
  // each argument role has its own line style, so no role is told apart by color alone
  await dp.goto(BASE + '/gemara.html?tractate=Berakhot&daf=46a'); // this daf uses every role
  await dp.waitForSelector('#colMain .w', { timeout: 20000 });
  await reveal(dp);
  await dp.click('#mbModes [data-mode=all]');
  await dp.waitForTimeout(400);
  const lines = await dp.evaluate(() => {
    const o = {};
    document.querySelectorAll('#colMain .w[data-cat]').forEach((w) => {
      const c = getComputedStyle(w);
      o[w.dataset.cat] = c.textDecorationLine + ' ' + c.textDecorationStyle;
    });
    return o;
  });
  const kinds = new Set(Object.values(lines).filter((v) => !v.startsWith('none')));
  ok(
    'the five non-default roles each get a different line style',
    kinds.size === 5,
    JSON.stringify(lines)
  );
  await dp.click('#controlToggle'); // opens the settings card
  await dp.waitForTimeout(400);
  const railClear = await dp.evaluate(() => {
    const r = document.querySelector('.page-rail').getBoundingClientRect();
    const c = document.getElementById('controlCenter'), b = c.getBoundingClientRect();
    // the card floats over the page, so where the two meet the card has to be the one on top
    const over = r.right > b.left && r.top < b.bottom;
    return b.width > 0 && (!over || c.contains(document.elementFromPoint((Math.max(r.left, b.left) + Math.min(r.right, b.right)) / 2, (Math.max(r.top, b.top) + Math.min(r.bottom, b.bottom)) / 2)));
  });
  ok('the page rail does not sit on top of the open control panel', railClear);
  // the strip says where the english comes from: a preset (draft) line is labeled a draft translation, hebrew mode says hebrew text
  const prov = await dp.evaluate(() =>
    [...document.querySelectorAll('#xlText .xl-meta .xl-prov')].map((x) => x.textContent)
  );
  ok(
    'the phrase strip labels a draft translation as not reviewed',
    prov.length === 1 && /^Draft translation/.test(prov[0]),
    prov.join('|')
  );
  await dp.evaluate(() => document.getElementById('qsHebrew').click());
  await dp.waitForTimeout(400);
  const provHe = await dp.evaluate(() =>
    [...document.querySelectorAll('#xlText .xl-meta .xl-prov')].map((x) => x.textContent)
  );
  ok(
    'and says Hebrew text when the strip shows the Hebrew',
    provHe.length === 1 && provHe[0] === 'Hebrew text',
    provHe.join('|')
  );
  await dp.evaluate(() => document.getElementById('qsEnglish').click());
  // keyboard: tab stays inside the open dialog, and escape closes it from anywhere and gives focus back
  await dp.evaluate(() => {
    document.documentElement.removeAttribute('data-theme');
    delete document.body.dataset.theme;
    window.IYUN_REVIEW_CHIP.open(document.querySelector('.review-chip-bar'));
  });
  for (let i = 0; i < 6; i++) await dp.keyboard.press('Tab');
  ok(
    'tab stays inside the markup dialog',
    await dp.evaluate(() => !!document.activeElement.closest('.rc-dialog'))
  );
  await dp.keyboard.press('Escape');
  ok(
    'escape closes it and focus goes back to the chip',
    await dp.evaluate(
      () =>
        document.querySelector('.rc-dialog').hidden &&
        document.activeElement.classList.contains('review-chip')
    )
  );
  // dialogs follow the night theme (they used to fall back to a light background under light text)
  await dp.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'night');
    document.body.dataset.theme = 'night';
    document.querySelector('.review-chip-amud,.review-chip-bar').click();
  });
  await dp.waitForSelector('.rc-dialog:not([hidden])');
  const nightDlg = await dp.evaluate(() => {
    const lum = (c) => {
      const m = c.match(/\d+/g).map(Number);
      return (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000;
    };
    const d = getComputedStyle(document.querySelector('.rc-dialog'));
    return { bg: lum(d.backgroundColor), fg: lum(d.color) };
  });
  ok(
    'the markup dialog is dark with light text in the night theme',
    nightDlg.bg < 90 && nightDlg.fg > 150,
    JSON.stringify(nightDlg)
  );
  await d.close();
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  if (server) server.kill();
}
console.log('\n' + (fail ? fail + ' failed, ' : 'All ') + pass + ' checks passed');
process.exit(fail ? 1 : 0);
