// saving a chumash or mishnah book: the library shows its size and a save button, the book opens later with no connection, a damaged copy is found and repaired, and removing one leaves the files another still needs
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
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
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
const list = JSON.parse(fs.readFileSync(path.join(root, 'texts/packs.json'), 'utf8')), names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
const titles = Object.keys(list.books);
ok('the five books of the chumash and the 63 of the mishnah can be saved', titles.length === 68 && ['Genesis', 'Deuteronomy', 'Mishnah Berakhot', 'Pirkei Avot'].every((t) => titles.includes(t)), titles.length);
ok('no commentary and no Mishnah Berurah among them', !titles.some((t) => / on |Berurah/.test(t)));
ok('every one is a book that ships', titles.every((t) => names.books[t] && list.books[t].files[0].url === 'texts/b/' + names.books[t] + '.json'));
const b = await chromium.launch();
try {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  ctx.setDefaultTimeout(15000);
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(base + '/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.evaluate(() => window.IYUN_OPEN_LIBRARY('Tanach'));
  await page.locator('#library .book-button', { hasText: /^Bereishi[ts]/ }).first().click();
  const inLibrary = await page.waitForSelector('.pack-control .pack-button', { timeout: 8000 }).then(() => true, () => false);
  ok('the library offers to save the book', inLibrary);
  const status = () => page.textContent('.pack-control .pack-status');
  await page.waitForFunction(() => document.querySelector('.pack-control .pack-button')?.dataset.action === 'save');
  ok('it says the size first', /^Save .+ to read it with no connection\. The download is [\d.]+ [KM]B/.test(await status()) && /every book/.test(await status()), await status());
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.click('.pack-control .pack-button');
  await page.waitForFunction(() => /is saved on this device/.test(document.querySelector('.pack-control .pack-status').textContent));
  // everything but the pack and the shell is dropped, so nothing opened before can stand in for it
  await page.evaluate(async () => { for (const k of await caches.keys()) if (/^texts-/.test(k)) await caches.delete(k); });
  // after a release the site's own cache is newer than the page that was saved with a book
  const older = await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) => /^shell-/.test(k)), old = await caches.open(name), all = [];
    for (const r of await old.keys()) all.push([r, await old.match(r)]);
    await caches.delete(name);
    const fresh = await caches.open(name), packs = await caches.open('iyun-packs'), at = location.origin + '/book.html';
    for (const [r, res] of all) await fresh.put(r, res);
    window.savedPage = await packs.match(at);
    await packs.put(at, new Response('<title>old page</title>', { headers: { 'content-type': 'text/html' } }));
    return !!window.savedPage && (await caches.keys()).indexOf(name) > (await caches.keys()).indexOf('iyun-packs');
  });
  ok('the saved page is the older one', older);
  await ctx.setOffline(true);
  const reader = await ctx.newPage();
  reader.on('pageerror', (e) => errs.push(e.message));
  await reader.goto(base + '/book.html?name=Bereishit&category=Tanach&group=Torah&ref=2');
  ok('the saved book opens with no connection', await reader.waitForFunction(() => /וַיְכֻלּ/.test(document.body.innerText.normalize('NFC')) || /ויכלו/.test(document.body.innerText.normalize('NFD').replace(/[\u0591-\u05c7]/g, '')), null, { timeout: 12000 }).then(() => true, () => false), (await reader.evaluate(() => document.body.innerText)).slice(0, 300));
  await reader.goto(base + '/book.html?name=Shemot&category=Tanach&group=Torah&ref=2');
  await reader.waitForTimeout(1500);
  ok('a book that was not saved does not pretend to be there', !/וילך/.test((await reader.evaluate(() => document.body.innerText)).normalize('NFD').replace(/[\u0591-\u05c7]/g, '')));
  await ctx.setOffline(false);
  await page.evaluate(async () => (await caches.open('iyun-packs')).put(location.origin + '/book.html', window.savedPage));
  const fix = await page.evaluate(async (u) => {
    const c = await caches.open('iyun-packs');
    await c.put(new URL(u, location.origin).href, new Response('broken'));
    const before = await window.IYUN_PACKS.verify('Genesis');
    await window.IYUN_PACKS.repair('Genesis');
    return { bad: before.corrupt.length, ok: (await window.IYUN_PACKS.verify('Genesis')).ok };
  }, list.books.Genesis.files[0].url);
  ok('a damaged copy is found and repaired', fix.bad === 1 && fix.ok, JSON.stringify(fix));
  const kept = await page.evaluate(async () => {
    const P = window.IYUN_PACKS, urls = async () => (await (await caches.open('iyun-packs')).keys()).map((r) => new URL(r.url).pathname);
    await P.download('Tamid');
    await P.download('Mishnah Berakhot');
    await P.remove('Genesis');
    const a = await urls(), berakhot = (await P.verify('Mishnah Berakhot')).ok;
    await P.remove('Mishnah Berakhot');
    const c = await urls(), tamid = (await P.verify('Tamid')).ok;
    await P.remove('Tamid');
    return { berakhot, tamid, bookLeft: a.includes('/book.html'), bookGone: !c.includes('/book.html'), left: await urls() };
  });
  ok('removing one book leaves the other complete', kept.berakhot && kept.bookLeft);
  ok('the last book takes the book reader with it and leaves the tractate complete', kept.bookGone && kept.tamid, JSON.stringify(kept));
  ok('and nothing is left when all are removed', kept.left.length === 0, kept.left.join(' '));
  ok('no page errors', !errs.length, errs.join(' | '));
} finally {
  await b.close();
  srv.close();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
