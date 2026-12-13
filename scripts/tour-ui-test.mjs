// guided tour on the home page in a browser: start from the footer, steps, keyboard, pause, resume after reload, exit, no data changed, phone width, run: node scripts/tour-ui-test.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
const srv = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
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
const ctx = await b.newContext({
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
  viewport: { width: 375, height: 800 },
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on(
  'response',
  (r) => r.status() >= 400 && !/\/api\//.test(r.url()) && errs.push(r.status() + ' ' + r.url())
);
await page.goto(base + '/index.html');
await page.waitForSelector('#heroSearch');
ok('nothing opens by itself', (await page.$('.tour-card')) === null);
const before = await page.evaluate(() =>
  JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== 'iyun.tour.v1'))
);
await page.click('footer a[href="index.html?tour=home"]');
await page.waitForSelector('.tour-card');
ok(
  'the footer link opens the tour on the first step',
  /Step 1 of 4/.test(await page.textContent('.tour-count')) &&
    (await page.textContent('.tour-title')) === 'Search'
);
ok('the address is cleaned', !/tour=/.test(page.url()));
ok(
  'the card is a labelled dialog and the title has focus',
  (await page.getAttribute('.tour-card', 'role')) === 'dialog' &&
    (await page.evaluate(() => document.activeElement.id)) === 'tour-title'
);
const spot = await page.evaluate(() => {
  const s = document.querySelector('.tour-spot').getBoundingClientRect();
  const t = document.querySelector('[data-tour="search"]').getBoundingClientRect();
  return { s, t };
});
ok(
  'the spotlight sits over the real search form',
  Math.abs(spot.s.left - (spot.t.left - 8)) < 3 && Math.abs(spot.s.width - (spot.t.width + 16)) < 3
);
ok('back is off on the first step', await page.isDisabled('.tour-card button:has-text("Back")'));
await page.click('.tour-card button:has-text("Next")');
ok('next moves to Limud Yomi', (await page.textContent('.tour-title')) === 'Limud Yomi');
await page.click('.tour-card button:has-text("Skip step")');
ok('skip step moves on', (await page.textContent('.tour-title')) === 'Sefarim');
await page.click('.tour-card button:has-text("Back")');
ok('back returns', (await page.textContent('.tour-title')) === 'Limud Yomi');
await page.click('.tour-card button:has-text("Pause")');
ok(
  'pause closes the card and offers resume',
  (await page.$('.tour-card')) === null && !!(await page.$('.tour-resume'))
);
await page.reload();
await page.waitForSelector('.tour-resume');
ok('a paused tour stays paused after a reload', (await page.$('.tour-card')) === null);
await page.click('.tour-resume');
ok('resume shows the same step', (await page.textContent('.tour-title')) === 'Limud Yomi');
await page.reload();
await page.waitForSelector('.tour-card');
ok(
  'a running tour comes back after a reload',
  (await page.textContent('.tour-title')) === 'Limud Yomi'
);
await page.keyboard.press('Escape');
ok('Escape exits', (await page.$('.tour-card')) === null && (await page.$('.tour-spot')) === null);
await page.reload();
await page.waitForTimeout(700);
ok('after exit it does not come back', (await page.$('.tour-card')) === null);
await page.evaluate(() => window.IYUN_TOUR_PAGE.start('home'));
await page.click('.tour-card button:has-text("Next")');
await page.click('.tour-card button:has-text("Next")');
await page.click('.tour-card button:has-text("Next")');
ok(
  'the last step offers Finish and no Skip step',
  (await page.textContent('.tour-title')) === 'Study tools' &&
    (await page.$('.tour-card button:has-text("Skip step")')) === null
);
await page.click('.tour-card button:has-text("Finish")');
ok(
  'finishing closes the card and remembers it',
  (await page.$('.tour-card')) === null &&
    (await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.tour.v1')).completed.home)) ===
      1
);
const after = await page.evaluate(() =>
  JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== 'iyun.tour.v1'))
);
ok("the tour changed none of the learner's data", before === after, before + ' | ' + after);
await page.evaluate(() => window.IYUN_TOUR_PAGE.start('home'));
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px with the tour open', over <= 0, over + 'px');
const cardBox = await page.locator('.tour-card').boundingBox();
ok(
  'the card fits the phone screen',
  cardBox.x >= 0 && cardBox.x + cardBox.width <= 375 + 1,
  JSON.stringify(cardBox)
);
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
