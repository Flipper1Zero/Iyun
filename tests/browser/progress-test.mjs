// tests learning progress, progress.js on its own, then the reader, home page and library in a browser, and then 2 devices syncing through the node server, run: node tests/browser/progress-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const P = require(clientPath(root, 'progress.js'));
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}

// a small localStorage so the store can be tested without a browser
function memoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

console.log('progress.js on its own');
{
  // study cards from two devices are joined, not replaced
  const a = {
    'berakhot-2a': [{ segment: 0, question: 'Q1', answer: 'A1', box: 1, due: '2026-12-09' }],
    'shabbat-2a': [{ segment: 1, question: 'Q9', answer: 'A9' }],
  };
  const b = {
    'berakhot-2a': [
      { segment: 0, question: 'Q1', answer: 'A1', box: 3, due: '2026-12-20' },
      { segment: 2, question: 'Q2', answer: 'A2' },
    ],
  };
  const m = P.mergeStateValue('iyun.daf.quiz.v1', a, b);
  ok(
    'cards from both devices survive',
    m['berakhot-2a'].length === 2 && m['shabbat-2a'].length === 1
  );
  ok(
    'a card on both devices keeps the one reviewed further',
    m['berakhot-2a'].find((c) => c.question === 'Q1').box === 3
  );
  ok(
    'junk in a card list is dropped',
    P.mergeCards({ x: [{ question: 5 }, null, { question: 'q', answer: 'a', box: 99 }] }, {}).x[0]
      .box === undefined
  );
}
{
  // streaks count days with any learning, in any tractate
  ok('no days means no streak', P.streakOf([], '2026-12-08') === 0);
  ok(
    'learning today and yesterday is a 2 day streak',
    P.streakOf(['2026-12-07', '2026-12-08'], '2026-12-08') === 2
  );
  ok(
    'a streak holds if today is still empty but yesterday had learning',
    P.streakOf(['2026-12-06', '2026-12-07'], '2026-12-08') === 2
  );
  ok('a gap of one day ends it', P.streakOf(['2026-12-05', '2026-12-08'], '2026-12-08') === 1);
  ok(
    'month and year ends are handled',
    P.streakOf(['2026-12-31', '2027-01-01'], '2027-01-01') === 2
  );
  const s2 = P.makeStore(memoryStorage(), () => new Date(2026, 11, 8, 12).getTime());
  s2.setLearned('Berakhot', '2a', true);
  ok(
    'activeDays lists the local date of anything learned, in any tractate',
    JSON.stringify(s2.activeDays()) === '["2026-12-08"]',
    JSON.stringify(s2.activeDays())
  );
}
{
  // going over an amud again (chazarah): days, one a day, joined from two devices, never more than twelve kept
  const DAY = 864e5,
    at = new Date(2026, 11, 20, 12).getTime();
  const rv = P.cleanRecord({
    title: 'Berakhot',
    learned: { '2a': 1 },
    reviews: {
      '2a': ['2026-12-03', 'junk', '2026-12-01', '2026-12-03', 5, '2026-13-99x'],
      '3a': 'no',
      xx: ['2026-12-01'],
      '4a': [],
    },
  });
  ok(
    'review days are cleaned: valid, no repeats, oldest first, bad amudim and empty lists dropped',
    JSON.stringify(rv.reviews) === JSON.stringify({ '2a': ['2026-12-01', '2026-12-03'] }),
    JSON.stringify(rv.reviews)
  );
  const many = Array.from({ length: 20 }, (_, i) => '2026-11-' + String(i + 1).padStart(2, '0'));
  ok(
    'only the newest twelve review days are kept',
    P.cleanRecord({ title: 'T', reviews: { '2a': many } }).reviews['2a'].length === 12 &&
      P.cleanRecord({ title: 'T', reviews: { '2a': many } }).reviews['2a'][11] === '2026-11-20'
  );
  ok(
    'a record with no reviews has no reviews field, so old records keep their shape',
    !('reviews' in P.cleanRecord({ title: 'T', learned: { '2a': 5 } }))
  );
  const merged = P.mergeStateValue(
    'iyun.progress.berakhot',
    {
      title: 'Berakhot',
      learned: { '2a': 5 },
      reviews: { '2a': ['2026-12-01'], '3a': ['2026-12-02'] },
    },
    { title: 'Berakhot', learned: { '2a': 5 }, reviews: { '2a': ['2026-12-05'] } }
  );
  ok(
    'review days from two devices are joined, so neither is lost',
    JSON.stringify(merged.reviews) ===
      JSON.stringify({ '2a': ['2026-12-01', '2026-12-05'], '3a': ['2026-12-02'] }),
    JSON.stringify(merged.reviews)
  );
  let clk = at;
  const st = P.makeStore(memoryStorage(), () => clk);
  st.setTotal('Berakhot', 64);
  ok('nothing has been gone over at the start', st.reviewedDays('Berakhot', '2a').length === 0);
  ok(
    'marking today as reviewed says it is on',
    st.toggleReviewedToday('Berakhot', '2a') === true &&
      st.reviewedDays('Berakhot', '2a').join() === '2026-12-20'
  );
  ok(
    'marking it twice on one day takes it back',
    st.toggleReviewedToday('Berakhot', '2a') === false &&
      st.reviewedDays('Berakhot', '2a').length === 0 &&
      !('reviews' in st.get('Berakhot'))
  );
  ok('a bad amud name is refused', st.toggleReviewedToday('Berakhot', 'zz') === false);
  // what is worth a second look: learned a week or more ago and never reviewed, oldest first, at most the limit
  clk = at - 20 * DAY;
  st.setLearned('Berakhot', '2a', true);
  clk = at - 10 * DAY;
  st.setLearned('Berakhot', '3a', true);
  clk = at - 3 * DAY;
  st.setLearned('Berakhot', '4a', true);
  clk = at - 12 * DAY;
  st.setLearned('Shabbat', '5a', true);
  clk = at;
  const due = st.dueForReview(7, 5);
  ok(
    'a week or older and not reviewed is due, oldest first, a recent one is not',
    due.map((d) => d.title + ' ' + d.amud).join() === 'Berakhot 2a,Shabbat 5a,Berakhot 3a',
    due.map((d) => d.title + ' ' + d.amud).join()
  );
  st.toggleReviewedToday('Berakhot', '2a');
  ok(
    'an amud that has been gone over again is no longer due, and the limit applies',
    st
      .dueForReview(7, 5)
      .map((d) => d.amud)
      .join() === '5a,3a' && st.dueForReview(7, 1).length === 1
  );
}
{
  let clock = 1000;
  const storage = memoryStorage(),
    store = P.makeStore(storage, () => clock);
  ok(
    'slugs ignore case and spelling of Brachot',
    P.slugFor('Brachot') === 'berakhot' && P.slugFor('Bava Kamma') === 'bava-kamma'
  );
  store.setTotal('Shabbat', 312);
  store.setLearned('Shabbat', '2a', true);
  clock = 2000;
  store.setLearned('Shabbat', '2b', true);
  ok(
    'marked amudim are saved in localStorage',
    JSON.parse(storage.getItem('iyun.progress.shabbat')).learned['2b'] === 2000
  );
  ok(
    'the summary counts learned amudim against the total',
    JSON.stringify(store.summary('Shabbat')) ===
      JSON.stringify({ learned: 2, total: 312, percent: 1 })
  );
  clock = 3000;
  store.toggle('Shabbat', '2a');
  ok(
    'toggling a learned amud clears it',
    !store.isLearned('Shabbat', '2a') && store.get('Shabbat').cleared['2a'] === 3000
  );
  ok(
    'bad amud names are ignored',
    store.setLearned('Shabbat', 'xyz', true).learned.xyz === undefined
  );
  store.setLast('Shabbat', '10a');
  ok('the resume spot is saved', store.last().title === 'Shabbat' && store.last().daf === '10a');
  ok(
    'a bad resume spot is ignored',
    (store.setLast('Shabbat', 'nope'), store.last().daf === '10a')
  );
  storage.setItem('iyun.progress.eruvin', '{not json');
  ok('a broken stored value reads as no progress', store.summary('Eruvin').learned === 0);
  ok(
    'tractates() lists only saved records',
    store
      .tractates()
      .map((r) => r.title)
      .join() === 'Shabbat'
  );

  const phone = { title: 'Shabbat', total: 312, learned: { '2a': 10, '3a': 10 }, cleared: {} },
    laptop = { title: 'Shabbat', total: 0, learned: { '4a': 20 }, cleared: { '3a': 30 } };
  const merged = P.mergeRecords(phone, laptop);
  ok(
    'merging keeps marks from both copies',
    merged.learned['2a'] === 10 && merged.learned['4a'] === 20
  );
  ok('a newer clear wins over an older mark', !merged.learned['3a'] && merged.cleared['3a'] === 30);
  ok(
    'a newer mark wins over an older clear',
    P.mergeRecords(laptop, { learned: { '3a': 40 } }).learned['3a'] === 40
  );
  ok('merging keeps the larger total, up to the size of the tractate', merged.total === 312);
  ok('a total that counted shared amudim twice is put right', P.summaryOf ? P.summaryOf({ title: 'Berakhot', total: 133, learned: {}, cleared: {} }).total === 125 : P.mergeRecords({ title: 'Berakhot', total: 133 }, { title: 'Berakhot', total: 125 }, 1).total === 125);
  ok(
    'merging is the same either way round',
    JSON.stringify(P.mergeRecords(laptop, phone).learned) === JSON.stringify(merged.learned)
  );
  ok(
    'the newer resume spot wins',
    P.mergeStateValue(
      'iyun.progress.last',
      { title: 'Shabbat', daf: '9a', at: 5 },
      { title: 'Shabbat', daf: '2a', at: 4 }
    ).daf === '9a'
  );
  ok(
    'other keys are replaced, not merged',
    P.mergeStateValue('iyun.daf.bm', ['2a'], ['3a'])[0] === '3a'
  );
  // bookmarks: lists stay plain arrays, a record of the last add or remove per bookmark is merged item by item
  const mem = () => {
    const m = {};
    return {
      getItem: (k) => (k in m ? m[k] : null),
      setItem: (k, v) => {
        m[k] = String(v);
      },
      m,
    };
  };
  const BMK = P.BM_KEY;
  ok(
    'bookmark records merge item by item, the later action wins and a tie removes',
    (() => {
      const r = P.mergeStateValue(
        BMK,
        { 'daf:2a': [10, 1], 'daf:3a': [10, 1], 'daf:4a': [5, 1] },
        { 'daf:2a': [20, 0], 'daf:3a': [5, 0], 'daf:4a': [5, 0], 'book:Genesis.1': [7, 1] }
      );
      return (
        r['daf:2a'][1] === 0 &&
        r['daf:3a'][1] === 1 &&
        r['daf:4a'][1] === 0 &&
        r['book:Genesis.1'][1] === 1
      );
    })()
  );
  ok(
    'a bookmark record with junk in it is cleaned, not trusted',
    JSON.stringify(
      P.mergeBm(null, { x: [1, 1], 'daf:2a': 'no', 'daf:3a': ['a', 1], 'daf:5a': [4.9, 'y'] })
    ) === JSON.stringify({ 'daf:5a': [4, 1] })
  );
  ok(
    'the servers merge the bookmark record and progress keys but not other keys',
    P.isMergedKey(BMK) &&
      P.isMergedKey('iyun.progress.x') &&
      P.isMergedKey('iyun.daf.quiz.v1') &&
      !P.isMergedKey('iyun.daf.bm')
  );
  // two devices: the bmLaptop removes 3a, the bmPhone (not yet synced) adds 9a, both started with 2a and 3a
  const bmLaptop = mem(),
    bmPhone = mem();
  for (const d of [bmLaptop, bmPhone]) d.setItem('iyun.daf.bm', JSON.stringify(['2a', '3a']));
  P.reconcileBookmarks(bmLaptop);
  P.reconcileBookmarks(bmPhone);
  bmLaptop.setItem('iyun.daf.bm', JSON.stringify(['2a']));
  P.noteBookmark(bmLaptop, 'daf', '3a', false, 1000);
  bmPhone.setItem('iyun.daf.bm', JSON.stringify(['2a', '3a', '9a']));
  P.noteBookmark(bmPhone, 'daf', '9a', true, 2000);
  // each side receives the other's record the way cloud.js does it (merge, then rebuild the lists)
  const exchange = (to, from) => {
    to.setItem(
      BMK,
      JSON.stringify(P.mergeBm(JSON.parse(from.getItem(BMK)), JSON.parse(to.getItem(BMK))))
    );
    P.reconcileBookmarks(to);
  };
  exchange(bmLaptop, bmPhone);
  exchange(bmPhone, bmLaptop);
  ok(
    'a removal on one device and an add on another both survive a sync, on both devices',
    bmLaptop.getItem('iyun.daf.bm') === JSON.stringify(['2a', '9a']) &&
      bmPhone.getItem('iyun.daf.bm') === JSON.stringify(['2a', '9a']),
    bmLaptop.getItem('iyun.daf.bm') + ' / ' + bmPhone.getItem('iyun.daf.bm')
  );
  // removing then adding again on the bmPhone later brings it back everywhere
  P.noteBookmark(bmPhone, 'daf', '3a', true, 5000);
  bmPhone.setItem('iyun.daf.bm', JSON.stringify(['2a', '9a', '3a']));
  exchange(bmLaptop, bmPhone);
  ok(
    'adding a removed bookmark again later wins over the old removal',
    bmLaptop.getItem('iyun.daf.bm') === JSON.stringify(['2a', '9a', '3a']),
    bmLaptop.getItem('iyun.daf.bm')
  );
  const legacy = mem();
  legacy.setItem('iyun.book.bookmarks', JSON.stringify(['Genesis.1', 'Exodus.2']));
  ok(
    'bookmarks saved before the record existed keep their order and are not lost',
    P.reconcileBookmarks(legacy) === false &&
      legacy.getItem('iyun.book.bookmarks') === JSON.stringify(['Genesis.1', 'Exodus.2'])
  );
  ok(
    'a clean first save is kept as sent',
    JSON.stringify(P.mergeStateValue('iyun.progress.shabbat', null, phone)) ===
      JSON.stringify(phone)
  );
  const messy = P.mergeStateValue(
    'iyun.progress.shabbat',
    null,
    {
      title: 'S'.repeat(300),
      total: 1e9,
      learned: { '2a': 9e15, '2b': 'x', zz: 1 },
      extra: [1, 2],
    },
    1000
  );
  ok(
    'a first save drops extra fields and bad amudim',
    messy.extra === undefined && Object.keys(messy.learned).join() === '2a',
    JSON.stringify(messy).slice(0, 120)
  );
  ok(
    'a first save cuts a long title and a huge total',
    messy.title.length === 80 && messy.total === 1000
  );
  ok(
    'a time far ahead of the clock is pulled back',
    messy.learned['2a'] === 1000 + 5 * 60 * 1000,
    messy.learned['2a']
  );
  ok(
    'a broken resume spot is not saved',
    P.mergeStateValue('iyun.progress.last', null, { title: 'Shabbat', daf: '<b>' }) === null
  );
  ok(
    'a resume spot from the future does not win forever',
    P.mergeStateValue(
      'iyun.progress.last',
      { title: 'A', daf: '2a', at: 9e15 },
      { title: 'B', daf: '3a', at: 2000 },
      1000
    ).title === 'A' &&
      P.mergeStateValue(
        'iyun.progress.last',
        { title: 'A', daf: '2a', at: 9e15 },
        { title: 'B', daf: '3a', at: 400000 },
        1000
      ).title === 'B'
  );
  ok(
    'learnedList is in reading order',
    P.learnedList({ learned: { '10a': 1, '2b': 1, '2a': 1 } }).join() === '2a,2b,10a'
  );
}


{
  const a = {kind:'book',title:'Bereishit',category:'Tanach',group:'Torah',ref:'1',segment:3,at:1};
  const b = {kind:'daf',title:'Berakhot',ref:'2a',at:2};
  let history = P.addVisit(P.addVisit([],a),b);
  history = P.addVisit(history,{...a,segment:5,at:3});
  ok('history deduplicates a sefer section and keeps the newest line', history.length===2 && history[0].segment===5);
  ok('book resume links preserve category, group, chapter and line', P.visitHref(history[0])==='book.html?name=Bereishit&category=Tanach&group=Torah&ref=1&seg=5');
  ok('daf resume links retain the existing reader route', P.visitHref(b)==='gemara.html?tractate=Berakhot&daf=2a');
  ok('invalid and unsafe history data is discarded', P.cleanHistory([null,{...a,segment:-1},{...b,ref:'javascript:alert(1)'},a]).length===1);
  ok('history has a bounded size', Array.from({length:20},(_,i)=>({...a,ref:String(i+1)})).reduce(P.addVisit,[]).length===12);
}

{
  const a={kind:'daf',title:'Berakhot',ref:'2a',at:100};
  const b={kind:'book',title:'Bereishit',ref:'1',category:'Tanach',group:'',segment:1,at:200};
  const key='iyun.reading-history.v1';
  const merged=P.mergeStateValue(key,[a],[b],300);
  ok('history sync keeps both sefarim',merged.length===2 && merged[0].kind==='book');
  ok('history merge is independent of arrival order',JSON.stringify(merged)===JSON.stringify(P.mergeStateValue(key,[b],[a],300)));
  ok('history uses server merge protection',P.isMergedKey(key));
}

// the browser part needs the built library + playwright, like the smoke test
let chromium;
try {
  ({ chromium } = require('playwright'));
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'progress-'));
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
async function newPage(opts = {}) {
  const context = await browser.newContext({
    viewport: { width: 1300, height: 900 },
    serviceWorkers: 'block',
    ...opts,
  });
  const page = await context.newPage();
  // WebKit lists a fetch the page cancelled itself (the tab is hidden or closing while a save is in flight, the code catches it) as a page error, so its two wordings for that are ignored in WebKit only, any other page error still fails
  page.on('pageerror', (e) => {
    if (browser.browserType().name() === 'webkit' && /(due to access control checks\.?|^Context is stopped)$/.test(e.message)) return;
    errors.push(e.message);
  });
  // signing in with progress made as a guest asks before adding it to the account, so these tests agree
  page.on('dialog', (d) => d.accept());
  return { context, page };
}
const stored = (page, key) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);

try {
  console.log('Reader');
  {
    const { context, page } = await newPage();
    await page.clock.install();
    await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=10a');
    await page.waitForFunction(
      () => window.IYUN_READER && document.getElementById('amudChecklist').children.length > 0
    );
    const last = await stored(page, 'iyun.progress.last');
    ok(
      'opening a daf saves the resume spot',
      last?.title === 'Shabbat' && last?.daf === '10a',
      JSON.stringify(last)
    );
    ok(
      'the reader saves how many amudim the tractate has',
      (await stored(page, 'iyun.progress.shabbat'))?.total > 300
    );

    // idle: page is open but nobody touches it so nothing gets marked
    await page.clock.runFor(5 * 60 * 1000);
    ok(
      'an idle reader does not mark the amud',
      !(await stored(page, 'iyun.progress.shabbat'))?.learned?.['10a']
    );

    // reading: scroll now + then, the way a reader does
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 40);
      await page.clock.runFor(30 * 1000);
    }
    ok(
      'active reading time marks the amud as learned',
      !!(await stored(page, 'iyun.progress.shabbat'))?.learned?.['10a']
    );
    ok(
      'the learned button shows it',
      (await page.getAttribute('#learnedBtn', 'aria-pressed')) === 'true'
    );
    ok(
      'a notice says it was marked',
      /marked as learned/.test(await page.textContent('.progress-notice'))
    );

    await page.click('#learnedBtn');
    ok(
      'the learned button clears it again',
      (await page.getAttribute('#learnedBtn', 'aria-pressed')) === 'false'
    );
    ok(
      'a cleared amud is not marked again right away',
      (await page.clock.runFor(60 * 1000),
      !(await stored(page, 'iyun.progress.shabbat'))?.learned?.['10a'])
    );

    await page.keyboard.press('l');
    ok(
      'the l key marks the amud by hand',
      !!(await stored(page, 'iyun.progress.shabbat'))?.learned?.['10a']
    );

    await page.evaluate(() => document.querySelector('.amud-checklist').setAttribute('open', ''));
    await page.evaluate(() => {
      if (document.body.classList.contains('control-hidden'))
        document.getElementById('controlToggle').click();
    });
    await page.click('#ccMore > summary');
    await page.click('#progressBlock > summary');
    await page.click('#amudChecklist .amud-cell[data-amud="2a"]');
    ok(
      'the checklist marks another amud by hand',
      !!(await stored(page, 'iyun.progress.shabbat'))?.learned?.['2a']
    );
    ok(
      'the checklist cell is pressed',
      (await page.getAttribute('#amudChecklist [data-amud="2a"]', 'aria-pressed')) === 'true'
    );
    // going over an amud again
    ok(
      'the review button shows for an amud that is learned',
      !(await page.$eval('#reviewBlock', (e) => e.hidden))
    );
    ok(
      'and says nothing is owed',
      /Not gone over again yet/.test(await page.textContent('#reviewInfo')) &&
        /Only you see this/.test(await page.textContent('#reviewInfo'))
    );
    await page.click('#reviewToggle');
    const reviewed = await stored(page, 'iyun.progress.shabbat');
    ok(
      'going over it again is saved as a day and counted',
      reviewed?.reviews?.['10a']?.length === 1 &&
        /Gone over again 1 time/.test(await page.textContent('#reviewInfo')) &&
        (await page.getAttribute('#reviewToggle', 'aria-pressed')) === 'true',
      JSON.stringify(reviewed?.reviews)
    );
    await page.click('#reviewToggle');
    ok('tapping again takes it back', !(await stored(page, 'iyun.progress.shabbat'))?.reviews);
    ok(
      'the progress bar counts both',
      (await page.textContent('#progressText')).startsWith('2 of ')
    );

    // the control center is already open from above
    await page.uncheck('#autoLearn', { force: true });
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press(']');
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 40);
      await page.clock.runFor(30 * 1000);
    }
    ok(
      'with automatic marking off, reading time marks nothing',
      !(await stored(page, 'iyun.progress.shabbat'))?.learned?.['10b']
    );
    ok(
      'moving on updates the resume spot',
      (await stored(page, 'iyun.progress.last'))?.daf === '10b'
    );

    console.log('Home page and library');
    await page.goto(BASE + '/index.html');
    const card = page.locator('#resumeSlot .resume-card');
    ok('the home page offers to continue', (await card.textContent()).includes('Shabbos 10b'));
    ok(
      'the continue link opens the right daf',
      (await card.getAttribute('href')) === 'gemara.html?tractate=Shabbat&daf=10b'
    );
    await page.click('#menuToggle');
    await page.evaluate(() =>
      [...document.querySelectorAll('#libraryTabs button')]
        .find((b) => b.textContent.includes('Talmud'))
        .click()
    );
    await page.waitForSelector('.book-button .progress-mini');
    const bars = await page.$$eval('.book-button', (bs) =>
      bs
        .filter((b) => b.querySelector('.progress-mini'))
        .map((b) => b.firstChild.textContent.trim())
    );
    ok('the Talmud grid shows a bar on Shabbos only', bars.join() === 'Shabbos', bars.join());
    ok(
      'the Talmud tab has a continue link',
      (await page.textContent('#libraryBody .resume-row')).includes('Shabbos 10b')
    );
    await page.click('.library-subtabs button:text-is("Yerushalmi")');
    ok('the Yerushalmi switch has no continue link before a Yerushalmi page was opened', (await page.locator('#libraryBody .resume-row').count()) === 0);
    // a yerushalmi page opened last must not take over the bavli row
    await page.evaluate(() => {
      const key = 'iyun.reading-history.v1';
      const h = JSON.parse(localStorage.getItem(key) || '[]');
      h.unshift({ kind: 'book', title: 'Jerusalem Talmud Berakhot', ref: '1', at: Date.now() + 1000, category: 'Talmud Yerushalmi', group: 'Seder Zeraim', segment: 0 });
      localStorage.setItem(key, JSON.stringify(h));
    });
    await page.goto(BASE + '/index.html');
    await page.click('#menuToggle');
    await page.evaluate(() => [...document.querySelectorAll('#libraryTabs button')].find((b) => b.textContent.includes('Talmud')).click());
    await page.waitForSelector('#libraryBody .resume-row');
    ok('with a Yerushalmi page opened last, the Bavli switch still continues at the daf', (await page.textContent('#libraryBody .resume-row')).includes('Shabbos 10b'));
    await page.click('.library-subtabs button:text-is("Yerushalmi")');
    const yerRow = await page.locator('#libraryBody .resume-row').allTextContents();
    ok('the Yerushalmi switch continues at the Yerushalmi page', /Yerushalmi Berach/.test(yerRow.join()), JSON.stringify(yerRow));
    await page.waitForTimeout(500);
    ok('the sliding pill sits behind the active switch', await page.evaluate(() => {
      const a = document.querySelector('.library-subtabs button.active'), t = document.querySelector('.library-subtabs .thumb');
      return !!t && Math.abs(t.getBoundingClientRect().left - a.getBoundingClientRect().left) < 2 && Math.abs(t.getBoundingClientRect().width - a.getBoundingClientRect().width) < 2;
    }));
    await page.click('.library-subtabs button:text-is("Bavli")');
    // put the history back as it was for the checks below
    await page.evaluate(() => {
      const key = 'iyun.reading-history.v1';
      localStorage.setItem(key, JSON.stringify(JSON.parse(localStorage.getItem(key)).filter((r) => r.category !== 'Talmud Yerushalmi')));
    });
    await page.evaluate(() =>
      [...document.querySelectorAll('.book-button')]
        .find((b) => b.textContent.startsWith('Shabbos'))
        .click()
    );
    await page.waitForSelector('#detailProgress');
    ok(
      'the tractate page counts what is learned',
      (await page.textContent('.detail-progress-text')).startsWith('2 of ')
    );
    ok(
      'learned amudim are marked in the grid',
      (await page.$$eval('.detail-grid a.learned', (as) => as.map((a) => a.textContent))).join() ===
        '2a,10a'
    );
    await page.click('.detail-checklist');
    await page.click('.detail-grid button:text-is("3a")');
    ok(
      'checklist mode marks an amud from the library',
      !!(await stored(page, 'iyun.progress.shabbat'))?.learned?.['3a']
    );
    ok(
      'the count updates right away',
      (await page.textContent('.detail-progress-text')).startsWith('3 of ')
    );
    await page.goto(BASE + '/book.html?name=Bereishit&category=Tanach&ref=1&seg=3');
    await page.waitForFunction(() => window.IYUN_PROGRESS?.history()[0]?.kind === 'book');
    await page.goto(BASE + '/index.html');
    const bookResume = await page.getAttribute('#resumeSlot .resume-card','href');
    ok('Continue learning resumes a Chumash verse', bookResume && bookResume.includes('name=Bereishit') && bookResume.includes('seg=3'));
    ok('previous Gemara remains in recent history', (await page.textContent('.recent-row')).includes('Shabbos 10b'));
    // Shekalim is a book of the Mishnah, the Tosefta and the Yerushalmi: the home page says which one was open
    for (const c of ['Mishnah', 'Tosefta', 'Talmud%20Yerushalmi']) {
      await page.goto(BASE + '/book.html?name=Shekalim&category=' + c + '&ref=1');
      await page.waitForFunction((c) => window.IYUN_PROGRESS?.history()[0]?.category === c, decodeURIComponent(c));
    }
    await page.goto(BASE + '/index.html');
    const names = [await page.textContent('#resumeSlot .resume-card strong'), ...(await page.locator('.recent-row a').allTextContents())];
    ok('books that share a name are told apart on the home page', /^Yerushalmi Shekalim /.test(names[0]) && /^Tosefta Shekalim /.test(names[1]) && /^Mishnah Shekalim /.test(names[2]) && /^Bereishis /.test(names[3]), names.join(' | '));
    await context.close();
  }

  console.log('Sync between two devices');
  {
    const account = {
      name: 'Progress Tester',
      email: 'progress@example.com',
      password: 'correct horse battery',
    };
    // device one signs up + marks 2a
    const one = await newPage();
    await one.page.goto(BASE + '/index.html');
    await one.page.evaluate(async (a) => {
      await window.IYUN_CLOUD.ready;
      window.IYUN_PROGRESS.setLearned('Berakhot', '2a', true);
      await window.IYUN_CLOUD.signUp(a.name, a.email, a.password, true);
    }, account);
    // device two marked 5b before it ever signed in, signing in has to keep 5b + bring down 2a
    const two = await newPage();
    await two.page.goto(BASE + '/index.html');
    await two.page.evaluate(async (a) => {
      await window.IYUN_CLOUD.ready;
      window.IYUN_PROGRESS.setLearned('Berakhot', '5b', true);
      await window.IYUN_CLOUD.signIn(a.email, a.password);
    }, account);
    const onTwo = await stored(two.page, 'iyun.progress.berakhot');
    ok(
      'signing in keeps progress made before sign-in',
      !!onTwo?.learned?.['5b'],
      JSON.stringify(onTwo)
    );
    ok(
      'signing in brings down progress from the other device',
      !!onTwo?.learned?.['2a'],
      JSON.stringify(onTwo)
    );
    // device one comes back later + gets 5b
    await one.page.reload();
    await one.page.evaluate(() => window.IYUN_CLOUD.ready);
    const onOne = await stored(one.page, 'iyun.progress.berakhot');
    ok(
      'the other device gets it on its next visit',
      !!onOne?.learned?.['5b'] && !!onOne?.learned?.['2a'],
      JSON.stringify(onOne)
    );
    // while device one stays open device two marks 7a, device one picks it up on the regular sync (page isnt reloaded for it)
    await one.page.evaluate(() => (window.stillHere = true));
    await two.page.evaluate(() => window.IYUN_PROGRESS.setLearned('Berakhot', '7a', true));
    await two.page.reload();
    await two.page.evaluate(() => window.IYUN_CLOUD.ready);
    await one.page
      .waitForFunction(
        () => !!JSON.parse(localStorage.getItem('iyun.progress.berakhot') || '{}').learned?.['7a'],
        null,
        { timeout: 25000 }
      )
      .catch(() => {});
    ok(
      'an open page picks up the other device on the regular sync',
      !!(await stored(one.page, 'iyun.progress.berakhot'))?.learned?.['7a']
    );
    ok(
      'that sync does not reload the page',
      await one.page.evaluate(() => window.stillHere === true)
    );
    // a mark made while an upload is still on its way must not get lost when the answer comes back, b/c the put for 8a is held for a moment and 8b gets marked in that gap
    let release;
    const held = new Promise((r) => (release = r));
    await one.page.route('**/api/state', async (route) => {
      if (
        route.request().method() === 'PUT' &&
        route.request().postData().includes('"8a"') &&
        !route.request().postData().includes('"8b"')
      )
        await held;
      await route.continue();
    });
    await one.page.evaluate(() => {
      window.IYUN_PROGRESS.setLearned('Berakhot', '8a', true);
      window.pendingSync = window.IYUN_CLOUD.sync();
    });
    await one.page.waitForTimeout(300);
    await one.page.evaluate(() => window.IYUN_PROGRESS.setLearned('Berakhot', '8b', true));
    release();
    await one.page.evaluate(() => window.pendingSync);
    const afterReply = await stored(one.page, 'iyun.progress.berakhot');
    ok(
      'a mark made during an upload is still there after the reply',
      !!afterReply?.learned?.['8a'] && !!afterReply?.learned?.['8b'],
      JSON.stringify(afterReply?.learned)
    );
    await one.page.evaluate(() => window.IYUN_CLOUD.sync());
    const onServer = await one.page.evaluate(
      async () =>
        (await window.IYUN_CLOUD.request('state')).items.find(
          (x) => x.key === 'iyun.progress.berakhot'
        )?.value
    );
    ok(
      'and it reaches the server on the next sync',
      !!onServer?.learned?.['8b'],
      JSON.stringify(onServer?.learned)
    );
    // bookmarks: an add on one device reaches the other, and a removal sticks instead of coming back
    // Bookmark updates can reload a page to refresh its rendered bookmark list.
    // Retry only interrupted execution contexts, never assertion or application failures.
    async function stablePage(pg, fn) {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          await pg.waitForLoadState('domcontentloaded');
          await pg.waitForFunction(() => !!window.IYUN_CLOUD?.ready);
          return await pg.evaluate(fn);
        } catch (e) {
          if (!/Execution context was destroyed|Cannot find context with specified id/.test(String(e.message)) || attempt === 4) throw e;
        }
      }
    }
    const bmList = (pg) => stablePage(pg, () => localStorage.getItem('iyun.daf.bm'));
    await one.page.evaluate(() => {
      const P = window.IYUN_PROGRESS;
      localStorage.setItem('iyun.daf.bm', JSON.stringify(['11a', '12a']));
      P.noteBookmark(localStorage, 'daf', '11a', true);
      P.noteBookmark(localStorage, 'daf', '12a', true);
      return window.IYUN_CLOUD.sync();
    });
    await two.page.evaluate(() => window.IYUN_CLOUD.sync()).catch(() => {});
    await two.page
      .waitForFunction(() => (localStorage.getItem('iyun.daf.bm') || '').includes('12a'), null, {
        timeout: 20000,
      })
      .catch(() => {});
    ok(
      'a bookmark added on one device shows up on the other',
      JSON.parse((await bmList(two.page)) || '[]').join() === '11a,12a',
      await bmList(two.page)
    );
    await stablePage(one.page, async () => {
      await window.IYUN_CLOUD.ready;
      localStorage.setItem('iyun.daf.bm', JSON.stringify(['11a']));
      window.IYUN_PROGRESS.noteBookmark(localStorage, 'daf', '12a', false);
      return window.IYUN_CLOUD.sync();
    });
    await two.page.evaluate(() => window.IYUN_CLOUD.sync()).catch(() => {});
    await two.page
      .waitForFunction(() => !(localStorage.getItem('iyun.daf.bm') || '').includes('12a'), null, {
        timeout: 20000,
      })
      .catch(() => {});
    await stablePage(one.page, async () => { await window.IYUN_CLOUD.ready; return window.IYUN_CLOUD.sync(); });
    ok(
      'a bookmark removed on one device is gone on the other and does not come back',
      JSON.parse((await bmList(two.page)) || '[]').join() === '11a' &&
        JSON.parse((await bmList(one.page)) || '[]').join() === '11a',
      (await bmList(two.page)) + ' / ' + (await bmList(one.page))
    );
    await one.page.unroute('**/api/state');
    await one.context.close();
    await two.context.close();
  }
  // ml-59: continue learning offers whichever was opened last, a book or a daf
  console.log('Continue learning after a book and then a daf');
  {
    const { context, page } = await newPage();
    const bookSaved = (ref) =>
      page.waitForFunction((r) => window.IYUN_PROGRESS?.history?.()[0]?.kind === 'book' && window.IYUN_PROGRESS.history()[0].ref === r, ref, { timeout: 20000 });
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanakh&ref=44');
    await bookSaved('44');
    await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=11a');
    await page.waitForFunction(() => window.IYUN_READER && document.getElementById('amudChecklist').children.length > 0);
    await page.goto(BASE + '/index.html');
    const card = page.locator('#resumeSlot .resume-card');
    ok('the daf opened last is offered, not the book before it', (await card.getAttribute('href')) === 'gemara.html?tractate=Shabbat&daf=11a', await card.getAttribute('href'));
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanakh&ref=45');
    await bookSaved('45');
    await page.goto(BASE + '/index.html');
    ok('and a book opened after it takes its place, under its own name on the menu', (await card.getAttribute('href')) === 'book.html?name=Bereishit&category=Tanach&group=Torah&ref=45', await card.getAttribute('href'));
    await context.close();
  }
  // a book link with no category (old note links said tanach) is recorded under the title's own catalog place
  console.log('A link without a category records the right kind of book');
  {
    const { context, page } = await newPage();
    await page.goto(BASE + '/book.html?name=' + encodeURIComponent('Mishneh Torah, Repentance') + '&ref=1');
    await page.waitForFunction(() => window.IYUN_PROGRESS?.history?.()[0]?.kind === 'book', null, { timeout: 20000 });
    const h = await page.evaluate(() => window.IYUN_PROGRESS.history()[0]);
    ok('mishneh torah, repentance is recorded as halacha, not tanach', h.category === 'Halacha', h.category);
    await context.close();
  }
  ok('no script errors on any page', errors.length === 0, errors.join(' | '));
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
