// welcome screen in a browser: shown once per account, skip, Escape, start the tour with choices, the next chapter offer, no tool locked, phone width, run: node scripts/welcome-ui-test.mjs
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
await page.waitForTimeout(500);
ok('a signed out visitor sees no welcome', (await page.$('dialog.welcome')) === null);
const open1 = await page.evaluate(() =>
  window.IYUN_WELCOME_PAGE.maybeOpen({ user: { id: 'u1', name: 'Test Person' } })
);
await page.waitForSelector('dialog.welcome[open]');
ok(
  'a first sign in shows it',
  open1 === true && (await page.textContent('#wl-title')) === 'Welcome to Iyun'
);
const box = await page.locator('dialog.welcome').boundingBox();
ok(
  'the welcome fits a phone screen',
  box.x >= 0 && box.x + box.width <= 376 && box.y >= 0,
  JSON.stringify(box)
);
ok('skip is on the welcome itself', !!(await page.$('dialog.welcome button:has-text("Skip")')));
await page.keyboard.press('Escape');
ok('Escape skips it', (await page.$('dialog.welcome')) === null);
ok(
  'skipping counts as seen',
  (await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.welcome.v1')).u1.seen)) === true
);
ok(
  'it does not come back for the same account',
  (await page.evaluate(() => window.IYUN_WELCOME_PAGE.maybeOpen({ user: { id: 'u1' } }))) === false
);
ok(
  'another account sees it',
  (await page.evaluate(() => window.IYUN_WELCOME_PAGE.maybeOpen({ user: { id: 'u2' } }))) === true
);
await page.waitForSelector('dialog.welcome[open]');
await page.check('input[name=intent][value=rebbe]');
await page.check('input[name=intent][value=bechina]');
await page.check('input[name=length][value=full]');
await page.click('dialog.welcome button:has-text("Start the tour")');
await page.waitForSelector('.tour-card');
const rec = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.welcome.v1')).u2);
ok(
  'the choices are kept and the home tour starts',
  rec.intents.join() === 'rebbe,bechina' &&
    rec.length === 'full' &&
    (await page.textContent('.tour-title')) === 'Search'
);
for (let i = 0; i < 3; i++) await page.click('.tour-card button:has-text("Next")');
await page.click('.tour-card button:has-text("Finish")');
await page.waitForSelector('.wl-next');
ok(
  'after the home chapter the reader tour is offered',
  (await page.getAttribute('.wl-next a', 'href')) === 'gemara.html?tour=gemara'
);
await page.click('.wl-next button:has-text("Not now")');
ok('not now closes the offer', (await page.$('.wl-next')) === null);
await page.evaluate(() => window.IYUN_WELCOME_PAGE.open('u3'));
await page.click('dialog.welcome button:has-text("Skip")');
await page.evaluate(() => window.IYUN_TOUR_PAGE.start('home'));
for (let i = 0; i < 3; i++) await page.click('.tour-card button:has-text("Next")');
await page.click('.tour-card button:has-text("Finish")');
await page.waitForTimeout(200);
ok('a quick tour offers nothing after the home chapter', (await page.$('.wl-next')) === null);
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
