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
await page.keyboard.press('u');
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
  await bp.fill('input[placeholder="Question"]', 'Book Q');
  await bp.fill('input[placeholder="Answer"]', 'Book A');
  await bp.click('text="Add card"');
  await bp.waitForSelector('text=Saved.');
  const fronts = await bp.evaluate(() =>
    Object.values(JSON.parse(localStorage.getItem('iyun.chazarah.v1')).cards).map((c) => c.front)
  );
  ok('a book card is saved in Chazarah', fronts.includes('Book Q'), fronts.join());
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
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
