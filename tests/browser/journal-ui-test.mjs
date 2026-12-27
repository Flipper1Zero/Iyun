// journal page in a browser: write, tag, search, reload, delete, phone width, run: node tests/browser/journal-ui-test.mjs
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
await page.goto(base + '/journal.html');
ok('nothing written at first', /not written anything/.test(await page.textContent('#jr-summary')));
ok('the date starts as a real date', /^\d{4}-\d{2}-\d{2}$/.test(await page.inputValue('#jr-date')));
await page.click('#jr-form button[type=submit]');
ok('an empty entry is refused', /Write something/.test(await page.textContent('#jr-msg')));
await page.fill('#jr-date', '2026-03-01');
await page.fill('#jr-place', 'Berakhot 2a');
await page.fill('#jr-text', 'The second answer was about timing.');
await page.fill('#jr-tags', 'Timing, rashi');
await page.click('#jr-form button[type=submit]');
ok('saving says so', /Saved on this device/.test(await page.textContent('#jr-msg')));
await page.click('#jr-new');
await page.fill('#jr-date', '2026-03-02');
await page.fill('#jr-text', 'A question about a stranger case.');
await page.fill('#jr-tags', 'kashya');
await page.click('#jr-form button[type=submit]');
ok('two entries counted', /^2 entries/.test(await page.textContent('#jr-summary')));
ok('newest date is first', /2026-03-02/.test(await page.textContent('#jr-list li:first-child')));
await page.reload();
ok('they survive a reload', (await page.$$('#jr-list li')).length === 2);
await page.selectOption('#jr-tag', 'rashi');
ok('the tag narrows the list', (await page.$$('#jr-list li')).length === 1);
await page.selectOption('#jr-tag', '');
await page.fill('#jr-q', 'stranger');
ok('search narrows the list', (await page.$$('#jr-list li')).length === 1);
await page.fill('#jr-q', '');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#jr-download')]);
ok('the download is a text file', dl.suggestedFilename() === 'journal.txt');
await page.click('#jr-list li:last-child button');
ok('an entry reopens with its parts', (await page.inputValue('#jr-tags')) === 'timing, rashi');
await page.click('#jr-new');
await page.fill('#jr-text', 'About the first daf');
await page.fill('#jr-ref', 'zzz not a text');
await page.click('#jr-form button[type=submit]');
ok('an unknown text is not guessed', /was not found/.test(await page.textContent('#jr-msg')));
await page.fill('#jr-ref', 'Berakhot 2a');
await page.click('#jr-form button[type=submit]');
ok('a known text is linked', /Saved on this device/.test(await page.textContent('#jr-msg')));
ok(
  'the map lists it with its count',
  /Berakhot 2a: 1 entry/.test(await page.textContent('#jr-map')),
  await page.textContent('#jr-map')
);
ok(
  'the map link opens the daf',
  /^gemara\.html\?tractate=Berakhot&daf=2a$/.test(await page.getAttribute('#jr-map a', 'href'))
);
ok(
  'the visual map draws the linked text as a node',
  (await page.locator('#jr-map-visual svg').count()) === 1 &&
    (await page.locator('#jr-map-visual .jr-map-node').count()) === 1 &&
    /Berakhot 2a/.test(await page.textContent('#jr-map-visual')) &&
    /Knowledge map: 1 text/.test(await page.getAttribute('#jr-map-visual svg', 'aria-label'))
);
ok('the list shows an open link', (await page.locator('#jr-list a').count()) === 1);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
await page.click('#jr-delete');
ok('delete removes one', /^2 entries/.test(await page.textContent('#jr-summary')));
ok(
  'the visual map hides when no linked text is left',
  await page.locator('#jr-map-visual').evaluate((n) => n.hidden) &&
    (await page.locator('#jr-map-visual svg').count()) === 0
);
ok(
  'stored under the private key',
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.journal.v1')).length === 2)
);
// Exercise the maximum-size journal without adding real personal or source data.
await page.evaluate(() => localStorage.setItem('iyun.journal.v1', JSON.stringify(Array.from({ length: 1000 }, (_, i) => ({
  id: 'large-' + i, date: '2026-04-01', text: 'synthetic', tags: ['same'],
  link: 'book.html?name=Fixture&ref=' + String(i).padStart(4, '0'), linkLabel: 'Fixture ' + i,
})))));
await page.reload();
ok('all 1000 links remain in the accessible list on mobile', await page.locator('#jr-map li a').count() === 1000);
ok('mobile visual summary is limited and transparent', await page.locator('.jr-map-node').count() === 6 && await page.locator('.jr-map-edge').count() === 8 && /6 of 1000 texts, 8 of 15 connections/.test(await page.textContent('#jr-map-visual')));
ok('mobile SVG does not make the document wider', await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
await page.setViewportSize({ width: 1280, height: 900 });
await page.waitForFunction(() => document.querySelectorAll('.jr-map-node').length === 10);
ok('wide graph is still bounded, and every link is kept', await page.locator('.jr-map-edge').count() === 18 && await page.locator('#jr-map li a').count() === 1000 && /10 of 1000 texts, 18 of 45 connections/.test(await page.textContent('#jr-map-visual')));
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
