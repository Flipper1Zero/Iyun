// end-to-end smoke test, it starts server.js against a temporary data folder, drives chromium through the main user flows, saves screenshots to .smoke/ and exits 1 if anything fails, it needs the built text library first (npm run build:texts && npm run build:dapim) and playwright w/ its chromium (npm install, then npx playwright install chromium), run: node tests/browser/smoke.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'),
  shots = path.join(root, '.smoke');
fs.mkdirSync(shots, { recursive: true });
// playwright isnt in package.json (ci installs it on its own) so if its missing this fails w/ install instructions instead of a stack trace
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
if (!fs.existsSync(path.join(root, 'texts', 'names.json'))) {
  console.error('texts/ is missing. Run: npm run build:texts && npm run build:dapim');
  process.exit(1);
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-'));
// random port and a throwaway data folder, so a run never collides with a dev server or real data
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    IYUN_DATA_DIR: data,
    ADMIN_KEY: 'smoke-admin',
    SHEET_QUESTIONS_ENABLED: '1',
  },
  stdio: 'ignore',
});
// wait up to ~10s for the server to answer
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const results = [];
let failed = 0;
const ok = (name, cond, detail = '') => {
  results.push([cond ? 'PASS' : 'FAIL', name, detail]);
  if (!cond) failed++;
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (detail && !cond ? '  → ' + detail : ''));
};
const browser = await chromium.launch(),
  errors = [],
  externals = new Set();
// every browser context reports script errors and any request to a host other than ours
async function ctx(opts = {}) {
  const c = await browser.newContext({ viewport: { width: 1300, height: 900 }, ...opts });
  c.on('page', (p) => {
    p.on('pageerror', (e) => {
      // WebKit reports a request cancelled by navigation as a page error, which says nothing about the page
      if (process.env.IYUN_BROWSER === 'webkit' && /(due to access control checks\.?|^Context is stopped)$/.test(e.message)) return;
      errors.push(p.url().replace(BASE, '') + ': ' + e.message);
    });
    p.on('request', (q) => {
      const h = new URL(q.url());
      if (h.host !== new URL(BASE).host && !/^(data|blob):/.test(q.url())) externals.add(h.host);
    });
  });
  return c;
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// emails get a random suffix so repeated runs never hit "already registered"
async function signup(page, name) {
  return page.evaluate(async (n) => {
    try {
      await window.IYUN_CLOUD.signUp(
        n,
        n + Date.now() + Math.floor(Math.random() * 1e6) + '@example.com',
        'password-' + n,
        true
      );
      return 'ok';
    } catch (e) {
      return e.message;
    }
  }, name);
}
try {
  // protects against a broken page, a stray script error, or a page quietly pulling in a third-party host (this is a privacy promise), plus the static files and review page
  console.log('Pages load, no script errors, no third-party hosts');
  const c1 = await ctx();
  let p = await c1.newPage();
  for (const u of [
    '/',
    '/book.html?name=Bereishit&category=Tanach&ref=1',
    '/gemara.html?daf=2a',
    '/gemara.html?tractate=Shabbat&daf=2a',
    '/markup.html',
    '/about.html',
    '/review.html',
    '/privacy.html',
    '/terms.html',
    '/notes.html',
    '/chavruta.html',
    '/s/0123456789abcdef',
  ]) {
    const r = await p.goto(BASE + u);
    await wait(700);
    ok('loads ' + u, r.status() < 400 || u.startsWith('/s/'), 'status ' + r.status());
  }
  ok(
    'about page says it is open source and independent',
    /free, open-source software/i.test(
      await (
        await c1.newPage().then(async (q) => {
          await q.goto(BASE + '/about.html');
          return q;
        })
      ).textContent('body')
    )
  );
  ok(
    'every page has OG/Twitter meta + manifest',
    await (async () => {
      const q = await c1.newPage();
      let all = true;
      for (const u of [
        '/',
        '/book.html',
        '/gemara.html',
        '/about.html',
        '/privacy.html',
        '/terms.html',
      ]) {
        await q.goto(BASE + u);
        const n = await q.$$eval(
          'meta[property="og:image"],meta[name="twitter:card"],link[rel=manifest],link[rel=icon]',
          (x) => x.length
        );
        if (n < 4) all = false;
      }
      return all;
    })()
  );
  for (const f of [
    '/manifest.webmanifest',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/og-image.png',
    '/robots.txt',
    '/sitemap.xml',
  ])
    ok('serves ' + f, (await fetch(BASE + f)).ok);
  ok(
    'text index directory answers (no 404)',
    (await fetch(BASE + '/texts/b/')).status === 200 &&
      (await fetch(BASE + '/texts/daf/')).status === 200
  );
  {
    // its own context, b/c signing in makes every later page in the same context reload once to show the account's data, which races the next goto
    const cReview = await ctx();
    const q = await cReview.newPage();
    await q.goto(BASE + '/review.html');
    await q.waitForSelector('#lib-tractates button');
    const total = await q.evaluate(() => Object.keys(window.IYUN_LIB.names.books).length);
    ok('library progress lists every work', (await q.textContent('#results')).startsWith(
      total.toLocaleString('en-US') + ' distinct works'
    ) && !(await q.isVisible('#dafTools')));
    await q.fill('#query', 'Shabbat');
    ok('search links to the reader', await q.isVisible('#lib-dafList a[href*="tractate=Shabbat"]'));
    await q.click('#clearAll');
    await q.selectOption('#statusFilter', 'person');
    ok('machine review never counts as a person', !(await q.isVisible('#lib-tractates button')));
    await q.selectOption('#statusFilter', 'machine');
    ok('machine filter matches the tag', (await q.textContent('#results')).split(' ')[0] ===
      (await q.textContent('#machineCount')).split(' · ')[1]);
    await q.click('#clearAll');
    ok('help links to contact', await q.isVisible('#libraryProgress a[href="contact.html"]'));
    await q.goto(BASE + '/review.html?mode=daf');
    await wait(1200);
    ok(
      'review page shows progress',
      /machine-assisted drafts awaiting review/.test(await q.textContent('#overallText')),
      await q.textContent('#overallText')
    );
    ok(
      'review page lists the tractates',
      (await q.$$eval('#tractates button', (x) => x.length)) >= 36
    );
    await q.click('#tractates button:has-text("Shabbat")');
    await wait(300);
    ok(
      'a tractate opens its dapim as links to the reader',
      (await q.$$eval('#dafList a', (x) => x.length)) > 100 &&
        ((await q.getAttribute('#dafList a', 'href')) || '').includes(
          'gemara.html?tractate=Shabbat'
        )
    );
    // checking a daf is for signed-in people: signed out there is a notice and no form
    ok(
      'signed out, the review page asks for a sign-in and hides the sign-off form',
      (await q.isVisible('#reviewGate')) && !(await q.isVisible('#signoff'))
    );
    ok('a review link to a daf does not open it when signed out', await (async () => {
      await q.goto(BASE + '/review.html?tractate=Berakhot&daf=2a');
      await wait(1200);
      return !(await q.isVisible('#dafReview'));
    })());
    await signup(q, 'reviewer');
    await q.goto(BASE + '/review.html?mode=daf');
    await wait(1500);
    ok(
      'signed in, the notice is gone and the sign-off form shows',
      !(await q.isVisible('#reviewGate')) && (await q.isVisible('#signoff'))
    );
    ok('the name field is filled in from the account', (await q.inputValue('#soName')) === 'reviewer');
    await q.click('#tractates button:has-text("Shabbat")');
    await wait(300);
    await q.fill('#soDaf', '10a');
    await q.fill('#soName', 'Test Reviewer');
    await q.check('#soConfirm');
    const [dl] = await Promise.all([
      q.waitForEvent('download'),
      q.click('#signoff button[type=submit]'),
    ]);
    ok(
      'sign-off downloads a JSON file naming the reviewer',
      /signoff-Shabbat-10a\.json/.test(dl.suggestedFilename())
    );
    await q.close();
    await cReview.close();
  }
  {
    const q = await c1.newPage();
    await q.goto(BASE + '/');
    await wait(500);
    await q.click('#searchToggle');
    for (const [term, want] of [
      ['בראשית', 'Bereishis'],
      ['Bamidbr', 'Bamidbar'],
      ['shmuel', 'Shmuel I'],
      ['שְׁמוֹת', 'Shemos'],
    ]) {
      await q.fill('#searchInput', term);
      await wait(900);
      const names = await q.$$eval('#searchResults a strong', (x) => x.map((e) => e.textContent));
      ok('search "' + term + '" finds ' + want, names.includes(want), names.slice(0, 5).join(','));
    }
    await q.close();
  }

  // the home page library: category tabs, search, and titles the dataset lacks being labelled instead of leading to an error page
  console.log('Library menu');
  await p.goto(BASE + '/');
  await wait(500);
  await p.click('#menuToggle');
  await wait(400);
  ok('15 category tabs', (await p.$$eval('#libraryTabs button', (x) => x.length)) === 15);
  let unavailableCount = 0;
  for (const tab of await p.$$eval('#libraryTabs button', (x) => x.map((b) => b.textContent))) {
    await p.click('#libraryTabs button:has-text("' + tab + '")');
    await wait(120);
    unavailableCount += await p.$$eval('.book-button.unavailable', (x) => x.length);
  }
  // yerushalmi lives under the talmud toggle
  await p.click('#libraryTabs button:has-text("Talmud")');
  await p.click('.library-subtabs button:has-text("Yerushalmi")');
  await wait(150);
  unavailableCount += await p.$$eval('.book-button.unavailable', (x) => x.length);
  ok(
    'titles missing from the open dataset are marked, not dead ends',
    // 6 titles the dataset never had, plus 7 shelf names found missing in the v3 shelf sweep (Iggeret Hashabbat, Kochvei Ohr, Shuvah Yisrael, Toras Habayis, Kitzur Shulchan Aruch Yalkut Yosef, Maadanei Yom Tov, Lev Hachamim) that used to open unrelated books
    unavailableCount === 13,
    'marked: ' + unavailableCount
  );
  await p.click('#libraryTabs button:has-text("Halacha")');
  await wait(150);
  await p.click('.book-button.unavailable');
  await wait(500);
  ok(
    'clicking an unavailable title explains why',
    /unavailable here/.test(await p.textContent('.book-detail'))
  );
  await p.screenshot({ path: path.join(shots, 'library-unavailable.png') });

  // regression list of titles that once failed to load, each must show real text
  console.log('Titles that used to fail now open');
  const titles = [
    ['Bereishit', 'Tanach', '1'],
    ['Nechemiah', 'Tanach', '1'],
    ['Tzefaniah', 'Tanach', '1'],
    ['Pirkei Avot', 'Mishnah', ''],
    ["Ma'aserot", 'Mishnah', '1'],
    ['Rambam on Pirkei Avot', 'Mishnah', ''],
    ['Mishneh Torah, Torah Study', 'Halacha', ''],
    ['Arukh HaShulchan', 'Halacha', ''],
    ['Midrash Tanchuma', 'Midrash', ''],
    ['Siddur Ashkenaz', 'Tefilla', ''],
    ['Nineteen Letters', 'Machshava', ''],
  ];
  for (const [n, cat, ref] of titles) {
    await p.goto(
      BASE +
        '/book.html?name=' +
        encodeURIComponent(n) +
        '&category=' +
        encodeURIComponent(cat) +
        (ref ? '&ref=' + ref : '')
    );
    // wait for the text instead of a fixed second: the first part of arukh HaShulchan is a 20 mb file, which is not always in within 1.1 s (one run failed on that)
    await p
      .waitForFunction(
        () => {
          const t = document.getElementById('bookText').textContent;
          return t && !/^\s*Loading text/.test(t);
        },
        null,
        { timeout: 20000 }
      )
      .catch(() => {});
    const body = (await p.textContent('#bookText')).replace(/\s+/g, ' ');
    ok('book: ' + n, body.length > 40 && !/could not be loaded/.test(body), body.slice(0, 60));
  }
  // a title the site does not carry is not a connection problem: no "check your connection" and no retry button
  await p.goto(BASE + '/book.html?name=' + encodeURIComponent('No Such Withheld Book') + '&category=Liturgy');
  await p.waitForFunction(() => /Text unavailable/.test(document.getElementById('bookTitle').textContent), null, { timeout: 15000 }).catch(() => {});
  const gone = (await p.textContent('#bookText')).replace(/\s+/g, ' ');
  ok(
    'book not carried: says so, not a connection error, no retry',
    /not in the open text library/.test(gone) && !/Check your connection/.test(gone) && !(await p.$('#bookText button.retry')),
    gone.slice(0, 80)
  );
  for (const [t, d] of [
    ["Me'ilah", '3a'],
    ['Zevahim', '2a'],
    ['Betzah', '2a'],
    ['Keretot', '2a'],
    ['Tamid', '26a'],
  ]) {
    await p.goto(BASE + '/gemara.html?tractate=' + encodeURIComponent(t) + '&daf=' + d);
    await wait(1600);
    ok('daf: ' + t + ' ' + d, (await p.$$eval('#colMain .w', (x) => x.length)) > 20);
  }
  await p.goto(BASE + '/gemara.html?tractate=Shabbat&daf=2a');
  await wait(1800);
  ok(
    'Vilna layout has Rashi and Tosafot columns',
    (await p.$$eval('#colRashi span', (x) => x.length)) > 20 &&
      (await p.$$eval('#colTosafot span', (x) => x.length)) > 20
  );
  await p.screenshot({ path: path.join(shots, 'daf-shabbat-2a.png') });
  await p.goto(BASE + '/gemara.html?tractate=Bava%20Batra&daf=40b');
  await wait(1800);
  ok(
    'Bava Batra after 29a shows Rashbam',
    (await p.$$eval('#colRashi span', (x) => x.length)) > 20
  );

  // single-entry volume pickers open the volume, and chapter links say which book they belong to
  console.log('Book navigation');
  await p.goto(BASE + '/book.html?name=Baal%20Shem%20Tov%20Al%20Hatorah&category=Chasidut');
  await wait(1800);
  ok(
    'a volume picker with one entry opens that volume',
    !(await p.isVisible('text=Choose a volume or commentary'))
  );
  await p.goto(BASE + '/book.html?name=Brachot&category=Mishnah&ref=1');
  await wait(1500);
  ok(
    'chapter links carry the book name and mark the current one',
    (await p.getAttribute('#sectionsList a:first-child', 'aria-label')) === 'Berachos 1' &&
      (await p.getAttribute('#sectionsList a:first-child', 'aria-current')) === 'location'
  );

  // a book that fails to load while offline says so, rather than blaming the library
  {
    const oc = await browser.newContext({ viewport: { width: 390, height: 800 } });
    const op = await oc.newPage();
    await oc.route('**/texts/**', (r) => r.abort());
    await op.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
    await op.goto(BASE + '/book.html?name=Shemot&category=Tanach&ref=3');
    await wait(1800);
    ok(
      'offline and unsaved: the book page says it is offline',
      /offline and this book is not saved/.test(await op.textContent('#bookText'))
    );
    await oc.close();
  }

  // the book reader's own features: targum, commentary, library button, shortcuts
  console.log('Book reader tools');
  await p.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
  await wait(1500);
  ok(
    'Torah page is laid out like a printed Mikraot Gedolot: the verses with the Targum beside them, Rashi under them, the English in the bar at the bottom',
    (await p.isVisible('.mg-block .bk-he')) &&
      (await p.isVisible('.mg-rashi')) &&
      (await p.isVisible('.translation-strip')) &&
      (await p.getAttribute('body', 'data-format')) === 'chumash'
  );
  await wait(1200);
  ok('Torah verses show Targum beneath', await p.isVisible('.bk-comm.tg'));
  await p.selectOption('#bookView', 'both');
  ok('parallel Torah view opens the aligned column and hides the strip', await p.isVisible('.bk-en') && await p.isHidden('.translation-strip'));
  await p.selectOption('#bookView', 'line');
  ok('line view restores the strip and printed layout', await p.isHidden('.bk-en') && await p.isVisible('.translation-strip'));
  const bookLocation = p.url();
  await p.click('#readerMenuToggle');
  await p.waitForSelector('#library:not([hidden])');
  await p.waitForSelector('#libraryTabs .active');
  ok('the book reader opens the library page on the shelf of this book', /\/#library=Tana/.test(p.url()) && (await p.textContent('#libraryTabs .active')) === 'Tanach', p.url());
  await p.screenshot({ path: path.join(shots, 'book-library.png') });
  await p.keyboard.press('Escape');
  await p.waitForSelector('#bookText');
  ok('closing the library returns to this book', p.url() === bookLocation, p.url());
  await p.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
  await wait(1500);
  ok('commentary button appears for Bereishit', await p.isVisible('#commentToggle'));
  await p.click('#commentToggle');
  await wait(900);
  ok(
    'commentary panel shows a comment',
    (await p.$$eval('#commentBody .comment-item', (x) => x.length)) > 0,
    await p.textContent('#commentBody')
  );
  await p.screenshot({ path: path.join(shots, 'book-commentary.png') });
  await p.click('#commentClose');
  await p.keyboard.press('/');
  await p.fill('#findInput', 'אור');
  await wait(300);
  ok(
    'find highlights matches',
    (await p.$$eval('.word.hit', (x) => x.length)) > 0 &&
      /line/.test(await p.textContent('#findCount'))
  );
  await p.keyboard.press('Escape');
  await p.click('.word:visible >> nth=2');
  await p.click('#citeBtn');
  await wait(250);
  ok(
    'cite copies a citation (toast)',
    /Copied: Bereishit 1:/.test(await p.textContent('#toast')),
    await p.textContent('#toast')
  );
  await p.keyboard.press('?');
  await wait(200);
  ok('shortcut help opens', await p.isVisible('#helpDialog'));
  await p.keyboard.press('Escape');
  await wait(100);
  await p.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1&seg=3');
  await wait(1300);
  ok(
    'deep link selects verse 3',
    (await p.$$eval('.word.selected', (x) => x.length)) > 0 &&
      (await p.evaluate(() => window.IYUN_BOOK.active === 2))
  );
  await p.screenshot({ path: path.join(shots, 'book-reader.png') });

  // language switching has to change the page language and survive switching back
  console.log('Hebrew / English interface');
  await p.goto(BASE + '/');
  await wait(500);
  await p.click('#languageToggle');
  await wait(250);
  ok(
    'toggle switches to Hebrew',
    (await p.evaluate(() => document.documentElement.lang)) === 'he' &&
      /פרשת השבוע/.test(await p.textContent('#weeklyParasha'))
  );
  await p.screenshot({ path: path.join(shots, 'home-hebrew.png') });
  await p.click('#languageToggle');
  await wait(200);
  ok('and back to English', (await p.evaluate(() => document.documentElement.lang)) === 'en');

  // personal notes: saved in the browser, listed on the notes page, searchable
  console.log('Notes');
  await p.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
  await wait(1300);
  if (!(await p.isVisible('#notes'))) await p.click('#settingsToggle');
  await p.fill('#notes', 'Smoke test note about creation');
  await wait(200);
  await p.goto(BASE + '/notes.html');
  await wait(600);
  ok(
    'note appears on the notes page',
    /Smoke test note/.test(await p.inputValue('#list textarea'))
  );
  await p.fill('#q', 'nothing-matches');
  await wait(150);
  ok('search filters notes', (await p.$$eval('#list .card', (x) => x.length)) === 0);
  await p.fill('#q', '');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#exportJson')]);
  const exported = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  ok(
    'export contains the note',
    exported.notes.some((n) => /Smoke test note/.test(n.text))
  );
  await p.screenshot({ path: path.join(shots, 'notes.png') });

  // sign-up, publishing a sheet, reporting it until it is hidden, and deleting it, this is the path that protects readers from abusive content
  console.log('Accounts, sheets, moderation');
  const A = await ctx(),
    pa = await A.newPage();
  await pa.goto(BASE + '/');
  await wait(500);
  ok('sign up', (await signup(pa, 'ann')) === 'ok');
  await pa.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1&seg=3');
  await wait(1500);
  await pa.click('#sheetBtn');
  await wait(250);
  ok(
    'Sheet button adds a passage to the draft',
    /Added to your sheet draft/.test(await pa.textContent('#toast'))
  );
  await pa.goto(BASE + '/notes.html');
  await wait(700);
  await pa.fill('#sheetTitle', 'Smoke sheet');
  await pa.click('#publish');
  await wait(900);
  const href = await pa.getAttribute('#publishMsg a', 'href');
  ok(
    'publish returns a public link',
    /^\/s\/[0-9a-f]+$/.test(href || ''),
    await pa.textContent('#publishMsg')
  );
  const anon = await (await ctx()).newPage();
  await anon.goto(BASE + href);
  await wait(900);
  ok(
    'anyone can read the sheet',
    /Smoke sheet/.test(await anon.textContent('#title')) &&
      (await anon.$$eval('.he-text', (x) => x.length)) > 0
  );
  await anon.screenshot({ path: path.join(shots, 'sheet.png') });
  // a second sheet: a dedication, and limited to one class
  await pa.evaluate(() =>
    window.IYUN_CLOUD.request('rooms', {
      method: 'POST',
      body: JSON.stringify({ name: 'Smoke class' }),
    })
  );
  await pa.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1&seg=3');
  await wait(1200);
  await pa.click('#sheetBtn');
  await pa.goto(BASE + '/notes.html');
  await wait(900);
  await pa.fill('#sheetTitle', 'Class sheet');
  await pa.fill('#sheetDedication', 'In honor of the smoke class');
  ok(
    'the audience menu lists the author’s class',
    (await pa.$$eval('#sheetAudience option', (o) => o.map((x) => x.textContent))).some((t) =>
      /Smoke class/.test(t)
    )
  );
  await pa.selectOption('#sheetAudience', { index: 1 });
  await pa.click('#publish');
  await wait(900);
  const classHref = await pa.getAttribute('#publishMsg a', 'href');
  const anon2 = await (await ctx()).newPage();
  await anon2.goto(BASE + classHref);
  await wait(900);
  ok(
    'a signed-out visitor is told to sign in and sees none of the sheet',
    /Sign in to open it/.test(await anon2.textContent('#status')) &&
      (await anon2.$$eval('.he-text', (x) => x.length)) === 0
  );
  await pa.goto(BASE + classHref);
  await wait(900);
  ok(
    'the author sees the dedication and the class-only notice',
    /In honor of the smoke class/.test(await pa.textContent('main')) &&
      /Shared only with members of Smoke class/.test(await pa.textContent('main'))
  );
  // questions on a sheet: the author opts in, a signed-in reader asks, the author answers, the reader sees the answer
  await pa.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1&seg=3');
  await wait(1200);
  await pa.click('#sheetBtn');
  await pa.goto(BASE + '/notes.html');
  await wait(900);
  ok(
    'the questions option appears when the site has it on',
    await pa.isVisible('#sheetAllowQuestions')
  );
  await pa.fill('#sheetTitle', 'Question sheet');
  await pa.check('#sheetAllowQuestions');
  await pa.click('#publish');
  await wait(900);
  const qHref = await pa.getAttribute('#publishMsg a', 'href');
  const bobCtx = await ctx(),
    bob = await bobCtx.newPage();
  await bob.goto(BASE + '/');
  await wait(300);
  await signup(bob, 'bob');
  await bob.goto(BASE + qHref);
  await wait(900);
  ok('a signed-in reader sees the question box', await bob.isVisible('#askText'));
  await bob.fill('#askText', 'Where does this come from?');
  await bob.click('#askSend');
  await wait(900);
  ok(
    'the reader sees their own question afterwards',
    /Where does this come from\?/.test(await bob.textContent('#askList'))
  );
  await pa.goto(BASE + qHref);
  await wait(900);
  ok(
    'the author sees the question with the reader’s name',
    /bob: Where does this come from\?/.test(await pa.textContent('#askList'))
  );
  await pa.fill('#askList textarea', 'Berakhot 2a');
  await pa.click('#askList button:has-text("Answer")');
  await wait(900);
  await bob.goto(BASE + qHref);
  await wait(900);
  ok('the reader sees the answer', /Answer: Berakhot 2a/.test(await bob.textContent('#askList')));
  const anon3 = await (await ctx()).newPage();
  await anon3.goto(BASE + qHref);
  await wait(900);
  ok(
    'a signed-out visitor is told to sign in and cannot see questions',
    /Sign in from the home page/.test(await anon3.textContent('#askNote')) &&
      !/Where does this come from/.test(await anon3.textContent('main'))
  );
  const sid = href.split('/').pop();
  let hidden = false;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(BASE + '/api/sheets/' + sid + '/report', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.' + i },
      body: JSON.stringify({ reason: 'smoke ' + i }),
    });
    void r;
  }
  // reports from one ip count once; reach the threshold with three signed-in reporters
  for (const n of ['r1', 'r2', 'r3']) {
    const cx = await ctx(),
      pp = await cx.newPage();
    await pp.goto(BASE + '/');
    await wait(300);
    await signup(pp, n);
    await pp.evaluate(
      (id) =>
        window.IYUN_CLOUD.request('sheets/' + id + '/report', {
          method: 'POST',
          body: '{"reason":"spam"}',
        }),
      sid
    );
  }
  const sheetRes = await fetch(BASE + '/api/sheets/' + sid);
  hidden = sheetRes.status === 410;
  ok('sheet is hidden after three reports', hidden, 'status ' + sheetRes.status);
  const adm = await (
    await fetch(BASE + '/api/admin/reports', { headers: { authorization: 'Bearer smoke-admin' } })
  ).json();
  ok(
    'admin can see reported sheets',
    adm.sheets?.some((s) => s.id === sid)
  );
  ok(
    'admin API is closed without the key',
    (await fetch(BASE + '/api/admin/reports')).status === 404
  );
  await fetch(BASE + '/api/admin/sheets/' + sid, {
    method: 'POST',
    headers: { authorization: 'Bearer smoke-admin', 'content-type': 'application/json' },
    body: '{"action":"restore"}',
  });
  ok(
    'admin restore makes it public again',
    (await fetch(BASE + '/api/sheets/' + sid)).status === 200
  );
  await pa.goto(BASE + href);
  await wait(700);
  ok('owner sees a delete button', await pa.isVisible('#deleteBtn'));
  pa.once('dialog', (d) => d.accept());
  await pa.click('#deleteBtn');
  await wait(900);
  ok('deleted sheet is gone', (await fetch(BASE + '/api/sheets/' + sid)).status === 404);

  // study groups with two people: invite link, messages, who is online, and one person leading while the other follows, also covers deleting an account
  console.log('Chavruta: live messages, presence, Live follow');
  const B = await ctx(),
    pb = await B.newPage();
  await pb.goto(BASE + '/');
  await wait(400);
  await signup(pb, 'ben');
  await pa.goto(BASE + '/chavruta.html');
  await wait(900);
  await pa.fill('#newName', 'Beit Smoke');
  await pa.click('#createBtn');
  await wait(900);
  const code = (await pa.textContent('#inviteCode')).replace('Invite code: ', '').trim();
  ok('group created with invite code', code.length >= 6);
  await pb.goto(BASE + '/chavruta.html?join=' + encodeURIComponent(code));
  await wait(1500);
  ok('invite link joins the group', /Beit Smoke/.test(await pb.textContent('#roomName')));
  await wait(800);
  await pa.evaluate(() => {});
  ok(
    'presence: A sees B online',
    (await pa.$$eval('#members .dot.on', (x) => x.length)) >= 2 ||
      (await (async () => {
        await wait(1200);
        return (await pa.$$eval('#members .dot.on', (x) => x.length)) >= 2;
      })())
  );
  await pb.fill('#refInput', 'Shabbat 2a');
  await pb.fill('#msgInput', 'hello from ben');
  await pb.click('#composer button[type=submit]');
  await wait(900);
  ok(
    'message arrives live on the other page (no refresh)',
    /hello from ben/.test(await pa.textContent('#log')),
    (await pa.textContent('#log')).slice(0, 80)
  );
  await pa.screenshot({ path: path.join(shots, 'chavruta.png') });
  // live follow: a leads in the reader, b follows the live choice sits under the "Members & Live" tab of the group page
  await pa.click('[data-room-view="members"]');
  await pb.click('[data-room-view="members"]');
  await pa.check('input[name=mode][value=lead]');
  await pb.check('input[name=mode][value=follow]');
  await pa.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
  await wait(1500);
  await pb.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
  await wait(1500);
  const modeA = await pa.evaluate(() => window.IYUN_CLOUD.liveMode());
  await pa.evaluate(() => {
    window.IYUN_BOOK.goSegment(4);
  });
  await wait(1200);
  const segB = await pb.evaluate(() => window.IYUN_BOOK.active);
  ok(
    'follower moves with the leader',
    modeA === 'lead' && segB === 4,
    'A mode ' + modeA + ', B segment ' + segB
  );
  await pa.goto(BASE + '/privacy.html');
  await wait(800);
  // people must be able to delete their own account from the page
  ok('delete-account box shows when signed in', await pa.isVisible('#deleteBox'));

  // installable app basics: the service worker registers, and a book opened once can be read again with no network
  console.log('PWA and offline');
  const P = await ctx();
  const pw = await P.newPage();
  await pw.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
  await wait(1500);
  const swOk = await pw.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return false;
    const r = await navigator.serviceWorker.ready;
    return !!r.active;
  });
  ok('service worker is active', swOk);
  await pw.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
  await wait(1200); // the second load is what fills the runtime cache
  // WebKit's setOffline makes every navigation fail even when the service worker holds the page; offline-cold-open-test covers WebKit with the server really down
  if (process.env.IYUN_BROWSER !== 'webkit') {
    await P.setOffline(true);
    await pw.reload();
    await wait(1500);
    ok(
      'an opened book still works offline',
      (await pw.textContent('#bookText')).length > 100,
      (await pw.textContent('#bookText')).slice(0, 60)
    );
    await pw.screenshot({ path: path.join(shots, 'offline-book.png') });
    await P.setOffline(false);
  }

  // phone-sized screen: nothing should scroll sideways, and the sections drawer opens
  console.log('Mobile');
  const M = await ctx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pm = await M.newPage();
  for (const u of [
    '/',
    '/book.html?name=Bereishit&category=Tanach&ref=1',
    '/gemara.html?tractate=Shabbat&daf=2a',
    '/about.html',
    '/notes.html',
    '/chavruta.html',
  ]) {
    await pm.goto(BASE + u);
    await wait(900);
    const overflowPx = await pm.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    ok('no horizontal scroll on phone: ' + u, overflowPx <= 2, 'overflow ' + overflowPx);
  }
  // a new amud should open at the top even tho the window (not .reader) scrolls on a phone
  await pm.goto(BASE + '/gemara.html?tractate=Shabbat&daf=10a');
  // a page still loading is too short to scroll, so wait for the daf itself and not for a time
  await pm.waitForFunction(() => window.IYUN_READER?.daf()?.dafEn === '10a' && document.documentElement.scrollHeight > 2400);
  await pm.evaluate(() => window.scrollTo(0, 1500));
  await wait(150);
  const scrolledDown = await pm.evaluate(() => window.scrollY);
  await pm.click('#mobileNext');
  await wait(500);
  const afterNext = await pm.evaluate(() => ({
    y: window.scrollY,
    reader: document.querySelector('.reader').scrollTop,
    daf: window.IYUN_READER.daf().dafEn,
  }));
  ok(
    'next amud on phone starts at the top',
    scrolledDown > 200 && afterNext.y === 0 && afterNext.reader === 0 && afterNext.daf === '10b',
    JSON.stringify({ scrolledDown, ...afterNext })
  );
  await pm.evaluate(() => window.scrollTo(0, 1500));
  await pm.tap('#controlToggle');
  await wait(400);
  await pm.tap('#ccMore > summary');
  await pm.tap('#dafBlock > summary');
  await pm.fill('#dafJump', 'Shabbat 12a');
  await pm.press('#dafJump', 'Enter');
  await wait(500);
  ok(
    'daf jump on phone starts at the top',
    (await pm.evaluate(() => window.scrollY + ':' + window.IYUN_READER.daf().dafEn)) === '0:12a'
  );
  await pm.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1');
  await wait(1200);
  await pm.click('#sectionsToggle');
  await wait(200);
  ok('sections drawer opens on phone', await pm.isVisible('#sectionsList a >> nth=0'));
  await pm.screenshot({ path: path.join(shots, 'book-mobile.png') });
} catch (e) {
  ok('smoke run completed', false, e.stack || String(e));
}
ok('no uncaught script errors', errors.length === 0, errors.slice(0, 5).join(' | '));
ok('no third-party hosts contacted', externals.size === 0, [...externals].join(', '));
console.log(
  '\n' +
    (results.length - failed) +
    '/' +
    results.length +
    ' checks passed' +
    (failed ? ', ' + failed + ' FAILED' : '')
);
fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(results, null, 1));
srv.kill();
try {
  fs.rmSync(data, { recursive: true, force: true });
} catch {}
await Promise.race([browser.close().catch(() => {}), wait(8000)]); // a stuck browser must not hang the run
process.exit(failed ? 1 : 0);
