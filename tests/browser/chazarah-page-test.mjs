// browser test of chazarah.html, add a card, review with keyboard, undo, phone width, no overflow
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { createRequire } from 'node:module';
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const f = clientPath(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(0, r));
const base = 'http://127.0.0.1:' + srv.address().port;
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 700 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(base + '/chazarah.html');
await page.waitForTimeout(600);
ok('page loads without script errors', errs.length === 0, errs.join('|'));
ok('FSRS global present', await page.evaluate(() => typeof window.FSRS === 'object'));
ok(
  'no horizontal overflow at 375px',
  await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
);
const body0 = await page.evaluate(() => document.body.innerText);
ok('shows heading', /Chazarah/i.test(body0));
await page.fill('#chz-q', 'שלום');
await page.fill('#chz-a', 'peace');
await page.click('#chz-save');
const st = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.chazarah.v1') || '{}'));
ok(
  'saving a card stores it under iyun.chazarah.v1',
  (st.cards && Object.keys(st.cards).length === 1) ||
    (Array.isArray(st.cards) && st.cards.length === 1),
  JSON.stringify(st).slice(0, 150)
);
ok(
  'summary mentions 1 due/new card',
  /1/.test(await page.textContent('#chz-summary')),
  await page.textContent('#chz-summary')
);
await page.click('#chz-start');
ok(
  'review card appears with the front shown and back hidden',
  (await page.isVisible('#chz-front')) &&
    /שלום/.test(await page.textContent('#chz-front')) &&
    !(await page.isVisible('#chz-back'))
);
await page.keyboard.press('Space');
ok(
  'Space reveals the answer',
  (await page.isVisible('#chz-back')) && /peace/.test(await page.textContent('#chz-back'))
);
await page.keyboard.press('3');
const st2 = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.chazarah.v1')));
ok('grading logs a review', (st2.log || []).length === 1, JSON.stringify(st2.log));
await page.click('#chz-history summary');
// details dispatches toggle in a later task, wait for the rows before checking the actual rating and storage
await page.waitForFunction(() => document.querySelectorAll('#chz-days li').length === 7);
ok('review history shows the rating without the answer or an extra write',
  /1 review · Again 0 · Hard 0 · Good 1/.test(await page.textContent('#chz-days')) &&
  !/peace/.test(await page.textContent('#chz-days')) &&
  (await page.evaluate(() => localStorage.getItem('iyun.chazarah.v1'))) === JSON.stringify(st2));
await page.focus('#chz-start');
await page.keyboard.press('u');
ok('undo updates history while it is open', !/1 review/.test(await page.textContent('#chz-days')));
const st3 = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.chazarah.v1')));
ok('U undoes it', (st3.log || []).length === 0);
ok(
  'still no overflow after use',
  await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
);
ok('no script errors during use', errs.length === 0, errs.join('|'));
// the book reader's touchquiz tool saves into chazarah and brings its old cards in
const bp = await ctx.newPage();
const berrs = [];
bp.on('pageerror', (e) => berrs.push(e.message));
await bp.addInitScript(() => {
  if (!localStorage.getItem('iyun.book.Bereishit.1.touchquiz') && !sessionStorage.seeded) {
    sessionStorage.seeded = '1';
    localStorage.setItem(
      'iyun.book.Bereishit.1.touchquiz',
      JSON.stringify([{ q: 'Old Q', a: 'Old A' }])
    );
  }
});
await bp.goto(base + '/book.html?name=Bereishit&category=Tanach&ref=1');
await bp.waitForTimeout(1500);
ok('book reader does not initialize FSRS', await bp.evaluate(() => typeof window.FSRS === 'undefined'));
await bp.click('#appsToggle').catch(() => {});
await bp.click('[data-workspace-tool="touchquiz"]').catch(() => {});
await bp.waitForSelector('text=Review in Chazarah', { timeout: 8000 }).catch(() => {});
const hasTool = await bp.isVisible('text=Review in Chazarah');
ok('the book reader card tool opens and uses Chazarah', hasTool);
if (hasTool) {
  await bp.evaluate(() => window.IYUN_BOOK.goSegment(1, false));
  await bp.getByRole('button', { name: 'Attach current line' }).click();
  await bp.evaluate(() => window.IYUN_BOOK.goSegment(2, false));
  await bp.fill('input[placeholder="Question"]', 'Book Q');
  const beforeBrowse = bp.url();
  await bp.locator('#readerMenuToggle').press('Enter');
  await bp.waitForSelector('#library:not([hidden]) #libraryTabs .active');
  await bp.keyboard.press('Escape');
  await bp.waitForURL(beforeBrowse);
  await bp.waitForTimeout(1500);
  if (!(await bp.isVisible('input[placeholder="Question"]'))) {
    await bp.click('#appsToggle');
    await bp.click('[data-workspace-tool="touchquiz"]');
  }
  ok('browsing the library does not lose the unfinished card or its line',
    bp.url() === beforeBrowse && await bp.inputValue('input[placeholder="Question"]') === 'Book Q' &&
    await bp.isVisible('text=Remove line link'));
  ok('the card of another account is not shown on this tab', await bp.evaluate(() => {
    const field = document.createElement('input');
    sessionStorage.setItem('iyun.draft.probe', JSON.stringify({ owner: 'someone-else', text: ['private'] }));
    window.IYUN_SHELL.draft('probe', [field]);
    return field.value === '' && sessionStorage.getItem('iyun.draft.probe') === null;
  }));
  await bp.fill('input[placeholder="Answer"]', 'Book A');
  await bp.click('text="Add card"');
  await bp.waitForSelector('text=Saved.');
  const fronts = await bp.evaluate(() =>
    Object.values(JSON.parse(localStorage.getItem('iyun.chazarah.v1')).cards).map((c) => c.front)
  );
  ok('a book card is saved in Chazarah', fronts.includes('Book Q'), fronts.join());
  const linked = await bp.evaluate(() => {
    const card = Object.values(JSON.parse(localStorage.getItem('iyun.chazarah.v1')).cards)
      .find((c) => c.front === 'Book Q');
    return window.IYUN_CHAZARAH.bookLink(card?.source);
  });
  ok('moving after attachment keeps the original line', /&ref=1&seg=2$/.test(linked), linked);
  if (linked) {
    const reread = await ctx.newPage();
    await reread.goto(base + '/' + linked);
    await reread.waitForFunction(() => window.IYUN_BOOK?.picked);
    ok('the saved link restores the selected reader line',
      await reread.evaluate(() => window.IYUN_BOOK.active === 1));
    await reread.close();
  }
  ok('the old book card was brought in', fronts.includes('Old Q'), fronts.join());
  ok(
    'nothing new is written to the old book key',
    !(await bp.evaluate(() => localStorage.getItem('iyun.book.Bereishit.1.touchquiz'))).includes(
      'Book Q'
    )
  );
}
ok('no script errors in the book reader', berrs.length === 0, berrs.join('|'));
const dp = await ctx.newPage();
const derrs = [];
dp.on('pageerror', (e) => derrs.push(e.message));
await dp.goto(base + '/gemara.html?tractate=Berakhot&daf=2a');
await dp.waitForFunction(() => window.IYUN_CHAZARAH?.shared);
ok('Gemara reader does not initialize FSRS', await dp.evaluate(() => typeof window.FSRS === 'undefined'));
ok('Gemara reader can still create a card', await dp.evaluate(() => {
  const z = window.IYUN_CHAZARAH.shared();
  const card = z.addManual('Daf Q', 'Daf A', { ref: 'Berakhot 2a' }).card;
  return !!z.load().cards[card.id];
}));
ok('no script errors in the Gemara reader', derrs.length === 0, derrs.join('|'));
await page.reload();
await page.waitForFunction(() => window.IYUN_CHAZARAH?.shared && window.FSRS);
ok('review page uses the full scheduler for cards created in readers', await page.evaluate(() => {
  const z = window.IYUN_CHAZARAH.shared();
  return z.scheduler === 'fsrs' && Object.values(z.load().cards).some(c => c.front === 'Daf Q');
}));
// a card deleted in one tab or during a review must not stay on screen anywhere (IY-T053)
{
  const A = await ctx.newPage();
  const B = await ctx.newPage();
  await A.goto(base + '/chazarah.html');
  await B.goto(base + '/chazarah.html');
  await A.waitForFunction(() => window.IYUN_CHAZARAH?.shared && window.FSRS);
  await B.waitForFunction(() => window.IYUN_CHAZARAH?.shared && window.FSRS);
  await A.evaluate(() => {
    const z = window.IYUN_CHAZARAH.shared();
    for (const n of ['gone-1', 'keep-2', 'keep-3']) z.addManual(n, 'a-' + n, {});
  });
  await A.reload();
  await B.reload();
  await A.waitForFunction(() => window.IYUN_CHAZARAH?.shared && window.FSRS);
  await B.waitForFunction(() => window.IYUN_CHAZARAH?.shared && window.FSRS);
  const listed = (pg, t) => pg.evaluate((t) => [...document.querySelectorAll('#chz-cards li')].some((li) => li.textContent.includes(t)), t);
  ok('both tabs list the cards', (await listed(A, 'gone-1')) && (await listed(B, 'gone-1')));
  await A.click('#chz-cards li:has-text("gone-1") button');
  await A.waitForTimeout(300);
  ok('the tab that deleted it no longer lists it', !(await listed(A, 'gone-1')));
  await B.waitForTimeout(600);
  ok('another open tab drops the deleted card from its list without a reload', !(await listed(B, 'gone-1')));
  // a review already under way: delete a card that is still waiting in the queue
  await B.evaluate(() => { document.getElementById('chz-length').value = '0'; });
  await B.click('#chz-start');
  await B.waitForTimeout(200);
  const queued = await B.evaluate(() => document.getElementById('chz-front').textContent);
  const other = queued !== 'keep-3' ? 'keep-3' : null;
  if (other) {
    await A.evaluate(() => {
      const z = window.IYUN_CHAZARAH.shared();
      const c = Object.values(z.load().cards).find((x) => x.front === 'keep-3');
      z.remove(c.id);
      window.__removedFront = c.front;
    });
    const removed = await A.evaluate(() => window.__removedFront);
    await B.waitForTimeout(600);
    const seen = [];
    for (let i = 0; i < 30; i++) {
      const vis = await B.evaluate(() => !document.getElementById('chz-card').hidden && document.getElementById('chz-front').textContent);
      if (!vis) break;
      seen.push(vis);
      await B.keyboard.press('Space').catch(() => {});
      await B.evaluate(() => { const bt = [...document.querySelectorAll('#chz-actions button')]; (bt.find((x) => /Show answer/.test(x.textContent)) || bt[0]).click(); });
      await B.evaluate(() => { const bt = [...document.querySelectorAll('#chz-actions button')].find((x) => /Good/.test(x.textContent)); if (bt) bt.click(); });
      await B.waitForTimeout(150);
    }
    ok('a card deleted mid-review is not shown later in that review', !seen.includes(removed), 'saw ' + seen.join(',') + ' removed ' + removed);
  }
  await A.close();
  await B.close();
}
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
