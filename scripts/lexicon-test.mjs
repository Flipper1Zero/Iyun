// tests the dictionary plumbing: the builder (never invents/keeps junk entries, needs a license) and the tap-a-word card.
// the entries below are TEST FIXTURES made up for this test only, they're never written into the real library
// run: node scripts/lexicon-test.mjs   (needs the built library + playwright, like the smoke test)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { keyNorm, plainText, buildLexicon } from './build-lexicon.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
if (!fs.existsSync(path.join(root, 'texts/names.json'))) {
  console.error('The library is missing. Run: npm run build');
  process.exit(1);
}
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}

console.log('Builder');
{
  ok(
    'niqqud + final letters are folded',
    keyNorm('מִלְּתָא') === keyNorm('מלתא') && keyNorm('אֲבָרְךְ') === keyNorm('אברכ')
  );
  ok(
    'definition html becomes plain text',
    plainText('<b>word</b><br>a &amp; b<script>x</script>') === 'word\na & bx'
  );
  const r = buildLexicon([
    JSON.stringify({ headword: 'א', definition: 'one', lexicon: 'T', license: 'L' }),
    JSON.stringify({ headword: 'ב', definition: '' }),
    JSON.stringify({ definition: 'no headword' }),
    'not json',
    '',
  ]);
  ok(
    'only complete entries are kept',
    r.count === 1 && r.skipped === 3,
    JSON.stringify([r.count, r.skipped])
  );
  const cli = (args) =>
    spawnSync(process.execPath, [path.join(root, 'scripts/build-lexicon.mjs'), ...args], {
      encoding: 'utf8',
    });
  ok(
    'no input file builds nothing and exits clean',
    cli([]).status === 0 && /nothing is invented/.test(cli([]).stdout)
  );
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lex-'));
  const noLic = path.join(tmp, 'nolicense.jsonl');
  fs.writeFileSync(noLic, JSON.stringify({ headword: 'א', definition: 'one' }) + '\n');
  const bad = cli([noLic, '--out', path.join(tmp, 'o1')]);
  ok(
    'entries without a license are refused',
    bad.status === 1 && !fs.existsSync(path.join(tmp, 'o1'))
  );
  const good = path.join(tmp, 'good.jsonl');
  fs.writeFileSync(
    good,
    JSON.stringify({ headword: 'אָב', definition: 'x', lexicon: 'T', license: 'L' }) + '\n'
  );
  const out = path.join(tmp, 'o2');
  ok(
    'a licensed file builds into --out only',
    cli([good, '--out', out]).status === 0 && fs.readdirSync(out).length === 1
  );
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('Tap-a-word card');
const PORT = 8450 + Math.floor(Math.random() * 40),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'lexcard-'));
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
try {
  // 1) a library w/ no dictionary: tapping a word shows no card
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForSelector('#colMain .w', { timeout: 20000 });
    await page.click('#colMain .w >> nth=3');
    await page.waitForTimeout(500);
    ok('no dictionary built means no card', (await page.$('.lex-card')) === null);
    ok('and no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 2) a library w/ a (fixture) dictionary, injected by intercepting the two requests
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/texts/names.json', async (route) => {
      const res = await route.fetch();
      const j = await res.json();
      j.lexicon = { name: 'Fixture Dictionary', license: 'Test only', count: 2 };
      await route.fulfill({ response: res, json: j });
    });
    let shardFile = null;
    await page.route('**/texts/lexicon/*.json', async (route) => {
      shardFile = route.request().url();
      const key = await page.evaluate(() => window.__fixKey);
      const map = {};
      map[key] = [{ h: 'FIXTURE', d: 'fixture meaning <img src=x onerror="window.__xss=1">' }];
      await route.fulfill({ json: map });
    });
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForSelector('#colMain .w', { timeout: 20000 });
    const word = await page.evaluate(() => {
      const w = document.querySelectorAll('#colMain .w')[3];
      window.__fixKey = window.IYUN_LEX.keyNorm(w.textContent);
      return w.textContent;
    });
    await page.click('#colMain .w >> nth=3');
    await page.waitForSelector('.lex-card:not([hidden])', { timeout: 8000 });
    const card = await page.$eval('.lex-card', (c) => c.innerText);
    ok(
      'a tapped word with an entry opens the card',
      /FIXTURE/.test(card) && /fixture meaning/.test(card),
      card
    );
    ok('the card credits the dictionary + license', /Fixture Dictionary \(Test only\)/.test(card));
    ok(
      'html in a definition is shown as text, never run',
      (await page.evaluate(() => window.__xss)) === undefined && /<img/.test(card)
    );
    ok(
      'the card has a close button + Escape closes it',
      await (async () => {
        await page.keyboard.press('Escape');
        return page.$eval('.lex-card', (c) => c.hidden);
      })()
    );
    ok(
      'only the needed shard file was fetched',
      /texts\/lexicon\/[0-9a-f]+\.json$/.test(shardFile || ''),
      shardFile
    );
    // a word w/ no entry: the card stays closed
    await page.evaluate(() => {
      window.__fixKey = 'zzzz';
    });
    await page.click('#colMain .w >> nth=5');
    await page.waitForTimeout(500);
    ok('a word with no entry shows nothing', await page.$eval('.lex-card', (c) => c.hidden));
    ok('no script errors with a dictionary', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 3) the book reader: same card on tapping a Hebrew word in a row
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.route('**/texts/names.json', async (route) => {
      const res = await route.fetch();
      const j = await res.json();
      j.lexicon = { name: 'Fixture Dictionary', license: 'Test only', count: 1 };
      await route.fulfill({ response: res, json: j });
    });
    await page.route('**/texts/lexicon/*.json', async (route) => {
      const key = await page.evaluate(() => window.__fixKey);
      await route.fulfill({ json: { [key]: [{ h: 'BOOKFIX', d: 'book fixture meaning' }] } });
    });
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanakh');
    await page.waitForSelector('.bk-he .word', { timeout: 20000 });
    await page.evaluate(() => {
      window.__fixKey = window.IYUN_LEX.keyNorm(
        document.querySelectorAll('.bk-he .word')[1].textContent
      );
    });
    await page.click('.bk-he .word >> nth=1');
    await page.waitForSelector('.lex-card:not([hidden])', { timeout: 8000 });
    ok(
      'a tapped word in the book reader opens the card',
      /BOOKFIX/.test(await page.$eval('.lex-card', (c) => c.innerText))
    );
    await ctx.close();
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
