// runs axe's color-contrast rule on the main pages in the night and sepia themes (a11y.mjs only covers the day theme), starts its own server on a random port w/ a throwaway data dir, exits 1 on any contrast failure, run: node tests/browser/theme-contrast-test.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const axeSrc = fs.readFileSync(path.join(root, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-'));
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const pages = [
  '/gemara.html?tractate=Berakhot&daf=2a',
  '/book.html?name=Bereishit&category=Tanach&ref=1',
  '/index.html',
  '/daf-yomi.html',
];
let fail = 0,
  pass = 0;
const browser = await chromium.launch();
try {
  for (const theme of ['night', 'sepia', 'light']) {
    for (const u of pages) {
      // the test injects axe as an inline script, so it needs the page's content-security-policy out of the way (the app itself is checked by every other test)
      const ctx = await browser.newContext({
        bypassCSP: true,
        viewport: { width: 390, height: 800 },
      });
      await ctx.addInitScript(t => {
        localStorage.setItem('iyun.workspace.appearance.v1',JSON.stringify({theme:t}));
      },theme);
      const p = await ctx.newPage();
      await p.goto(BASE + u);
      await p.waitForTimeout(1800);
      await p.evaluate((t) => {
        const readerTheme = t === 'light' ? 'day' : t;
        document.documentElement.setAttribute('data-theme', readerTheme);
        document.body.dataset.theme = readerTheme;
      }, theme);
      // switching the theme starts colour transitions, axe has to read the final colours and not a blend, so wait until no finite animation or transition is still running
      await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 10000 });
      await p.addScriptTag({ content: axeSrc });
      const bad = await p.evaluate(async () => {
        const r = await axe.run({ runOnly: ['color-contrast'] });
        return r.violations.flatMap((v) =>
          v.nodes.map(
            (n) => n.target.join(' ') + ' (' + (n.any[0]?.message || '').slice(0, 160) + ')'
          )
        );
      });
      const good = bad.length === 0;
      console.log(
        (good ? '  ✓ ' : '  ✗ ') + theme + ' ' + u + (good ? '' : ': ' + bad.slice(0, 3).join(', '))
      );
      good ? pass++ : fail++;
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log('\n' + (fail ? fail + ' failed, ' : 'All ') + pass + ' checks passed');
process.exit(fail ? 1 : 0);
