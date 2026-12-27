// two wcag 2.2 aa checks that axe cannot run on its own: 1.4.12 text spacing: with the spacing a reader may force (line height 1.5, letter spacing 0.12em, word spacing 0.16em, paragraph spacing 2em)
//         nothing may be cut off and nothing may start scrolling sideways
// 2.4.11 focus not obscured: a control that has keyboard focus is not completely hidden behind a sticky bar run: node tests/browser/wcag-test.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
let failed = 0,
  total = 0;
function ok(name, cond, detail = '') {
  total++;
  if (!cond) failed++;
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'wcag-'));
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
const PAGES = [
  ['home', '/'],
  ['daf reader', '/gemara.html?tractate=Berakhot&daf=2a'],
  ['book reader', '/book.html?name=Bereishit&category=Tanach&ref=1'],
  ['Daily Learning', '/limud-yomi.html'],
  ['notes', '/notes.html'],
  ['about', '/about.html'],
  ['glossary', '/glossary.html'],
  ['verb practice', '/verbs.html'],
  ['study sets', '/sets.html'],
  ['letters', '/letters.html'],
  ['compare', '/compare.html'],
  ['chavruta', '/chavruta.html'],
  ['privacy', '/privacy.html'],
  ['terms', '/terms.html'],
];
const SPACING = `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }`;
const browser = await chromium.launch();
try {
  console.log('Text spacing (1.4.12)');
  for (const [w, h] of [
    [390, 800],
    [1280, 800],
  ]) {
    for (const [name, url] of PAGES) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        serviceWorkers: 'block',
      });
      const page = await ctx.newPage();
      await page.goto(BASE + url);
      await page.waitForTimeout(1200);
      await page.addStyleTag({ content: SPACING });
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const sideways = document.documentElement.scrollWidth - vw;
        // a label or heading that is cut off: it hides its overflow and the text is wider or taller than its box
        const clipped = [];
        for (const el of document.querySelectorAll(
          'button, a, label, h1, h2, h3, summary, [role=button], .btn'
        )) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || !el.getClientRects().length)
            continue;
          if (el.closest('[hidden]') || el.closest('[aria-hidden=true]')) continue;
          const hides =
            /hidden|clip/.test(cs.overflowX + cs.overflowY) && cs.overflowY !== 'visible';
          if (
            hides &&
            (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) &&
            (el.textContent || '').trim()
          ) {
            const rect = el.getBoundingClientRect();
            // text kept for screen readers only is cut to a pixel on purpose
            if (rect.width > 2 && rect.height > 2)
              clipped.push(
                (el.id || el.className || el.tagName).toString().slice(0, 40) +
                  ' "' +
                  el.textContent.trim().slice(0, 24) +
                  '"'
              );
          }
        }
        return { sideways, clipped: clipped.slice(0, 6) };
      });
      ok(
        name +
          ' at ' +
          w +
          ' px keeps working with forced text spacing: no sideways scroll and no cut-off labels',
        r.sideways <= 1 && r.clipped.length === 0,
        JSON.stringify(r)
      );
      await ctx.close();
    }
  }
  console.log('Focus not obscured (2.4.11)');
  for (const [w, h] of [
    [390, 800],
    [1280, 800],
  ]) {
    for (const [name, url] of PAGES) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        serviceWorkers: 'block',
      });
      const page = await ctx.newPage();
      await page.goto(BASE + url);
      await page.waitForTimeout(1200);
      const hidden = [];
      for (let i = 0; i < 45; i++) {
        await page.keyboard.press('Tab');
        const r = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) return null;
          // a grid of points over the part of the control that is inside the window (a tall scrolling column is only partly in it)
          const x0 = Math.max(rect.left, 0) + 1,
            x1 = Math.min(rect.right, innerWidth) - 1,
            y0 = Math.max(rect.top, 0) + 1,
            y1 = Math.min(rect.bottom, innerHeight) - 1,
            pts = [];
          if (x1 > x0 && y1 > y0)
            for (let i = 0; i < 5; i++)
              for (let j = 0; j < 5; j++)
                pts.push([x0 + ((x1 - x0) * i) / 4, y0 + ((y1 - y0) * j) / 4]);
          if (!pts.length) return { off: true, label: (el.id || el.tagName).toString() };
          let seen = 0;
          for (const [x, y] of pts) {
            const top = document.elementFromPoint(x, y);
            if (top && (top === el || el.contains(top) || top.contains(el))) seen++;
          }
          return {
            seen,
            of: pts.length,
            label: (el.id || el.getAttribute('aria-label') || el.tagName).toString().slice(0, 40),
          };
        });
        if (r && !r.off && r.seen === 0) hidden.push(r.label);
      }
      ok(
        name + ' at ' + w + ' px: no control with keyboard focus is completely covered',
        hidden.length === 0,
        hidden.slice(0, 5).join(', ')
      );
      await ctx.close();
    }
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
