// teaching board in a browser: draw, label, undo, reload, picture, phone width, run: node tests/browser/board-ui-test.mjs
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
  const f = clientPath(root, decodeURIComponent(q.url.split('?')[0]));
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
await page.goto(base + '/board.html');
const items = () => page.evaluate(() => JSON.parse(localStorage.getItem('iyun.board.v1') || '[]'));
const box = await page.locator('#bd-canvas').boundingBox();
ok('the board fits the phone width', box.width <= 375, box.width + '');
await page.mouse.move(box.x + 20, box.y + 20);
await page.mouse.down();
await page.mouse.move(box.x + 120, box.y + 80, { steps: 5 });
await page.mouse.up();
ok('a stroke is saved', (await items()).length === 1 && (await items())[0].type === 'stroke');
await page.selectOption('#bd-tool', 'label');
await page.mouse.click(box.x + 50, box.y + 50);
ok(
  'a label without text is refused',
  /Type the label text/.test(await page.textContent('#bd-msg'))
);
await page.fill('#bd-text', 'Why twice?');
await page.mouse.click(box.x + 50, box.y + 50);
ok('a label is saved', (await items()).length === 2 && (await items())[1].text === 'Why twice?');
await page.reload();
ok('the board survives a reload', (await items()).length === 2);
await page.click('#bd-undo');
ok('undo removes the label', (await items()).length === 1);
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bd-png')]);
ok('the picture is a png', dl.suggestedFilename() === 'board.png');
page.once('dialog', (d) => d.accept());
await page.click('#bd-clear');
ok('clear empties the board', (await items()).length === 0);
await page.fill('#bd-src', 'nonsense');
await page.click('#bd-src-add');
ok('an unknown text is not pinned', /was not found/.test(await page.textContent('#bd-src-msg')));
await page.fill('#bd-src', 'Berakhot 2a');
await page.press('#bd-src', 'Enter');
ok(
  'a known text is pinned with a reader link, with Enter',
  (await page.getAttribute('#bd-srcs a', 'href')) === 'gemara.html?tractate=Berakhot&daf=2a'
);
await page.fill('#bd-src', 'Berakhot 2a');
await page.click('#bd-src-add');
ok(
  'the same text is not pinned twice',
  /already pinned/.test(await page.textContent('#bd-src-msg')) &&
    (await page.locator('#bd-srcs li').count()) === 1
);
await page.reload();
ok('pinned sources survive a reload', (await page.locator('#bd-srcs li').count()) === 1);
ok(
  'clearing the board keeps the sources',
  await (async () => {
    page.once('dialog', (d) => d.accept());
    await page.click('#bd-clear');
    return (await page.locator('#bd-srcs li').count()) === 1;
  })()
);
// more boards
{
  page.removeAllListeners('dialog'); // an empty board is cleared without a question, so the answer above is still waiting
  const answer = (v) => page.once('dialog', (d) => d.accept(v));
  const at = async () => { const r = await page.locator('#bd-canvas').boundingBox(); await page.mouse.move(r.x + 30, r.y + 30); await page.mouse.down(); await page.mouse.move(r.x + 90, r.y + 60); await page.mouse.up(); };
  await page.selectOption('#bd-tool', 'pen');
  const first = (await items()).length;
  answer('Second');
  await page.click('#bd-new');
  ok('a new board opens empty', (await page.locator('#bd-srcs li').count()) === 0 && (await page.$eval('#bd-board', (s) => s.selectedOptions[0].textContent)) === 'Second');
  await at();
  const more = () => page.evaluate(() => JSON.parse(localStorage.getItem('iyun.boards.v1')).boards);
  ok('a stroke goes to the open board only', (await more())[0].items.length === 1 && (await items()).length === first);
  await page.reload();
  ok('the open board is open after a reload', (await page.$eval('#bd-board', (s) => s.selectedOptions[0].textContent)) === 'Second');
  const gone = await ctx.newPage();
  await gone.goto(base + '/board.html');
  await gone.selectOption('#bd-board', { label: 'Second' });
  gone.once('dialog', (d) => d.accept());
  await gone.click('#bd-delete');
  ok('a board deleted in another tab is said here', await page.waitForFunction(() => /deleted in another tab/.test(document.getElementById('bd-msg').textContent), null, { timeout: 5000 }).then(() => true, () => false));
  await gone.close();
  ok('the first board still has its sources, and cannot be deleted alone', (await page.locator('#bd-srcs li').count()) === 1 && (await page.isDisabled('#bd-delete')) && (await items()).length === first);
  await page.evaluate(() => { const m = JSON.parse(localStorage.getItem('iyun.boards.v1')); m.boards.push({ id: 'blong', name: 'A very long name for a board that a teacher could type '.slice(0, 60), items: [], sources: [] }); localStorage.setItem('iyun.boards.v1', JSON.stringify(m)); });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.reload();
  ok('a long name does not widen the page on a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1280, height: 720 });
  // the board follows the theme, and what was drawn stays readable on it
  const look = (t) => page.evaluate(async (t) => {
    document.body.dataset.theme = t;
    await new Promise((r) => setTimeout(r, 50));
    return [[...document.getElementById('bd-canvas').getContext('2d').getImageData(1270, 710, 1, 1).data].slice(0, 3).join(), document.querySelector('#bd-color option').textContent].join(' ');
  }, t);
  ok('the board is white in the light themes and dark in the dark ones', (await look('light')) === '255,255,255 Black' && (await look('sepia')) === '255,255,255 Black' && (await look('blue')) === '11,20,72 White' && (await look('night')) === '11,20,72 White');
}
// two tabs with the same board
{
  const other = await ctx.newPage();
  await other.goto(base + '/board.html');
  const draw = async (p, x) => {
    await p.bringToFront();
    await p.evaluate(() => scrollTo(0, 0));
    const r = await p.locator('#bd-canvas').boundingBox();
    await p.mouse.move(r.x + x, r.y + 20);
    await p.mouse.down();
    await p.mouse.move(r.x + x + 40, r.y + 60);
    await p.mouse.up();
  };
  await draw(page, 30);
  await draw(other, 150);
  ok('a stroke in a second tab does not remove the first', (await items()).length === 2, String((await items()).length));
  await other.fill('#bd-src', 'Shabbat 2a');
  await other.click('#bd-src-add');
  await page.bringToFront();
  ok('a text pinned in the other tab shows here', await page.waitForFunction(() => document.querySelectorAll('#bd-srcs li').length === 2, null, { timeout: 5000 }).then(() => true, () => false));
  await page.click('#bd-srcs li:nth-child(2) button');
  await page.click('#bd-undo');
  ok('undo takes back the last stroke on the board, from either tab', (await items()).length === 1);
  // a board that cannot be stored is kept on the page
  await page.evaluate(() => { window.keepSet = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); }; });
  await draw(page, 200);
  await draw(page, 240);
  ok('a stroke that cannot be saved is said', /too large/.test(await page.textContent('#bd-msg')));
  await page.evaluate(() => { Storage.prototype.setItem = window.keepSet; });
  await draw(other, 20);
  await draw(page, 260);
  ok('and is saved with the next one that can be, next to what the other tab drew', (await items()).length === 5, String((await items()).length));
  await other.close();
}
await page.click('#bd-srcs button');
ok(
  'remove unpins it',
  (await page.locator('#bd-srcs li').count()) === 0 &&
    (await page.evaluate(
      () => JSON.parse(localStorage.getItem('iyun.board.sources.v1')).length
    )) === 0
);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
