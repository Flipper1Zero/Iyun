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
await page.click('#bd-srcs button');
ok(
  'remove unpins it',
  (await page.locator('#bd-srcs li').count()) === 0 &&
    (await page.evaluate(
      () => JSON.parse(localStorage.getItem('iyun.board.sources.v1')).length
    )) === 0
);

/* Stale writes must not overwrite legacy data or pretend a failed write
   succeeded. Storage fixtures are synthetic and stay within this context. */
const otherPage = await ctx.newPage();
otherPage.on('pageerror', (e) => errs.push(e.message));
await otherPage.goto(base + '/board.html');
const firstBox = await page.locator('#bd-canvas').boundingBox();
await page.mouse.move(firstBox.x + 20, firstBox.y + 20);
await page.mouse.down();
await page.mouse.move(firstBox.x + 50, firstBox.y + 50);
await otherPage.evaluate(() => {
  const B = window.IYUN_BOARD;
  const shot = B.snapshot(localStorage, B.KEY);
  if (B.saveIfCurrent(localStorage, B.KEY, shot, B.add(shot.items, { type:'label', text:'Other tab', x:50, y:50 })) !== 'saved') throw Error('could not save fixture');
});
await page.waitForFunction(() => /changed in another tab/.test(document.getElementById('bd-msg').textContent));
await page.mouse.up();
ok('a stale gesture cannot overwrite another tabs drawing', (await items()).length === 1 && (await items())[0].text === 'Other tab');
await otherPage.fill('#bd-src', 'Berakhot 2a');
await otherPage.click('#bd-src-add');
await page.waitForFunction(() => document.querySelectorAll('#bd-srcs li').length === 1);
ok('another tabs pinned source is shown without reloading', (await page.getAttribute('#bd-srcs a', 'href')) === 'gemara.html?tractate=Berakhot&daf=2a');
await page.evaluate(() => {
  const original = Storage.prototype.setItem;
  window.__restoreBoardStorage = () => { Storage.prototype.setItem = original; };
  Storage.prototype.setItem = function (key, value) {
    if (key === 'iyun.board.v1') throw Error('synthetic quota');
    return original.call(this, key, value);
  };
});
await page.selectOption('#bd-tool', 'label');
await page.fill('#bd-text', 'Must not be saved');
const quotaBox = await page.locator('#bd-canvas').boundingBox();
await page.mouse.click(quotaBox.x + 50, quotaBox.y + 50);
ok('a quota failure preserves the board and says the label was not saved',
  /could not be saved/.test(await page.textContent('#bd-msg')) && (await items()).length === 1);
await page.evaluate(() => window.__restoreBoardStorage());
const incompatible = '{"version":2,"boards":[{"name":"Secondary"}]}';
await page.evaluate((v) => localStorage.setItem('iyun.board.v1', v), incompatible);
await page.reload();
await page.selectOption('#bd-tool', 'label');
await page.fill('#bd-text', 'Do not overwrite');
const reloadBox = await page.locator('#bd-canvas').boundingBox();
await page.mouse.click(reloadBox.x + 50, reloadBox.y + 50);
ok('unrecognised saved board remains byte-for-byte unchanged on label attempt',
  /unreadable/.test(await page.textContent('#bd-msg')) &&
    (await page.evaluate(() => localStorage.getItem('iyun.board.v1'))) === incompatible);
await otherPage.close();

const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
