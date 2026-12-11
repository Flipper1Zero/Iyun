// Takes a screenshot of every main page at the widths people actually use, and reports sideways scrolling,
// script errors and failed requests on the way. Used for the visual review of the design.
//   node scripts/design-shots.mjs [outDir] [--widths=320,390,1440] [--pages=home,about]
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
const args = process.argv.slice(2);
const out = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(os.tmpdir(), 'iyun-shots'));
const opt = (name, dflt) => (args.find((a) => a.startsWith('--' + name + '='))?.split('=')[1] ?? dflt).split(',');
const WIDTHS = opt('widths', '320,375,390,768,1024,1440,1920').map(Number);
const PAGES = {
  home: '/',
  gemara: '/gemara.html?tractate=Berakhot&daf=2a',
  chumash: '/book.html?name=Genesis&category=Tanach&ref=1',
  rambam: '/book.html?name=Mishneh%20Torah%2C%20Foundations%20of%20the%20Torah&category=Halacha&group=Popular&ref=1',
  'daf-yomi': '/daf-yomi.html',
  notes: '/notes.html',
  chavruta: '/chavruta.html',
  write: '/write.html',
  reference: '/reference.html',
  about: '/about.html',
  privacy: '/privacy.html',
  terms: '/terms.html',
  review: '/review.html',
  compare: '/compare.html',
  glossary: '/glossary.html',
  letters: '/letters.html',
  verbs: '/verbs.html',
  markup: '/markup.html',
};
const names = opt('pages', Object.keys(PAGES).join(','));
fs.mkdirSync(out, { recursive: true });
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'shots-'));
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
let problems = 0;
try {
  for (const name of names) {
    for (const w of WIDTHS) {
      const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: w, height: w < 700 ? 800 : 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('requestfailed', (r) => errors.push('request failed: ' + r.url().replace(BASE, '')));
      await page.goto(BASE + PAGES[name]);
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.waitForTimeout(900);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      await page.screenshot({ path: path.join(out, name + '-' + w + '.png'), fullPage: ['home', 'about', 'reference', 'privacy', 'terms', 'glossary'].includes(name) }).catch(() => {});
      const bad = over > 0 || errors.length;
      if (bad) problems++;
      console.log((bad ? '  ✗ ' : '  ✓ ') + name + ' at ' + w + ' px' + (over > 0 ? ' · sideways scroll ' + over + ' px' : '') + (errors.length ? ' · ' + errors.join('; ') : ''));
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  srv.kill();
}
console.log('\nscreenshots in ' + out + (problems ? ' · ' + problems + ' with problems' : ' · no problems'));
process.exit(problems ? 1 : 0);
