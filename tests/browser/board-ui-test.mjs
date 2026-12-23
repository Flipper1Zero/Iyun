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
const items = async () => {
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.board.v1') || 'null'));
  if (Array.isArray(s)) return s;
  if (!s || s.v !== 2) return [];
  const b = s.boards.find((x) => x.id === s.activeId);
  return b ? b.items : [];
};
await page.locator('#bd-canvas').scrollIntoViewIfNeeded();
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
await page.click('#bd-src-add');
ok(
  'a known text is pinned with a reader link',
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
  'clearing the empty board keeps the sources',
  await (async () => {
    await page.click('#bd-clear');
    return (await page.locator('#bd-srcs li').count()) === 1;
  })()
);
await page.click('#bd-srcs button');
ok(
  'remove unpins it',
  (await page.locator('#bd-srcs li').count()) === 0 &&
    (await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('iyun.board.v1'));
      return s.boards.find((b) => b.id === s.activeId).sources.length;
    })) === 0
);
// several saved boards: create, keep each drawing and source list, switch, reload, rename and delete
ok(
  'one board starts in the picker and delete is disabled',
  (await page.locator('#bd-board option').count()) === 1 &&
    (await page.textContent('#bd-board option')) === 'Board 1' &&
    (await page.locator('#bd-delete').isDisabled())
);
page.once('dialog', (d) => d.accept('Second board'));
await page.click('#bd-new');
const secondId = await page.inputValue('#bd-board');
ok(
  'a new named board is created and opened',
  (await page.locator('#bd-board option').count()) === 2 &&
    secondId !== 'board-1' &&
    /Opened Second board/.test(await page.textContent('#bd-msg')) &&
    (await items()).length === 0 &&
    !(await page.locator('#bd-delete').isDisabled())
);
await page.selectOption('#bd-tool', 'pen');
await page.locator('#bd-canvas').scrollIntoViewIfNeeded();
const box2 = await page.locator('#bd-canvas').boundingBox();
await page.mouse.move(box2.x + 30, box2.y + 30);
await page.mouse.down();
await page.mouse.move(box2.x + 100, box2.y + 60, { steps: 4 });
await page.mouse.up();
ok('drawing goes onto the active board', (await items()).length === 1);
await page.fill('#bd-src', 'Berakhot 2a');
await page.click('#bd-src-add');
ok('pinned sources belong to the active board', (await page.locator('#bd-srcs li').count()) === 1);
await page.selectOption('#bd-board', 'board-1');
ok(
  'switching boards shows the other drawing and source list',
  (await items()).length === 0 &&
    (await page.locator('#bd-srcs li').count()) === 0 &&
    (await page.inputValue('#bd-board')) === 'board-1'
);
await page.selectOption('#bd-board', secondId);
await page.reload();
ok(
  'the active board and its drawing and sources survive a reload',
  (await page.locator('#bd-board option').count()) === 2 &&
    (await page.inputValue('#bd-board')) === secondId &&
    (await items()).length === 1 &&
    (await page.locator('#bd-srcs li').count()) === 1
);
page.once('dialog', (d) => d.accept('Chazarah board'));
await page.click('#bd-rename');
ok(
  'rename changes the board name',
  (await page.locator('#bd-board option:checked').textContent()) === 'Chazarah board' &&
    /Board renamed\./.test(await page.textContent('#bd-msg'))
);
page.once('dialog', (d) => d.accept());
await page.click('#bd-delete');
ok(
  'deleting the active board returns to the first one and keeps its drawing',
  (await page.locator('#bd-board option').count()) === 1 &&
    (await page.inputValue('#bd-board')) === 'board-1' &&
    (await items()).length === 0 &&
    (await page.locator('#bd-delete').isDisabled()) &&
    /Board deleted\./.test(await page.textContent('#bd-msg'))
);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
// an older single board and its pinned sources open in the new store without loss
const ctx2 = await b.newContext({
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
  viewport: { width: 375, height: 800 },
});
const page2 = await ctx2.newPage();
const errs2 = [];
page2.on('pageerror', (e) => errs2.push(e.message));
await page2.addInitScript(() => {
  if (localStorage.getItem('iyun.test.seeded')) return;
  localStorage.setItem('iyun.test.seeded', '1');
  localStorage.setItem(
    'iyun.board.v1',
    JSON.stringify([{ type: 'label', text: 'Old board label', x: 20, y: 30, size: 36, color: '#ffffff' }])
  );
  localStorage.setItem(
    'iyun.board.sources.v1',
    JSON.stringify([{ label: 'Berakhot 2a', url: 'gemara.html?tractate=Berakhot&daf=2a' }])
  );
});
await page2.goto(base + '/board.html');
const oldFlow = await page2.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('iyun.board.v1'));
  const b = s.boards.find((x) => x.id === s.activeId);
  return {
    v: s.v,
    name: b.name,
    items: b.items.length,
    text: b.items[0] && b.items[0].text,
    sources: b.sources.length,
    oldSources: localStorage.getItem('iyun.board.sources.v1'),
  };
});
ok(
  'legacy board and sources migrate into the v2 store on first open',
  oldFlow.v === 2 && oldFlow.name === 'Board 1' && oldFlow.items === 1 &&
    oldFlow.text === 'Old board label' && oldFlow.sources === 1 && oldFlow.oldSources === null
);
ok(
  'the migrated board and source show in the page',
  (await page2.locator('#bd-board option').count()) === 1 &&
    (await page2.textContent('#bd-board option')) === 'Board 1' &&
    (await page2.locator('#bd-srcs li').count()) === 1
);
ok('migrated page has no script errors', errs2.length === 0, errs2.join(' | '));
await ctx2.close();
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
