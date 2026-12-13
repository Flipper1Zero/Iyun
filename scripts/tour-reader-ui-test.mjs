// guided tour of the daf reader in a browser: opened from the Control Center, every step, nothing marked or changed, desktop and phone, run: node scripts/tour-reader-ui-test.mjs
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
  viewport: { width: 1280, height: 900 },
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on(
  'response',
  (r) => r.status() >= 400 && !/\/api\//.test(r.url()) && errs.push(r.status() + ' ' + r.url())
);
const DAF = '/gemara.html?tractate=Berakhot&daf=2a';
await page.goto(base + DAF);
await page.waitForSelector('#colMain .w');
await page.waitForTimeout(500);
ok('nothing opens by itself', (await page.$('.tour-card')) === null);
await page.click('#controlToggle');
await page.click('#tourLink');
await page.waitForSelector('.tour-card');
ok(
  'the Control Center link opens the tour at the text',
  (await page.textContent('.tour-title')) === 'The text' &&
    /Step 1 of \d+/.test(await page.textContent('.tour-count'))
);
const total = Number((await page.textContent('.tour-count')).match(/of (\d+)/)[1]);
const seen = [await page.textContent('.tour-title')];
for (let i = 1; i < total; i++) {
  await page.click('.tour-card button:has-text("Next"), .tour-card button:has-text("Finish")');
  await page.waitForTimeout(150);
  const t = await page.textContent('.tour-title').catch(() => null);
  if (t) seen.push(t);
}
ok(
  'it walks through each button on the page in order, the markup button is skipped on a wide screen where it is not shown',
  seen.join('|') ===
    'The text|Go to a daf|Search|Translation|Reading mode|Learned|Interface language|Control Center',
  seen.join('|')
);
await page.click('.tour-card button:has-text("Finish")');
ok(
  'finishing remembers the chapter',
  (await page.$('.tour-card')) === null &&
    (await page.evaluate(
      () => JSON.parse(localStorage.getItem('iyun.tour.v1')).completed.gemara
    )) === 1
);
ok(
  'the tour marked nothing as learned',
  (await page.getAttribute('#learnedBtn', 'aria-pressed')) === 'false'
);
ok(
  'and opened no language menu or search',
  (await page.$('.lang-menu')) === null && (await page.$eval('#searchOverlay', (n) => n.hidden))
);
await page.evaluate(() => window.IYUN_TOUR_PAGE.start('gemara'));
await page.keyboard.press('Escape');
ok('Escape exits', (await page.$('.tour-card')) === null);
await ctx.close();
const phone = await b.newContext({
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
  viewport: { width: 375, height: 800 },
});
const p2 = await phone.newPage();
const errs2 = [];
p2.on('pageerror', (e) => errs2.push(e.message));
await p2.goto(base + DAF + '&tour=gemara');
await p2.waitForSelector('.tour-card');
const box = await p2.locator('.tour-card').boundingBox();
ok(
  'on a phone the card fits the screen',
  box.x >= 0 && box.x + box.width <= 376,
  JSON.stringify(box)
);
const titles = [];
for (let i = 0; i < 12; i++) {
  const t = await p2.textContent('.tour-title').catch(() => null);
  if (!t) break;
  titles.push(t);
  const fin = await p2.$('.tour-card button:has-text("Finish")');
  await p2.click(
    fin ? '.tour-card button:has-text("Finish")' : '.tour-card button:has-text("Next")'
  );
  await p2.waitForTimeout(150);
}
ok(
  'on a phone every step shown has a target and the tour ends cleanly',
  titles.length >= 3 && (await p2.$('.tour-card')) === null,
  titles.join('|')
);
ok('no script errors on the phone', errs2.length === 0, errs2.join(' | '));
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
