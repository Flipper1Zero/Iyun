// tests the search across every tractate: the helpers in daf-search.js, the index build on a small made up library, the built index, + both search boxes driven from the keyboard run: node tests/browser/search-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildIndex, writeIndex } from '../../scripts/build/build-search-index.mjs';

import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const S = require(clientPath(root, 'daf-search.js'));
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const fromDisk = (dir) =>
  S.createSearch(dir + '/', async (file) => JSON.parse(fs.readFileSync(file, 'utf8')));

console.log('Shared helpers');
ok(
  'normalize drops vowels, marks and punctuation',
  S.normalize('מֵאֵימָתַי, קוֹרִין: "את" שְׁמַע') === 'מאימתי קורין את שמע'
);
ok('a maqaf counts as a space', S.normalize('כָּל־יִשְׂרָאֵל') === 'כל ישראל');
ok(
  'front letters are taken off for the index',
  S.variants('ובתפילין').join() === 'ובתפילין,בתפילין,תפילין'
);
ok('short words keep at least two letters', S.variants('בו').join() === 'בו');
ok('shard keys are plain ASCII', S.shardKey('שבת') === '2501');
ok(
  'postings survive the gap encoding',
  S.decodePostings(S.encodePostings([3, 7, 7, 20])).join() === '3,7,7,20'
);
ok(
  'a well known word in English letters maps to its Hebrew',
  S.transliterate("Sh'ma") === 'שמע' &&
    S.transliterate('Rabbi Akiva') === 'רבי עקיבא' &&
    S.transliterate('SHABBOS') === 'שבת'
);
ok(
  'other English words and Hebrew queries are left alone',
  S.transliterate('why evening') === null &&
    S.transliterate('akiva rabbi') === null &&
    S.transliterate('שמע') === null &&
    S.transliterate('') === null
);
ok(
  'intersect keeps what both lists share',
  S.intersect([1, 4, 6, 9], [4, 5, 9, 10]).join() === '4,9'
);
ok('one-letter query words are not looked up', S.queryWords('ר׳ ש בתפילין').join() === 'בתפילין');
ok(
  'a phrase has to end at the end of a word',
  S.findPhrase('רבא אמרו ליה', 'רבא אמר') === -1 && S.findPhrase('רבא אמר ליה', 'רבא אמר') === 0
);
ok('a phrase can start after front letters', S.findPhrase('אמר ורבא אמר', 'רבא אמר') === 5);
ok('but not in the middle of another word', S.findPhrase('סרבא אמר', 'רבא אמר') === -1);
ok(
  'pair files are picked the same way every time',
  S.pairBucket('אמר רבא', 512) === S.pairBucket('אמר רבא', 512) &&
    S.pairBucket('אמר רבא', 512) < 512
);

console.log('Index build on a small library');
const fixture = [
  {
    title: 'Alpha',
    he: 'אלפא',
    dapim: [
      {
        dafEn: '2a',
        mishnah: 'מֵאֵימָתַי קוֹרִין אֶת שְׁמַע',
        gemara: 'תנא היכא קאי',
        rashi: [{ dh: 'מאימתי', text: 'קורין בערבין' }],
        tosafot: [],
      },
      {
        dafEn: '2b',
        mishnah: '',
        gemara: 'ובתפילין מניח',
        rashi: [],
        tosafot: [{ dh: 'תפילין', text: 'של ראש' }],
      },
    ],
  },
  {
    title: 'Beta',
    he: 'בטא',
    dapim: [
      {
        dafEn: '2a',
        mishnah: '',
        gemara: 'אין עומדין להתפלל אלא מתוך כובד ראש',
        rashi: [],
        tosafot: [],
      },
    ],
  },
];
const index = buildIndex(fixture, { pairMin: 1, pairBuckets: 4 });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'search-index-'));
writeIndex(index, dir);
const small = fromDisk(dir);
{
  // the english index: translations, english rashi and english tosafot, matched in any order unless quoted
  const enFixture = [
    {
      title: 'Alpha',
      he: 'אלפא',
      dapim: [
        {
          dafEn: '2a',
          translations: [
            {
              en: 'From when does one recite the Shema in the evening? From when the priests enter to eat teruma.',
            },
          ],
          rashi: [{ en: 'The evening begins at nightfall.' }],
          tosafot: [],
        },
        {
          dafEn: '2b',
          translations: [{ en: 'One who sees a rainbow recites a blessing.' }],
          rashi: [],
          tosafot: [{ en: 'Tosafot asks about the Shema <b>again</b>.' }],
        },
      ],
    },
  ];
  const enDir = fs.mkdtempSync(path.join(os.tmpdir(), 'search-en-'));
  writeIndex(buildIndex(enFixture, { lang: 'en' }), enDir);
  const en = S.createSearch(
    enDir + '/',
    async (file) => JSON.parse(fs.readFileSync(file, 'utf8')),
    'en'
  );
  const run = async (q) => {
    const r = await en.search(q);
    return { r, hits: await r.more(10) };
  };
  ok(
    'English text is lowercased and stripped of markup and punctuation',
    S.normalizeEn('The <b>Shema</b>, in the evening!') === 'the shema in the evening'
  );
  ok(
    'very common words are dropped from a query unless it is only those',
    S.queryWordsEn('the shema in the evening').join() === 'shema,evening' &&
      S.queryWordsEn('the of').join() === 'the,of'
  );
  let x = await run('shema evening');
  ok(
    'every word must appear, in any order',
    x.hits.length === 1 &&
      x.hits[0].daf === '2a' &&
      x.hits[0].lang === 'en' &&
      x.hits[0].source === 'GEMARA',
    JSON.stringify(x.hits.map((h) => h.daf))
  );
  x = await run('evening shema');
  ok('so word order does not matter', x.hits.length === 1);
  x = await run('"in the evening"');
  ok(
    'quotes ask for the exact phrase',
    x.hits.length === 1 && x.hits[0].snippet.match === 'in the evening'
  );
  x = await run('"evening the in"');
  ok('and then the order does matter', x.hits.length === 0);
  x = await run('shema');
  ok(
    'English Tosafot is searched too and says which source',
    x.hits
      .map((h) => h.daf + h.source)
      .sort()
      .join() === '2aGEMARA,2bTOSAFOT',
    x.hits.map((h) => h.daf + h.source).join()
  );
  x = await run('nightfall');
  ok('and English Rashi', x.hits.length === 1 && x.hits[0].source === 'RASHI');
  x = await run('rainbow');
  ok('a word with one hit finds just that daf', x.hits.length === 1 && x.hits[0].daf === '2b');
  x = await run('xylophone');
  ok('a word nowhere in the text finds nothing', x.hits.length === 0 && x.r.done);
}
{
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  ok(
    'the manifest lists both tractates in order',
    m.tractates.map((t) => t.title + ':' + t.start).join() === 'Alpha:0,Beta:2'
  );
  ok(
    'every word file in the manifest exists',
    m.shards.every((k) => fs.existsSync(path.join(dir, m.dir, 'w', k + '.json')))
  );
  ok(
    'the files sit in a folder named after their contents',
    /^[0-9a-f]{12}\/$/.test(m.dir) &&
      fs.readdirSync(dir).sort().join() === [m.dir.slice(0, -1), 'manifest.json'].sort().join()
  );
  ok(
    'neighbouring words are listed as pairs',
    m.pairs > 0 && fs.existsSync(path.join(dir, m.dir, 'p', '0.json'))
  );
  const r1 = await small.search('אין עומדין להתפלל');
  const h1 = await r1.more(10);
  ok(
    'a phrase is found in the right tractate and amud',
    h1.length === 1 && h1[0].tractate === 'Beta' && h1[0].daf === '2a',
    JSON.stringify(h1)
  );
  ok('the snippet marks the phrase', h1[0]?.snippet.match === 'אין עומדין להתפלל');
  const h2 = await (await small.search('תפילין')).more(10);
  ok(
    'a word is found with a letter in front of it too',
    h2.some((h) => h.daf === '2b' && h.source === 'GEMARA'),
    JSON.stringify(h2)
  );
  ok(
    'Tosafot hits say they are Tosafot',
    h2.some((h) => h.source === 'TOSAFOT')
  );
  const h3 = await (await small.search('מֵאֵימָתַי')).more(10);
  ok(
    'vowels in the query are ignored',
    h3.length === 2 && h3[0].source === 'GEMARA' && h3[1].source === 'RASHI',
    JSON.stringify(h3)
  );
  const h4 = await (await small.search('קורין שמע')).more(10);
  ok(
    'words that are not next to each other are not a phrase match',
    h4.length === 0,
    JSON.stringify(h4)
  );
  const r5 = await small.search('תפילין');
  const first = await r5.more(1),
    rest = await r5.more(5);
  ok(
    'more() pages through the hits without repeats',
    first.length === 1 && rest.length === 1 && rest[0].source !== first[0].source && r5.done
  );
  ok(
    'a word that is nowhere finds nothing',
    (await (await small.search('זזזז')).more(5)).length === 0
  );
}

const realDir = path.join(root, 'texts', 'search');
if (fs.existsSync(path.join(realDir, 'manifest.json'))) {
  console.log('The built index');
  const m = JSON.parse(fs.readFileSync(path.join(realDir, 'manifest.json'), 'utf8'));
  ok('it covers all 37 tractates', m.tractates.length === 37, m.tractates.length);
  ok(
    'Berakhot comes first and Niddah last with Tamid just before it, the printed order of the Bavli',
    m.tractates[0].title === 'Berakhot' &&
      m.tractates[36].title === 'Niddah' &&
      m.tractates[35].title === 'Tamid',
    m.tractates.at(-1).title
  );
  ok(
    'the manifest stays small enough to load quickly',
    fs.statSync(path.join(realDir, 'manifest.json')).size < 80000
  );
  const biggest = Math.max(
    ...m.shards.map((k) => fs.statSync(path.join(realDir, m.dir, 'w', k + '.json')).size)
  );
  ok('no word file is over 600 KB', biggest < 600000, biggest);
  const biggestPair = Math.max(
    ...Array.from(
      { length: m.pairBuckets },
      (_, n) => fs.statSync(path.join(realDir, m.dir, 'p', n + '.json')).size
    )
  );
  ok('no pair file is over 200 KB', biggestPair < 200000, biggestPair);
  const real = fromDisk(realDir);
  const hits = await (await real.search('אין עומדין להתפלל')).more(50);
  ok(
    'a known phrase is found in Berakhot 30b',
    hits.some((h) => h.tractate === 'Berakhot' && h.daf === '30b'),
    JSON.stringify(hits.slice(0, 3))
  );
  const across = await (await real.search('רבי עקיבא')).more(400);
  ok('a common phrase is found in many tractates', new Set(across.map((h) => h.tractate)).size > 5);
  // 3 very common words in an order thats rare, w/o the pair lists this meant checking thousands of amudim
  let textFiles = 0;
  const counted = S.createSearch(realDir + '/', async (file) => {
    if (file.includes('/t/')) textFiles++;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  });
  const slow = await counted.search('ליה רבא אמר');
  const slowHits = await slow.more(30);
  ok(
    'a phrase of common words is narrowed by the pair lists',
    slow.candidates < 200 && textFiles < 200,
    slow.candidates + ' places, ' + textFiles + ' files'
  );
  ok(
    'and every hit really has the phrase',
    slowHits.length > 0 && slowHits.every((h) => S.normalize(h.snippet.match) === 'ליה רבא אמר'),
    slowHits.length
  );
  const capped = await real.search('רבי');
  const few = await capped.more(1000, { budget: 25 });
  ok(
    'a budget stops the check early and says how far it got',
    capped.scanned === 25 && !capped.done && few.length <= 25,
    capped.scanned + ' scanned'
  );
  const stopped = await real.search('אמר');
  const pending = stopped.more(1000);
  stopped.cancel();
  const afterCancel = await pending;
  ok(
    'cancel() stops the loop at once',
    stopped.scanned <= 2 && afterCancel.length <= 2,
    stopped.scanned + ' scanned'
  );
} else
  console.log(
    '  (texts/search is not built, so the built index is skipped. Run: npm run build:search)'
  );

// the pages need playwright + the built library, like the smoke test
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
if (!fs.existsSync(path.join(realDir, 'manifest.json'))) {
  console.error('The search index is missing. Run: npm run build:search');
  process.exit(1);
}
// WebKit reports a request cancelled by navigation as a page error, which says nothing about the page
const webkitCancelled = /(due to access control checks\.?|^Context is stopped)$/;
function noteError(list, message) {
  if (process.env.IYUN_BROWSER === 'webkit' && webkitCancelled.test(message)) return;
  list.push(message);
}

const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'search-'));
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
const errors = [];
// serious + critical wcag a and aa problems inside one part of the page
const axeSrc = fs.readFileSync(path.join(root, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
async function axeProblems(page, selector) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: axeSrc });
  return page.evaluate(async (sel) => {
    const r = await window.axe.run(document.querySelector(sel), {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
    });
    return r.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => v.id + ': ' + v.nodes[0].target.join(' '));
  }, selector);
}
try {
  console.log('Reader search');
  {
    const context = await browser.newContext({
      bypassCSP: true,
      viewport: { width: 1300, height: 900 },
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => noteError(errors, e.message));
    const indexRequests = [];
    page.on('request', (r) => {
      if (r.url().includes('/texts/search/') || r.url().endsWith('/daf-search.js'))
        indexRequests.push(r.url());
    });
    await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=10a');
    await page.waitForFunction(() => window.IYUN_READER);
    await page.waitForTimeout(500);
    ok('the index is not loaded with the page', indexRequests.length === 0, indexRequests.join());

    await page.keyboard.press('/');
    ok(
      'the search box is a combobox tied to the results',
      (await page.getAttribute('#searchInput', 'role')) === 'combobox' &&
        (await page.getAttribute('#searchInput', 'aria-controls')) === 'searchList'
    );
    ok('the results are a listbox', (await page.getAttribute('#searchList', 'role')) === 'listbox');
    // IF-028: the reader search reads the Hebrew text, so an English word with no match has to say so instead of a bare "No matches."
    await page.fill('#searchInput', 'qqzzxx');
    await page.waitForFunction(() => /No matches/.test(document.querySelector('#searchStatus').textContent));
    const hebrewOnly = await page.textContent('#searchStatus');
    ok('an English query with no match says the search reads Hebrew', /Hebrew/.test(hebrewOnly), hebrewOnly);
    await page.fill('#searchInput', '');
    await page.keyboard.type('שבת');
    await page.waitForSelector('#searchList [role="option"]');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    const second = await page.$eval('#searchList [role="option"]:nth-child(2)', (n) => ({
      id: n.id,
      selected: n.getAttribute('aria-selected'),
    }));
    ok('arrow keys select a hit', second.selected === 'true');
    ok(
      'the box points at the selected hit',
      (await page.getAttribute('#searchInput', 'aria-activedescendant')) === second.id
    );
    await page.keyboard.press('ArrowUp');
    ok(
      'arrow up goes back',
      (await page.$eval('#searchList [role="option"]:nth-child(1)', (n) =>
        n.getAttribute('aria-selected')
      )) === 'true'
    );
    await page.keyboard.press('Enter');
    ok(
      'Enter opens the hit and closes the search',
      await page.$eval('#searchOverlay', (n) => n.hidden)
    );
    await page.waitForSelector('.search-hit');
    ok('the phrase is highlighted on the daf', (await page.$$('.search-hit')).length > 0);
    // the class alone is not enough: on an annotated daf the rule that hides the markup also took the ground away
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => 0)))); // the words fade to their colour
    const grounds = await page.$$eval('.col-main .search-hit', (a) => a.map((e) => getComputedStyle(e).backgroundColor));
    ok('and every found word can be seen, on an annotated daf too', grounds.length > 0 && grounds.every((c) => c === 'rgb(255, 212, 92)'), JSON.stringify(grounds.slice(0, 5)));

    await page.keyboard.press('/');
    await page.click('#scopeAll');
    ok(
      'the all-tractates switch is pressed',
      (await page.getAttribute('#scopeAll', 'aria-pressed')) === 'true'
    );
    await page.fill('#searchInput', 'אין עומדין להתפלל');
    await page.waitForFunction(
      () => document.querySelector('#searchList .sr-item mark')?.textContent === 'אין עומדין להתפלל'
    );
    ok(
      'the index loads once all tractates are searched',
      indexRequests.some((u) => u.includes('manifest.json'))
    );
    ok(
      'the status says the hits are across the Talmud',
      /across the Talmud/.test(await page.textContent('#searchStatus'))
    );
    // as in the home search below, axe reads half-faded colours as low contrast
    await page.waitForTimeout(800);
    ok(
      'axe finds no serious problems in the open search',
      (await axeProblems(page, '#searchOverlay')).length === 0,
      JSON.stringify(await axeProblems(page, '#searchOverlay'))
    );
    const labels = await page.$$eval('#searchList .sr-daf', (ns) => ns.map((n) => n.textContent));
    const target = labels.indexOf('Berachos 30b');
    ok('Berachos 30b, named as on the page, is in the results', target >= 0, labels.join());
    for (let i = 0; i <= target; i++) await page.keyboard.press('ArrowDown');
    await Promise.all([page.waitForURL(/tractate=Berakhot/), page.keyboard.press('Enter')]);
    const url = new URL(page.url());
    ok(
      'Enter on a hit in another tractate opens that daf',
      url.searchParams.get('tractate') === 'Berakhot' && url.searchParams.get('daf') === '30b',
      page.url()
    );
    await page.waitForSelector('.search-hit', { timeout: 8000 }).catch(() => {});
    ok('the phrase is highlighted when it opens', (await page.$$('.search-hit')).length >= 3);
    await page.keyboard.press('/');
    ok(
      'the scope choice is remembered',
      (await page.getAttribute('#scopeAll', 'aria-pressed')) === 'true'
    );
    await context.close();
  }

  console.log('Home search: books that share a name say which one they are');
  {
    const context = await browser.newContext({
      bypassCSP: true,
      viewport: { width: 390, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => noteError(errors, e.message));
    await page.goto(BASE + '/index.html');
    await page.click('#searchToggle');
    await page.fill('#searchInput', 'ברכות');
    await page.waitForSelector('#searchResults [role="group"] a strong');
    // the books arrive after the first hit, so wait for the group to settle instead of reading it at the first link (a read that was too early failed once in ci)
    await page
      .waitForFunction(
        () =>
          [
            ...document.querySelectorAll(
              '#searchResults [role="group"][aria-label="Books"] a strong'
            ),
          ].filter((n) => /^Berachos/.test(n.textContent)).length >= 2,
        null,
        { timeout: 8000 }
      )
      .catch(() => {});
    const titles = await page.$$eval(
      '#searchResults [role="group"][aria-label="Books"] a strong',
      (ns) => ns.map((n) => n.textContent)
    );
    const brachot = titles.filter((t) => /^Berachos/.test(t));
    ok('all four Berachos works are found', brachot.length === 4, titles.join(' | '));
    ok(
      'each one names its kind of text in the title',
      brachot.every((t) => /\((Mishnah|Talmud|Tosefta|Talmud Yerushalmi)\)$/.test(t)),
      brachot.join(' | ')
    );
    ok('and the titles are all different', new Set(brachot).size === brachot.length);
    for (const alias of ['Brachot', 'Berakhot']) {
      await page.fill('#searchInput', alias);
      const options = page.locator('#searchResults [role="group"][aria-label="Books"] a strong').filter({hasText: /^Berachos/});
      await options.first().waitFor({state:'visible'});
      ok('the title alias ' + alias + ' still finds Berachos', await options.count() >= 1);
    }
    await context.close();
  }

  console.log('Search with the service worker running');
  {
    const context = await browser.newContext({
      bypassCSP: true,
      viewport: { width: 1300, height: 900 },
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => noteError(errors, e.message));
    await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=10a');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller && window.IYUN_READER);
    await page.keyboard.press('/');
    await page.click('#scopeAll');
    // V4-049, V4-077: this tractate only: the match is cut from the printed text, and matches past the first page can be reached
    await page.click('#scopeHere');
    await page.fill('#searchInput', 'רש"י');
    await page.waitForFunction(() => /match/.test(document.querySelector('#searchStatus').textContent) && document.querySelector('#searchList .sr-item mark'), null, { timeout: 30000 });
    const rashi = await page.$$eval('#searchList .sr-item mark', (ns) => ns.map((n) => n.textContent));
    ok('an abbreviation is shown with its mark', rashi.some((t) => /^רש["״]י$/.test(t)), rashi.slice(0, 5).join());
    await page.fill('#searchInput', 'אמר רב');
    await page.waitForFunction(() => /^80\+ matches/.test(document.querySelector('#searchStatus').textContent) && document.querySelector('#searchList .sr-item mark')?.textContent === 'אמר רב', null, { timeout: 30000 });
    const rows = () => page.$$eval('#searchList .sr-item:not(.sr-more) .sr-daf', (ns) => ns.map((n) => n.textContent));
    const firstPage = await rows();
    ok('the first page has 80 matches, named as on the page', firstPage.length === 80 && firstPage.every((t) => /^Shabbos /.test(t)), firstPage.length + ' ' + firstPage[0]);
    for (let i = 0; i < 40 && (await page.locator('#searchList .sr-more').count()); i++) await page.click('#searchList .sr-more');
    const allRows = await rows();
    ok('Show more results reaches the end of the tractate', allRows.length > 160 && firstPage.every((t, i) => allRows[i] === t) && /^Shabbos 15\d/.test(allRows[allRows.length - 1]) && new RegExp('^' + allRows.length + ' matches').test(await page.textContent('#searchStatus')), allRows.length + ' ' + allRows[allRows.length - 1] + ' ' + firstPage.findIndex((t, i) => allRows[i] !== t) + ' ' + (await page.textContent('#searchStatus')));
    await page.click('#scopeAll');
    // a first query that has to read a lot, replaced at once by the slow case
    await page.fill('#searchInput', 'אמר');
    await page.waitForTimeout(200);
    const started = Date.now();
    await page.fill('#searchInput', 'ליה רבא אמר');
    await page.waitForFunction(
      () =>
        document.querySelector('#searchList .sr-item mark')?.textContent === 'ליה רבא אמר' &&
        /across the Talmud/.test(document.querySelector('#searchStatus').textContent),
      null,
      { timeout: 30000 }
    );
    const took = Date.now() - started;
    console.log('    (ליה רבא אמר took ' + took + ' ms with the service worker)');
    ok('a phrase of three common words answers in under 5 seconds', took < 5000, took + ' ms');
    const marks = await page.$$eval('#searchList .sr-item mark', (ns) =>
      ns.map((n) => n.textContent)
    );
    ok(
      'only hits for the new query are shown',
      marks.length > 0 && marks.every((t) => t === 'ליה רבא אמר'),
      marks.slice(0, 3).join()
    );
    const cached = await page.evaluate(async () => {
      const names = await caches.keys();
      const search = names.find((n) => n.startsWith('search-'));
      const keys = search ? await (await caches.open(search)).keys() : [];
      return { words: keys.length, texts: keys.filter((k) => /\/t\/\d\//.test(k.url)).length };
    });
    ok(
      'word lists are cached and text files are not',
      cached.words > 0 && cached.texts === 0,
      JSON.stringify(cached)
    );
    await context.close();
  }

  console.log('Home page search');
  {
    const context = await browser.newContext({
      bypassCSP: true,
      viewport: { width: 1300, height: 900 },
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => noteError(errors, e.message));
    await page.goto(BASE + '/index.html');
    await page.keyboard.press('Control+k');
    await page.keyboard.type('מאימתי קורין');
    await page.waitForSelector('#searchResults a.talmud-hit');
    const hits = await page.$$eval('#searchResults [role="option"]', (ns) =>
      ns.map((n) => n.textContent)
    );
    ok(
      'Hebrew text finds hits in the Talmud',
      hits.some((t) => t.startsWith('Berachos 2a')) &&
        await page.locator('#searchResults a.talmud-hit[href*="tractate=Berakhot"][href*="daf=2a"]').count() > 0,
      hits.slice(0, 3).join(' | ')
    );
    ok(
      'the last option opens every match in the reader',
      /Search the whole Talmud/.test(hits.at(-1))
    );
    // the results fade in, and axe reads half-faded colours as low contrast, so it waits for them to settle
    await page.waitForTimeout(800);
    const searchAxe = await axeProblems(page, '#siteSearch');
    ok('axe finds no serious problems in the home search', searchAxe.length === 0, JSON.stringify(searchAxe));
    // a well known word in english letters is searched as its hebrew, and says so
    await page.fill('#searchInput', 'shema');
    await page.waitForSelector('#searchResults a.talmud-hit', { timeout: 15000 });
    const note = await page.$$eval('#searchResults .site-search-wait', (ns) =>
      ns.map((n) => n.textContent).join(' | ')
    );
    ok(
      'English letters find the Hebrew text and say what was searched',
      /שמע/.test(note) && /shema/.test(note),
      note
    );
    await page.fill('#searchInput', 'מאימתי קורין');
    await page.waitForSelector('#searchResults a.talmud-hit');
    // anything else in english letters searches the english translations, and says so
    await page.fill('#searchInput', 'recite evening');
    await page.waitForSelector('#searchResults a.talmud-hit', { timeout: 20000 });
    const enHits = await page.$$eval('#searchResults a.talmud-hit', (ns) =>
      ns.map((n) => ({
        href: n.getAttribute('href'),
        text: n.textContent,
        lang: n.querySelector('.talmud-snip').lang,
      }))
    );
    const enNote = await page.$$eval('#searchResults .site-search-wait', (ns) =>
      ns.map((n) => n.textContent).join(' | ')
    );
    ok(
      'English words find English translation hits',
      enHits.length > 0 && enHits.every((h) => h.lang === 'en' && /\(English\)/.test(h.text)),
      JSON.stringify(enHits[0])
    );
    ok(
      'their links open the daf with no Hebrew find phrase',
      enHits.every((h) => /gemara\.html\?tractate=/.test(h.href) && !/find=/.test(h.href))
    );
    ok(
      'and the page says it searched the English translations',
      /English translations/.test(enNote),
      enNote
    );
    await page.fill('#searchInput', 'מאימתי קורין');
    await page.waitForSelector('#searchResults a.talmud-hit');
    // the matches in the mishnah stand above the talmud's
    await page.waitForSelector('#searchResults a.verse-hit');
    const above = await page.$$eval('#searchResults [role="option"]', (ns) => ns.findIndex((n) => n.classList.contains('talmud-hit')));
    for (let i = 0; i <= above; i++) await page.keyboard.press('ArrowDown');
    const chosen = await page.$eval('#searchResults [aria-selected="true"]', (n) =>
      n.getAttribute('href')
    );
    await Promise.all([page.waitForURL(/\/gemara\?/), page.keyboard.press('Enter')]);
    ok(
      'arrow down and Enter open the selected hit',
      page.url().endsWith(chosen.replace('.html', '')),
      page.url() + ' vs ' + chosen
    );
    await context.close();
  }

  console.log('Phone width');
  {
    const context = await browser.newContext({
      bypassCSP: true,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => noteError(errors, e.message));
    await page.goto(
      BASE +
        '/gemara.html?tractate=Shabbat&daf=10a&search=' +
        encodeURIComponent('רבי עקיבא') +
        '&scope=all'
    );
    await page.waitForSelector('#searchList .sr-item');
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1
    );
    ok('the search fits a phone screen', wide);
    await page.goto(BASE + '/reference.html');
    ok('local evidence is closed and the edition has not loaded',
      !await page.isVisible('#evidenceWords') && !await page.evaluate(() => !!window.IYUN_DAFS));
    await page.focus('#evidence summary');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('#evidenceControls').disabled);
    await page.selectOption('#evidenceLayer', 'mishnah');
    const sample = await page.evaluate(() => window.IYUN_DAFS[0].mishnah.split(' ').slice(0, 2).join(' '));
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.fill('#evidenceWords', sample);
    await page.press('#evidenceWords', 'Enter');
    ok('the mobile result quotes the original and opens the exact page',
      await page.textContent('#evidenceList mark') === sample &&
      await page.getAttribute('#evidenceList a', 'href') === 'gemara.html?tractate=Berakhot&daf=2a' &&
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    ok('a result names its place in words, not in data fields',
      /^ · Mishnah$/.test(await page.textContent('#evidenceList small')) &&
      /^Found in \d+ places?\.$|^Showing the first 20 of \d+ places\.$/.test(await page.textContent('#evidenceStatus')));
    await page.selectOption('#evidencePage', '2b');
    ok('changing scope clears the old evidence', !await page.textContent('#evidenceList'));
    await page.press('#evidenceWords', 'Enter');
    ok('absent evidence produces no citation or query request',
      /These exact words were not found/.test(await page.textContent('#evidenceStatus')) &&
      !await page.textContent('#evidenceList') && !requests.some((url) => decodeURIComponent(url).includes(sample)));
    await page.click('#evidence summary');
    await page.waitForFunction(() => !document.querySelector('#evidenceWords').value);
    await context.close();
  }
  ok('no script errors on any page', errors.length === 0, errors.join(' | '));
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
