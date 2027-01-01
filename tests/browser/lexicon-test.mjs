// tests the dictionary plumbing: the builder (never invents/keeps junk entries, needs a license) and the tap-a-word card, the entries below are test fixtures made up for this test only, they're never written into the real library run: node tests/browser/lexicon-test.mjs (needs the built library + playwright, like the smoke test)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { keyNorm, plainText, buildLexicon } from '../../scripts/build/build-lexicon.mjs';
import { decodeBson, definitionText, entriesFromBson, extractFromTarGz } from '../../scripts/build/fetch-jastrow.mjs';

import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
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
    spawnSync(process.execPath, [path.join(root, 'scripts/build/build-lexicon.mjs'), ...args], {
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
  // regression: the input file as the only argument (no --out) used to be skipped, so nothing was built
  const lone = cli([path.join(tmp, 'nolicense.jsonl')]);
  ok(
    'a lone input file is read (and refused for having no license), not ignored',
    lone.status === 1 && /license/.test(lone.stderr),
    lone.stdout + lone.stderr
  );
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('Sefaria dump reader (fixtures built here, nothing downloaded)');
{
  // tiny bson + tar writers so the real reader code is exercised without the 2.7 gb dump
  const cstr = (s) => Buffer.concat([Buffer.from(s, 'utf8'), Buffer.from([0])]);
  const elem = (t, k, body) => Buffer.concat([Buffer.from([t]), cstr(k), body]);
  const str = (k, s) => {
    const b = Buffer.from(s, 'utf8'),
      n = Buffer.alloc(4);
    n.writeInt32LE(b.length + 1);
    return elem(0x02, k, Buffer.concat([n, b, Buffer.from([0])]));
  };
  const doc = (parts) => {
    const body = Buffer.concat([...parts, Buffer.from([0])]),
      n = Buffer.alloc(4);
    n.writeInt32LE(body.length + 4);
    return Buffer.concat([n, body]);
  };
  const sub = (k, d, arr) => elem(arr ? 0x04 : 0x03, k, d);
  const entry = (lex, head, alts, senses) =>
    doc([
      str('parent_lexicon', lex),
      str('headword', head),
      sub('alt_headwords', doc(alts.map((a, i) => str(String(i), a))), true),
      sub(
        'content',
        doc([
          str('morphology', 'm.'),
          sub('senses', doc(senses.map((s, i) => sub(String(i), s, false))), true),
        ]),
        false
      ),
    ]);
  const sense = (num, def, kids) =>
    doc(
      [str('number', num), str('definition', def)].concat(
        kids ? [sub('senses', doc(kids.map((s, i) => sub(String(i), s, false))), true)] : []
      )
    );
  const bson = Buffer.concat([
    entry(
      'Jastrow Dictionary',
      'אָב',
      ['אַבָּא'],
      [sense('1)', '<i>father</i>', [sense('a)', 'elder')])]
    ),
    entry('Some Other Dictionary', 'אָב', [], [sense('1)', 'not ours')]),
    entry('Jastrow Dictionary', 'בַּיִת', [], []),
  ]);
  ok(
    'bson reader round-trips strings, arrays and nested docs',
    decodeBson(bson).doc.headword === 'אָב'
  );
  const got = entriesFromBson(bson);
  ok(
    'only the Jastrow entries are taken, ones without senses are skipped',
    got.length === 2 && !got.some((e) => /not ours/.test(e.definition)),
    JSON.stringify(got)
  );
  ok(
    'the main headword comes first, the alternate spelling after',
    got[0].headword === 'אָב' && got[1].headword === 'אַבָּא'
  );
  ok(
    'senses keep their numbers and nesting without doubled brackets',
    /1\) <i>father<\/i>\n {2}a\) elder/.test(definitionText(decodeBson(bson).doc.content)) &&
      !/\)\)/.test(got[0].definition),
    got[0].definition
  );
  const tarEntry = (name, data) => {
    const h = Buffer.alloc(512);
    h.write(name, 0);
    h.write(data.length.toString(8).padStart(11, '0') + '\0', 124, 'ascii');
    h.write('0', 156);
    const pad = Buffer.alloc((512 - (data.length % 512)) % 512);
    return Buffer.concat([h, data, pad]);
  };
  const tgz = zlib.gzipSync(
    Buffer.concat([
      tarEntry('./dump/sefaria/other.bson', Buffer.from('nope')),
      tarEntry('./dump/sefaria/lexicon_entry.bson', bson),
      Buffer.alloc(1024),
    ])
  );
  // fed in small odd-sized pieces so headers and data straddle chunk boundaries
  const pieces = [];
  for (let i = 0; i < tgz.length; i += 97) pieces.push(tgz.subarray(i, i + 97));
  const out = await extractFromTarGz(Readable.from(pieces), 'dump/sefaria/lexicon_entry.bson');
  ok('the tar reader finds the one file across chunk boundaries', Buffer.compare(out, bson) === 0);
  let threw = false;
  try {
    await extractFromTarGz(Readable.from([tgz]), 'dump/sefaria/missing.bson');
  } catch {
    threw = true;
  }
  ok('a missing file is an error, not an empty result', threw);
}

console.log('Tap-a-word card');
const PORT = await freePort(),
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
    // a library that was built with a real dictionary must still be testable as "no dictionary"
    await page.route('**/texts/names.json', async (route) => {
      const res = await route.fetch();
      const j = await res.json();
      delete j.lexicon;
      await route.fulfill({ response: res, json: j });
    });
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
    await page.waitForTimeout(500);
    ok(
      'tapping a word in the daf reader opens no dictionary card (the translation strip says what it means)',
      (await page.$('.lex-card:not([hidden])')) === null
    );
    await page.evaluate(() => window.IYUN_LEX.show(document.querySelectorAll('#colMain .w')[3])); // the card itself is still tested through show()
    await page.waitForSelector('.lex-card:not([hidden])', { timeout: 8000 });
    const card = await page.$eval('.lex-card', (c) => c.innerText);
    ok(
      'a tapped word with an entry opens the card',
      /FIXTURE/.test(card) && /fixture meaning/.test(card),
      card
    );
    ok('the card credits the dictionary + license', /Fixture Dictionary \(Test only\)/.test(card));
    // saving the word: kept in this browser only, once, and the card says when it is already saved
    ok(
      'the card offers to save the word',
      (await page.textContent('.lex-save')) === 'Save to my words'
    );
    await page.click('.lex-save');
    const savedWords = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('iyun.words.v1') || '[]')
    );
    ok(
      'saving keeps the word, its headword and the start of its meaning, and the button says so',
      savedWords.length === 1 &&
        !!savedWords[0].head &&
        /fixture meaning/.test(savedWords[0].def) &&
        (await page.textContent('.lex-save')) === 'Saved to my words',
      JSON.stringify(savedWords)
    );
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
    await page.evaluate(() => {
      // the fixture dictionary answers for this one word: the first word of the phrase being read
      window.__fixKey = window.IYUN_LEX.keyNorm(
        document.querySelector('#colMain .w[data-cat-active]').textContent
      );
    });
    await page.keyboard.press('d');
    await page.waitForTimeout(400);
    ok(
      'the d key no longer opens a dictionary card in the daf reader',
      (await page.$('.lex-card:not([hidden])')) === null
    );
    await page.evaluate(() => window.IYUN_LEX.show(document.querySelector('#colMain .w[data-cat-active]')));
    await page.waitForSelector('.lex-card:not([hidden])', { timeout: 8000 });
    ok(
      'the dictionary card still answers when asked for directly (book reader and tour use it)',
      /FIXTURE/.test(await page.$eval('.lex-card', (c) => c.innerText))
    );
    await page.keyboard.press('Escape');
    ok(
      'only the needed shard file was fetched',
      /texts\/lexicon\/[0-9a-f]+\.json$/.test(shardFile || ''),
      shardFile
    );
    // a word w/ no entry: the card stays closed
    await page.evaluate(() => {
      window.__fixKey = 'zzzz';
    });
    await page.evaluate(() => window.IYUN_LEX.show(document.querySelectorAll('#colMain .w')[5])); // the daf reader no longer opens the card on a tap: the card itself is still tested through show()
    await page.waitForTimeout(500);
    ok(
      'a word with no entry says so (not silence) and takes no definition',
      await page.$eval(
        '.lex-card',
        (c) => !c.hidden && /No dictionary entry/.test(c.innerText) && !c.querySelector('.lex-def')
      )
    );
    // an inflected word: the stem (plural ending dropped) is found, and the card says it is a guess
    const inflected = await page.evaluate(() => {
      const ws = [...document.querySelectorAll('#colMain .w')];
      const i = ws.findIndex((w) => {
        const k = window.IYUN_LEX.keyNorm(w.textContent);
        return k.length >= 5 && /(ימ|ות)$/.test(k) && !/^[והדבלמכש]/.test(k);
      });
      if (i < 0) return null;
      const k = window.IYUN_LEX.keyNorm(ws[i].textContent);
      window.__fixKey = k.slice(0, -2);
      return i;
    });
    ok('the daf has a plural word to test with', inflected !== null);
    if (inflected !== null) {
      await page.evaluate((i) => window.IYUN_LEX.show(document.querySelectorAll('#colMain .w')[i]), inflected);
      await page.waitForFunction(() => document.querySelector('.lex-card .lex-def'), null, {
        timeout: 8000,
      });
      const guess = await page.$eval('.lex-card', (c) => c.innerText);
      ok(
        'an inflected word falls back to its stem and is marked as a guess',
        /FIXTURE/.test(guess) && /No exact entry/.test(guess),
        guess
      );
    }
    // a conjugated verb: the root is offered through the card's lookup, marked as a guess, and a tap fetches only a few letter files
    await page.evaluate(() => {
      window.__fixKey = window.IYUN_LEX.keyNorm('אמר');
    });
    const verb = await page.evaluate(async () => {
      const r = await window.IYUN_LEX.lookup('ויאמרו');
      return r && { key: r.key, guessed: r.guessed, failed: r.failed };
    });
    ok(
      'a conjugated verb falls back to its root, marked as a guess',
      verb && verb.key === 'אמר' && verb.guessed === true,
      JSON.stringify(verb)
    );
    let shardFetches = 0;
    page.on('request', (rq) => {
      if (/texts\/lexicon\/[0-9a-f]+\.json$/.test(rq.url())) shardFetches++;
    });
    await page.evaluate(() => {
      window.__fixKey = 'zzzz';
    });
    await page.evaluate(() => window.IYUN_LEX.lookup('ויתהלכו'));
    ok(
      'a tap on a word with no entry fetches at most six dictionary files',
      shardFetches <= 6,
      String(shardFetches)
    );
    // the starter glossary: a one-line meaning above the entry, and a card of its own when the dictionary has nothing for the word
    const glossKey = await page.evaluate(() => window.IYUN_LEX.keyNorm('מאי'));
    await page.evaluate((k) => {
      window.__fixKey = k;
    }, glossKey);
    await page.evaluate(() => window.IYUN_LEX.show({ textContent: 'מאי' }));
    await page.waitForSelector('.lex-card .lex-gloss', { timeout: 8000 });
    const both = await page.$eval('.lex-card', (c) => ({
      gloss: c.querySelector('.lex-gloss').textContent,
      order: [...c.children].map((x) => x.className.split(' ')[0]),
      def: !!c.querySelector('.lex-def'),
    }));
    const compact = await page.$eval('.lex-card', (c) => c.classList.contains('lex-compact'));
    await page.click('.lex-card .lex-full');
    const opened = await page.$eval('.lex-card', (c) => ({
      open: c.classList.contains('lex-open') && !c.classList.contains('lex-compact'),
      label: c.querySelector('.lex-full').textContent,
      expanded: c.querySelector('.lex-full').getAttribute('aria-expanded'),
    }));
    ok(
      'the dictionary card opens compact and the full entry is one press away',
      compact && opened.open && opened.label === 'Show less' && opened.expanded === 'true',
      JSON.stringify(opened)
    );
    ok(
      'a common word shows its short meaning above the dictionary entry',
      /In short: what\?/.test(both.gloss) &&
        both.def &&
        both.order.indexOf('lex-gloss') < both.order.indexOf('lex-entry'),
      JSON.stringify(both)
    );
    ok(
      'with a link to the glossary page',
      (await page.getAttribute('.lex-gloss-more', 'href')) === 'glossary.html'
    );
    await page.evaluate(() => {
      window.__fixKey = 'zzzz';
    });
    await page.evaluate(() => window.IYUN_LEX.show({ textContent: 'ליכא' }));
    await page.waitForTimeout(600);
    const only = await page.$eval('.lex-card', (c) => ({
      hidden: c.hidden,
      gloss: !!c.querySelector('.lex-gloss'),
      def: !!c.querySelector('.lex-def'),
      none: /No dictionary entry/.test(c.innerText),
    }));
    ok(
      'a common word with no dictionary entry still gets a card with its short meaning, not a "no entry" message',
      !only.hidden && only.gloss && !only.def && !only.none,
      JSON.stringify(only)
    );
    ok('no script errors with a dictionary', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 2b) a dictionary file that fails to load is not the same as a word with no entry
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
    let broken = true;
    await page.route('**/texts/lexicon/*.json', async (route) => {
      if (broken) return route.fulfill({ status: 500, body: 'oops' });
      const key = await page.evaluate(() => window.__fixKey);
      const map = {};
      map[key] = [{ h: 'FIXTURE', d: 'fixture meaning' }];
      await route.fulfill({ json: map });
    });
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForSelector('#colMain .w', { timeout: 20000 });
    await page.evaluate(() => {
      const w = document.querySelectorAll('#colMain .w')[3];
      window.__fixKey = window.IYUN_LEX.keyNorm(w.textContent);
    });
    await page.evaluate(() => window.IYUN_LEX.show(document.querySelectorAll('#colMain .w')[3])); // the daf reader no longer opens the card on a tap: the card itself is still tested through show()
    await page.waitForSelector('.lex-card:not([hidden])', { timeout: 8000 });
    const failedCard = await page.$eval('.lex-card', (c) => c.innerText);
    ok(
      'a dictionary file that fails to load says so, not "no entry"',
      /could not be loaded/.test(failedCard) && !/No dictionary entry/.test(failedCard),
      failedCard
    );
    broken = false;
    await page.evaluate(() => window.IYUN_LEX.show(document.querySelectorAll('#colMain .w')[3])); // the daf reader no longer opens the card on a tap: the card itself is still tested through show()
    await page.waitForFunction(() => document.querySelector('.lex-card .lex-def'), null, {
      timeout: 8000,
    });
    ok(
      'tapping again after the failure works (the failure is not remembered)',
      /FIXTURE/.test(await page.$eval('.lex-card', (c) => c.innerText))
    );
    ok('no script errors after a failed dictionary load', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  // 2c) a spelling with more than one entry lists each one with its own save button and no explainer line
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.route('**/texts/names.json', async (route) => {
      const res = await route.fetch();
      const j = await res.json();
      j.lexicon = { name: 'Fixture Dictionary', license: 'Test only', count: 2 };
      await route.fulfill({ response: res, json: j });
    });
    await page.route('**/texts/lexicon/*.json', async (route) => {
      const key = await page.evaluate(() => window.__fixKey);
      await route.fulfill({ json: { [key]: [{ h: 'FIXONE', d: 'first meaning' }, { h: 'FIXTWO', d: 'second meaning' }] } });
    });
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForSelector('#colMain .w', { timeout: 20000 });
    await page.evaluate(() => {
      window.__fixKey = window.IYUN_LEX.keyNorm(document.querySelectorAll('#colMain .w')[3].textContent);
    });
    await page.evaluate(() => window.IYUN_LEX.show(document.querySelectorAll('#colMain .w')[3])); // the daf reader no longer opens the card on a tap: the card itself is still tested through show()
    await page.waitForSelector('.lex-card:not([hidden]) .lex-def', { timeout: 8000 });
    const two = await page.$eval('.lex-card', (c) => ({ saves: c.querySelectorAll('.lex-save').length, text: c.innerText }));
    ok('two entries each get their own save button', two.saves === 2 && /FIXONE/.test(two.text) && /FIXTWO/.test(two.text), JSON.stringify(two));
    ok('the card has no "more than one entry" explainer line', !/more than one entry/.test(two.text) && (await page.$('.lex-card .lex-note')) === null, two.text);
    await ctx.close();
  }
  // 3) the book reader: same card on tapping a hebrew word in a row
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
  // 4) the grammar part of the card for a hebrew bible word (data for genesis 1:1 only, as a fixture shaped like texts/oshb/Gen.json)
  for (const mode of ['data', 'missing', 'misaligned']) {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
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
    const verse1 = [
      'בראשית|b/7225|HR/Ncfsa',
      'ברא|1254 a|HVqp3ms',
      'אלהים|430|HNcmpa',
      'את|853|HTo',
      'השמים|d/8064|HTd/Ncmpa',
      'ואת|c/853|HC/To',
      'הארץ|d/776|HTd/Ncbsa',
    ];
    await page.route('**/texts/oshb/Gen.json', async (route) => {
      if (mode === 'missing') return route.fulfill({ status: 404, body: 'no' });
      // misaligned: the data has a different spelling for one word, so the verse must give nothing
      const words =
        mode === 'misaligned' ? verse1.map((w, i) => (i === 2 ? 'אלוהים|430|HNcmpa' : w)) : verse1;
      await route.fulfill({ json: { '1:1': words } });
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
    await page.waitForTimeout(800);
    const text = await page.$eval('.lex-card', (c) => c.innerText);
    if (mode === 'data') {
      // the same with the keyboard: one tab stop in the text, arrows by word, enter opens the card
      const at = () => page.evaluate(() => document.activeElement?.dataset?.segment + ':' + document.activeElement?.dataset?.word);
      await page.keyboard.press('Escape');
      ok('the text has one tab stop', (await page.locator('.bk-he .word[tabindex="0"]').count()) === 1);
      ok('and only that word is called a button', (await page.locator('.bk-he .word[role="button"]').count()) === 1);
      await page.locator('.bk-he .word[tabindex="0"]').focus();
      const line = await page.evaluate(() => window.IYUN_BOOK.active);
      await page.keyboard.press('ArrowRight');
      ok('the right arrow goes back a word', (await at()) === '0:0', await at());
      await page.keyboard.press('ArrowLeft');
      ok('the left arrow goes on a word and stays on the line', (await at()) === '0:1' && (await page.evaluate(() => window.IYUN_BOOK.active)) === line, await at());
      await page.keyboard.press('Enter');
      ok('enter opens the dictionary and goes into it', await page.waitForFunction(() => document.activeElement?.classList.contains('lex-close'), null, { timeout: 8000 }).then(() => true, () => false));
      await page.keyboard.press('Escape');
      ok('escape closes it and goes back to the word', (await page.locator('.lex-card').isHidden()) && (await at()) === '0:1', await at());
      // closed while the grammar is still on its way
      await page.evaluate(() => {
        const real = window.IYUN_OSHB_CARD.fill;
        window.IYUN_OSHB_CARD.fill = (c, w, s) => new Promise((r) => setTimeout(r, 700)).then(() => real(c, w, s)).finally(() => { window.IYUN_OSHB_CARD.fill = real; window.lateFill = true; });
      });
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.activeElement?.classList.contains('lex-close'));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => window.lateFill);
      ok('a card closed early does not open again', (await page.locator('.lex-card').isHidden()) && (await at()) === '0:1', await at());
      await page.evaluate(() => document.getElementById('vowels').click());
      await page.evaluate(() => document.querySelector('.bk-he .word[tabindex="0"]').focus());
      await page.evaluate(() => document.getElementById('vowels').dispatchEvent(new Event('change', { bubbles: true })));
      await page.waitForTimeout(200);
      ok('the place is kept when the text is drawn again', (await at()) === '0:1', await at());
      await page.keyboard.press('Enter');
      await page.waitForSelector('.lex-card:not([hidden])');
      await page.waitForSelector('.lex-gram', { timeout: 8000 }).catch(() => {});
      ok(
        'the grammar part names the form of the tapped word',
        /Grammar of this word/.test(text) &&
          /qal, perfect, third person, masculine, singular/.test(text),
        text
      );
      ok('the dictionary part is still there', /BOOKFIX/.test(text));
      ok(
        'the grammar part says it is not the meaning and credits its source',
        /form of the word/.test(text) &&
          /Open Scriptures Hebrew Bible/.test(text) &&
          /CC BY 4\.0/.test(text)
      );
      ok('only the tapped word is described', !/feminine, singular, absolute/.test(text));
    } else {
      ok(
        'no grammar part when the data ' + (mode === 'missing' ? 'is missing' : 'does not line up'),
        !/Grammar of this word/.test(text) && /BOOKFIX/.test(text),
        text
      );
    }
    ok('no script errors with grammar data ' + mode, errors.length === 0, errors.join(' | '));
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
