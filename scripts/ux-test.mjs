// layout problems that only show at some screen sizes, found by looking at the pages the way a person does: nothing in a top bar sits on top of
// anything else or runs off the screen, the home page is centred, the reading-mode tabs stop at the Control Center, the Control Center can be closed,
// and the book reader's chapter list and floating button look like controls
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'ux-'));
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
const DAF = '/gemara.html?tractate=Arakhin&daf=22a';
async function open(url, width, height = 760, seed = false) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height } });
  if (seed)
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem(
          'iyun.progress.last',
          JSON.stringify({ title: 'Nazir', daf: '4a', at: Date.now() })
        );
        localStorage.setItem(
          'iyun.recent.v1',
          JSON.stringify([
            { title: 'Nazir', daf: '3b' },
            { title: 'Berakhot', daf: '11a' },
            { title: 'Shabbat', daf: '11a' },
            { title: 'Shabbat', daf: '10a' },
            { title: 'Arakhin', daf: '22b' },
          ])
        );
      } catch {}
    });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + url);
  if (url.startsWith('/gemara.html'))
    await page.waitForFunction(
      () => window.IYUN_DAFS && !/Loading the daf/.test(document.body.innerText),
      null,
      { timeout: 30000 }
    );
  else await page.waitForTimeout(1200);
  await page.waitForTimeout(500);
  return { page, ctx, errors };
}
try {
  console.log('Top bars: nothing overlaps and nothing runs off the screen');
  const pages = [
    ['home', '/'],
    ['daf reader', DAF],
    ['book reader', '/book.html?name=Genesis&category=Tanakh&ref=41'],
    ['Daf Yomi', '/daf-yomi.html'],
    ['notes', '/notes.html'],
    ['about', '/about.html'],
    ['verb practice', '/verbs.html'],
  ];
  for (const [name, url] of pages) {
    const bad = [];
    for (const w of [360, 390, 600, 768, 900, 1000, 1100, 1280]) {
      const { page, ctx } = await open(url, w);
      const r = await page.evaluate(() => {
        const head = document.querySelector('header, .topbar, .page-head');
        if (!head) return { over: [], off: [] };
        const els = [
          ...head.querySelectorAll('a, button, select, input, .brand, .wordmark'),
        ].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 2 && r.height > 2 && e.offsetParent !== null;
        });
        const lab = (e) =>
          (e.id || e.className || e.tagName).toString().slice(0, 20) +
          ':' +
          (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 12);
        const over = [];
        for (let i = 0; i < els.length; i++)
          for (let j = i + 1; j < els.length; j++) {
            if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
            const A = els[i].getBoundingClientRect(),
              C = els[j].getBoundingClientRect();
            if (
              Math.min(A.right, C.right) - Math.max(A.left, C.left) > 3 &&
              Math.min(A.bottom, C.bottom) - Math.max(A.top, C.top) > 3
            )
              over.push(lab(els[i]) + ' x ' + lab(els[j]));
          }
        return {
          over,
          off: els.filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map(lab),
        };
      });
      if (r.over.length || r.off.length) bad.push(w + ' px: ' + r.over.concat(r.off).join('; '));
      await ctx.close();
    }
    ok('the top bar of the ' + name + ' is clean at 8 widths', bad.length === 0, bad.join(' | '));
  }

  console.log('Home page');
  for (const [w, h] of [
    [1000, 710],
    [1280, 800],
    [390, 844],
  ]) {
    const { page, ctx } = await open('/', w, h, true);
    const r = await page.evaluate(() => {
      const c = document.querySelector('.resume-card').getBoundingClientRect();
      const row = document.querySelector('.recent-row').getBoundingClientRect();
      const shortcuts = Math.max(
        ...[...document.querySelectorAll('.hero-shortcuts a')].map(
          (e) => e.getBoundingClientRect().bottom
        )
      );
      return {
        off: Math.abs(c.x + c.width / 2 - innerWidth / 2),
        rowOff: Math.abs(row.x + row.width / 2 - innerWidth / 2),
        gap:
          document.querySelector('.resume-card').getBoundingClientRect().top -
          document.querySelector('.hero-note').getBoundingClientRect().bottom,
        h1Top: document.querySelector('h1').getBoundingClientRect().top,
        shortcuts,
        chevron: document.querySelector('.hero-down').getBoundingClientRect().bottom,
        vh: innerHeight,
      };
    });
    ok(
      'the Continue learning card is centred at ' + w + ' px',
      r.off <= 2 && r.rowOff <= 2,
      JSON.stringify(r)
    );
    ok('and sits below the subtitle, not on it, at ' + w + ' px', r.gap >= 8, JSON.stringify(r));
    ok(
      'the heading clears the shortcut buttons at ' + w + ' px',
      r.h1Top >= r.shortcuts,
      JSON.stringify(r)
    );
    ok('the scroll arrow is still on screen at ' + w + ' px', r.chevron <= r.vh, JSON.stringify(r));
    await ctx.close();
  }

  console.log('Daf reader with the Control Center open (a window about 1000 px wide)');
  {
    const { page, ctx, errors } = await open(DAF, 1000, 710);
    await page.click('#readModeBtn');
    if (await page.evaluate(() => document.body.classList.contains('control-hidden')))
      await page.click('#controlToggle');
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => {
      const panel = document.getElementById('controlCenter').getBoundingClientRect();
      const tabs = document.querySelector('.pane-tabs').getBoundingClientRect();
      const next = document.getElementById('navNext').getBoundingClientRect();
      const apps = document.getElementById('appsToggle').getBoundingClientRect();
      return {
        panelLeft: panel.left,
        panelRight: panel.right,
        tabsRight: tabs.right,
        nextRight: next.right,
        appsRight: apps.right,
      };
    });
    ok(
      'the reading-mode tabs stop at the edge of the Control Center',
      r.tabsRight <= r.panelLeft + 1,
      JSON.stringify(r)
    );
    ok(
      'the Next button of the daf picker stays inside the panel',
      r.nextRight <= r.panelRight - 4,
      JSON.stringify(r)
    );
    ok(
      'the floating Apps button is beside the panel, not on it',
      r.appsRight <= r.panelLeft,
      JSON.stringify(r)
    );
    ok(
      'the Control Center has a visible Close button on a wide screen',
      await page.isVisible('#controlClose')
    );
    await page.click('#controlClose');
    await page.waitForTimeout(300);
    ok(
      'Close shuts the panel',
      await page.evaluate(() => document.body.classList.contains('control-hidden'))
    );
    await page.click('#controlToggle');
    await page.waitForTimeout(300);
    await page.focus('#dafJump');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    ok(
      'Escape shuts the panel when focus is inside it',
      await page.evaluate(() => document.body.classList.contains('control-hidden'))
    );
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    const { page, ctx } = await open(DAF, 1280, 800);
    const hit = await page.evaluate(() => {
      const w = document.querySelector('.wordmark').getBoundingClientRect();
      const e = document.elementFromPoint(w.x + w.width / 2, w.y + w.height / 2);
      return e && e.closest('a') ? e.closest('a').getAttribute('href') : null;
    });
    ok(
      'the Iyun wordmark of the daf reader is a working link home',
      hit === 'index.html',
      String(hit)
    );
    await ctx.close();
  }

  console.log('Book reader');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=41', 1000, 710);
    const r = await page.evaluate(() => {
      const list = document.getElementById('sectionsList');
      const links = [...list.querySelectorAll('a')];
      const tops = new Set(links.map((a) => Math.round(a.getBoundingClientRect().top)));
      const cur = list.querySelector('.current').getBoundingClientRect();
      const fab = getComputedStyle(document.getElementById('appsToggle'));
      return {
        compact: list.classList.contains('compact'),
        perRow: Math.round(links.length / tops.size),
        currentVisible: cur.top > 0 && cur.bottom < innerHeight,
        fabBg: fab.backgroundColor,
        fabBorder: fab.borderTopWidth,
      };
    });
    ok('chapters are a grid with several to a row', r.compact && r.perRow >= 3, JSON.stringify(r));
    ok(
      'the chapter you are in shows without scrolling the list',
      r.currentVisible,
      JSON.stringify(r)
    );
    ok(
      'the Apps button is a round control with its own background',
      r.fabBg !== 'rgba(0, 0, 0, 0)' && r.fabBorder !== '0px',
      JSON.stringify(r)
    );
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
