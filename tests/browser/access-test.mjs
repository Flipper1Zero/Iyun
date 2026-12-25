// two ways of using the site that a mouse-and-wifi test never tries: only the keyboard, and no connection keyboard: tab goes through the page, never gets stuck, every stop shows where it is, and the skip link jumps over the header offline: a page opened once with the service worker running opens again with the network off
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'access-'));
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
function ok(name, cond, detail = '') {
  total++;
  if (cond) console.log('  ✓ ' + name);
  else {
    failed++;
    console.log('  ✗ ' + name + (detail ? ' :: ' + detail : ''));
  }
}
const browser = await chromium.launch();
const DAF = '/gemara.html?tractate=Berakhot&daf=2a';
try {
  console.log('Keyboard only');
  for (const [name, url, width] of [
    ['home', '/', 1280],
    ['daf reader', DAF, 1280],
    ['book reader', '/book.html?name=Genesis&category=Tanakh&ref=1', 1280],
    ['Daily Learning', '/limud-yomi.html', 1280],
    ['glossary', '/glossary.html', 390],
    ['verb practice', '/verbs.html', 1280],
    ['notes', '/notes.html', 1280],
  ]) {
    const ctx = await browser.newContext({
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
      viewport: { width, height: 800 },
    });
    const page = await ctx.newPage();
    await page.goto(BASE + url);
    if (url.startsWith('/gemara.html'))
      await page.waitForFunction(
        () => window.IYUN_DAFS && !/Loading the daf/.test(document.body.innerText),
        null,
        { timeout: 30000 }
      );
    else await page.waitForTimeout(1500);
    const stops = [];
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Tab');
      // the site scrolls smoothly (unless motion is reduced), so let the scroll finish before looking at where the focus ended up
      await page.evaluate(
        () =>
          new Promise((done) => {
            let y = scrollY,
              still = 0;
            const t = setInterval(() => {
              if (scrollY === y) {
                if (++still >= 3) {
                  clearInterval(t);
                  done();
                }
              } else {
                y = scrollY;
                still = 0;
              }
            }, 60);
          })
      );
      const s = await page.evaluate(() => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        const r = e.getBoundingClientRect();
        const cs = getComputedStyle(e);
        const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
        const shadow = cs.boxShadow && cs.boxShadow !== 'none';
        const label =
          (e.id ? '#' + e.id : '') +
          ' ' +
          (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 24);
        return {
          label,
          showsFocus:
            outline ||
            shadow ||
            cs.textDecorationLine === 'underline' ||
            cs.backgroundColor !== getComputedStyle(document.body).backgroundColor,
          inView: r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth,
          visible: r.width > 0 && r.height > 0,
        };
      });
      if (s) stops.push(s);
    }
    const distinct = new Set(stops.map((s) => s.label)).size;
    ok(
      name + ': Tab reaches many different controls (no trap)',
      distinct >= 8,
      distinct + ' distinct'
    );
    const noFocus = stops.filter((s) => !s.showsFocus).map((s) => s.label);
    ok(
      name + ': every stop shows where the focus is',
      noFocus.length === 0,
      [...new Set(noFocus)].slice(0, 4).join(' | ')
    );
    const offScreen = stops.filter((s) => s.visible && !s.inView).map((s) => s.label);
    ok(
      name + ': the page scrolls to the control that has the focus',
      offScreen.length === 0,
      [...new Set(offScreen)].slice(0, 4).join(' | ')
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 1280, height: 800 },
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/about.html');
    await page.keyboard.press('Tab');
    const skip = await page.evaluate(() => {
      const e = document.activeElement;
      return e && e.classList.contains('skip-link')
        ? e.getAttribute('href')
        : e && e.textContent.trim().slice(0, 20);
    });
    ok(
      'the first Tab on an information page lands on the skip link',
      skip === '#main',
      String(skip)
    );
    await page.keyboard.press('Enter');
    const after = await page.evaluate(() => location.hash);
    ok('and Enter jumps to the content', after === '#main', after);
    await ctx.close();
  }

  console.log('Offline');
  for (const [name, url, ready] of [
    ['the home page', '/', () => !!document.querySelector('h1')],
    [
      'the glossary',
      '/glossary.html',
      () => document.querySelectorAll('#glossary tbody tr').length > 20,
    ],
    [
      'the daf reader (Berakhot 2a)',
      DAF,
      () => !!window.IYUN_DAFS && !/Loading the daf/.test(document.body.innerText),
    ],
  ]) {
    const ctx = await browser.newContext({
      serviceWorkers: 'allow',
      viewport: { width: 1000, height: 700 },
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + url);
    await page.waitForFunction(ready, null, { timeout: 30000 }).catch(() => {});
    // wait for the worker to be in charge and its shell cache to be filled
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true)).catch(() => false);
    await page
      .waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 })
      .catch(() => {});
    await page.reload();
    await page.waitForFunction(ready, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await ctx.setOffline(true);
    await page.reload().catch(() => {});
    const shown = await page
      .waitForFunction(ready, null, { timeout: 20000 })
      .then(() => true)
      .catch(() => false);
    ok(name + ' opens again with no connection', shown);
    ok(
      name + ' shows the page, not the browser offline error',
      await page.evaluate(() => !!document.querySelector('header, .topbar, .page-head, main'))
    );
    await ctx.setOffline(false);
    await ctx.close();
  }
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
