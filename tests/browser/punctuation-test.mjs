// the suggested punctuation layer: off until asked for, drawn on the main text, remembered, kept out of the public build until a person has reviewed it
import { spawn, spawnSync } from 'child_process';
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'punct-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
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
try {
  // the data file says what it is
  const file = JSON.parse(fs.readFileSync(path.join(root, 'punctuation/berachot.json'), 'utf8'));
  ok('the file says it is machine made and not reviewed', file.machine === true && file.reviewed === false && /Waxman/.test(file.source));
  ok('the index lists it', JSON.parse(fs.readFileSync(path.join(root, 'punctuation/index.json'), 'utf8')).tractates.includes('berachot'));
  const marks = Object.values(file.dafim).reduce((n, d) => n + Object.keys(d.s).length, 0);
  ok('marks were placed on many words', marks > 10000, String(marks));

  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const text = () => page.evaluate(() => [...document.querySelectorAll('#colMain .w')].map((w) => w.textContent).join(''));
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2b');
  await page.waitForSelector('#colMain .w');
  await page.waitForFunction(() => !document.getElementById('suggestRow').hidden);
  ok(
    'the switch shows for a tractate that has a file',
    !(await page.evaluate(() => document.getElementById('suggestRow').hidden))
  );
  ok('it starts off', !(await page.evaluate(() => document.getElementById('suggest').checked)));
  const plain = await text();
  ok('with it off there are no question marks or quotation marks on the page', !/[?״]/.test(plain));
  await page.evaluate(() => {
    const c = document.getElementById('suggest');
    c.checked = true;
    c.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelector('#colMain .w') && /״/.test(document.getElementById('colMain').textContent));
  const marked = await text();
  ok('turning it on adds commas and quotation marks', (marked.match(/,/g) || []).length > (plain.match(/,/g) || []).length + 10 && /״/.test(marked));
  ok('the words themselves are not changed', marked.replace(/[,.:;?!״\s]/g, '') === plain.replace(/[,.:;?!״\s]/g, ''));
  await page.reload();
  await page.waitForSelector('#colMain .w');
  await page.waitForFunction(() => /״/.test(document.getElementById('colMain').textContent));
  ok('the choice is remembered', await page.evaluate(() => document.getElementById('suggest').checked));
  await page.evaluate(() => {
    const c = document.getElementById('suggest');
    c.checked = false;
    c.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(() => !/״/.test(document.getElementById('colMain').textContent));
  ok(
    'turning it off takes the marks away again',
    !/[?״]/.test(await text()) && !(await page.evaluate(() => document.getElementById('suggest').checked))
  );

  // a tractate without a file has no switch
  await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=10a');
  await page.waitForSelector('#colMain .w');
  await page.waitForTimeout(500);
  ok('a tractate with no file has no switch', await page.evaluate(() => document.getElementById('suggestRow').hidden));
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();

  // the public build leaves the file out until it says reviewed
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
  const build = (env) => spawnSync(process.execPath, ['scripts/build/build-site.mjs'], { cwd: root, env: { ...process.env, IYUN_DIST_DIR: out, ...env }, encoding: 'utf8' });
  build({});
  ok('the public build has no punctuation file', !fs.existsSync(path.join(out, 'punctuation/berachot.json')));
  ok('and its index lists none', JSON.parse(fs.readFileSync(path.join(out, 'punctuation/index.json'), 'utf8')).tractates.length === 0);
  build({ IYUN_INCLUDE_DRAFTS: '1' });
  ok('a preview build keeps it', fs.existsSync(path.join(out, 'punctuation/berachot.json')) && JSON.parse(fs.readFileSync(path.join(out, 'punctuation/index.json'), 'utf8')).tractates.includes('berachot'));
  fs.rmSync(out, { recursive: true, force: true });
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
