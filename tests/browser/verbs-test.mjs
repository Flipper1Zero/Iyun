// browser checks for the verb stems practice page, the grammar data is a fixture with the one verb of genesis 1:1, so the answer is known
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'verbs-'));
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
const fixture = {
  '1:1': [
    'בראשית|b/7225|HR/Ncfsa',
    'ברא|1254 a|HVqp3ms',
    'אלהים|430|HNcmpa',
    'את|853|HTo',
    'השמים|d/8064|HTd/Ncmpa',
    'ואת|c/853|HC/To',
    'הארץ|d/776|HTd/Ncbsa',
  ],
};
const browser = await chromium.launch();
try {
  for (const mode of ['data', 'missing']) {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.route('**/texts/oshb/Gen.json', (route) =>
      mode === 'missing'
        ? route.fulfill({ status: 404, body: 'no' })
        : route.fulfill({ json: fixture })
    );
    await page.goto(BASE + '/verbs.html');
    if (mode === 'missing') {
      await page.waitForFunction(
        () => /not available/.test(document.getElementById('drill-status')?.textContent || ''),
        null,
        { timeout: 15000 }
      );
      ok(
        'a book without grammar data says so instead of showing nothing',
        /not available/.test(await page.textContent('#drill-status')) &&
          (await page.locator('.drill-choice').count()) === 0
      );
      ok('no script errors when the data is missing', errors.length === 0, errors.join(' | '));
      await ctx.close();
      continue;
    }
    await page.waitForSelector('.drill-choice', { timeout: 15000 });
    ok(
      'a verse with one marked word is shown',
      (
        await page.$$eval('.drill-verse mark', (m) =>
          m.map((x) => x.textContent.replace(/[^א-ת]/g, ''))
        )
      ).join() === 'ברא'
    );
    ok('four stems to choose from', (await page.$$('.drill-choice')).length === 4);
    ok(
      'the book list has all 39 books',
      (await page.$$eval('#drill-book option', (o) => o.length)) === 39
    );
    const choices = await page.$$eval('.drill-choice', (b) => b.map((x) => x.textContent));
    const wrong = choices.find((c) => c !== 'kal (qal)');
    await page.click('.drill-choice >> text="' + wrong + '"');
    let fb = await page.$eval('.drill-feedback', (f) => f.innerText);
    ok(
      'a wrong answer is told the right one with a plain hint',
      /Not quite/.test(fb) && /It is kal \(qal\)/.test(fb) && /basic/.test(fb),
      fb
    );
    ok(
      'the full grammar is shown',
      /verb, qal, perfect, third person, masculine, singular/.test(fb),
      fb
    );
    ok('the score counts it', /0 of 1 right/.test(fb), fb);
    ok(
      'the choices are locked after answering',
      (await page.$$eval('.drill-choice', (b) => b.every((x) => x.disabled))) === true
    );
    ok(
      'the right one is marked',
      (await page.$$eval('.drill-right', (b) => b.map((x) => x.textContent))).join() === 'kal (qal)'
    );
    ok(
      'the verse can be opened in the reader',
      (await page.getAttribute('.drill-feedback a', 'href')) ===
        'book.html?name=Genesis&category=Tanach&ref=1&seg=1'
    );
    await page.click('#drill-next');
    await page.waitForSelector('.drill-choice:not([disabled])');
    await page.click('.drill-choice >> text="kal (qal)"');
    fb = await page.$eval('.drill-feedback', (f) => f.innerText);
    ok(
      'a right answer is confirmed and the score updates',
      /^Right\./.test(fb) && /1 of 2 right/.test(fb),
      fb
    );
    // the form of the verb, and a score kept between visits
    await page.selectOption('#drill-mode', 'form');
    await page.waitForSelector('.drill-choice:not([disabled])');
    ok(
      'the form question is asked as such',
      /Which form/.test(await page.textContent('.drill-choices legend'))
    );
    const formChoices = await page.$$eval('.drill-choice', (x) => x.map((y) => y.textContent));
    ok(
      'with forms to choose from, not stems',
      formChoices.includes('avar (perfect)') && !formChoices.includes('kal (qal)'),
      formChoices.join()
    );
    await page.click('.drill-choice >> text="avar (perfect)"');
    fb = await page.$eval('.drill-feedback', (f) => f.innerText);
    ok(
      'the right form is confirmed with a plain hint',
      /^Right\./.test(fb) && /completed action/.test(fb),
      fb
    );
    ok('the score is kept on this device', /On this device so far: 1 of 1/.test(fb), fb);
    await page.reload();
    await page.waitForSelector('.drill-choice');
    await page.selectOption('#drill-mode', 'form');
    await page.waitForSelector('.drill-choice:not([disabled])');
    const wrongForm = (await page.$$eval('.drill-choice', (x) => x.map((y) => y.textContent))).find(
      (c) => c !== 'avar (perfect)'
    );
    await page.click('.drill-choice >> text="' + wrongForm + '"');
    fb = await page.$eval('.drill-feedback', (f) => f.innerText);
    ok(
      'it is still there after a reload and counts on',
      /On this device so far: 1 of 2/.test(fb),
      fb
    );
    await page.click('text=Reset my score');
    ok(
      'it can be reset',
      /Score reset/.test(await page.$eval('.drill-feedback', (f) => f.innerText))
    );
    ok(
      'and is then gone from the browser',
      await page.evaluate(() => localStorage.getItem('iyun.verbs.score.v1') === null)
    );
    ok('no script errors', errors.length === 0, errors.join(' | '));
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
