// a reader opened for the first time with no connection: the shell saved on the first visit to any page has to carry every script the reader loads later, and when a file is still missing the reader says it is offline instead of naming a script, run: node tests/browser/offline-cold-open-test.mjs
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
const b = await chromium.launch();
try {
  // 1: visit a page that is not the reader, go offline, open the reader
  const ctx = await b.newContext();
  const page = await ctx.newPage();
  const errs = [];
  // WebKit reports a sub-resource the offline reader never saved (a font, an annotation file) as a page error, its two wordings are ignored there and only there, every other page error still fails the test
  const webkitLoadMiss = /^(Response served by service worker is an error|Cannot load |Returned response is null)/;
  page.on('pageerror', (e) => {
    if (b.browserType().name() === 'webkit' && webkitLoadMiss.test(e.message)) return;
    errs.push(e.message);
  });
  await page.goto(base + '/index.html');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const need = ['daf-palette.js', 'annotation-data.js', 'argument-cues.js', 'daf-data.js'];
  let saved = [];
  for (let i = 0; i < 60; i++) {
    saved = await page.evaluate(async (names) => {
      const out = [];
      for (const n of names) if (await caches.match('/' + n)) out.push(n);
      return out;
    }, need);
    if (saved.length === need.length) break;
    await page.waitForTimeout(500);
  }
  ok('the first visit saves the reader scripts', saved.length === need.length, JSON.stringify(saved));
  // WebKit's setOffline emulation fails every navigation with an internal error, even one the service worker would answer, so there the server is really taken down instead (the same thing the reader sees offline, and it is the stricter test in every engine)
  const port = srv.address().port;
  if (b.browserType().name() === 'webkit') {
    srv.closeAllConnections();
    await new Promise((r) => srv.close(r));
  } else await ctx.setOffline(true);
  await page.goto(base + '/gemara.html?tractate=Berakhot&daf=2a');
  const opened = await page.waitForSelector('#colMain .w', { timeout: 20000 }).then(() => true, () => false);
  ok('the reader opens offline on a first visit', opened);
  ok('an old address goes to the short one, offline too', page.url() === base + '/gemara?tractate=Berakhot&daf=2a', page.url());
  await page.reload();
  ok('the short address opens offline again', await page.waitForSelector('#colMain .w', { timeout: 20000 }).then(() => true, () => false));
  const text = await page.evaluate(() => document.body.innerText);
  const tab = await ctx.newPage();
  await tab.goto(base + '/notes.html?x=1#sheet');
  ok('an old link keeps its query and its place on the page', tab.url() === base + '/notes?x=1#sheet', tab.url());
  await tab.close();
  ok('no script name in an error message', !/Could not load/.test(text), text.slice(0, 200));
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
  if (!srv.listening) await new Promise((r) => srv.listen(port, r));
  // 2: a script that is still missing while offline gets an honest message
  const ctx2 = await b.newContext({ serviceWorkers: 'block' });
  const p2 = await ctx2.newPage();
  await p2.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));
  await p2.route('**/daf-data.js', (r) => r.abort());
  await p2.goto(base + '/gemara.html?tractate=Berakhot&daf=2a');
  await p2.waitForFunction(() => /offline/i.test(document.getElementById('dafGrid')?.innerText || ''), null, { timeout: 20000 }).catch(() => {});
  const msg = await p2.evaluate(() => document.getElementById('dafGrid')?.innerText || '');
  ok('a missing script offline says the reader is not saved yet', /offline/i.test(msg) && /not been saved/.test(msg) && !/daf-data/.test(msg), msg);
  await ctx2.close();
} finally {
  await b.close();
  srv.close();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
