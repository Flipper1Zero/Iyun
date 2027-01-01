// the first visit after a release: the page comes from the network, and its scripts must be of the same release, not the older ones the service worker has saved
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let release = 1;
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  if (/^\/[a-z-]+$/.test(p)) p += '.html';
  const f = clientPath(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    r.writeHead(404);
    return r.end();
  }
  let body = fs.readFileSync(f);
  // the worker itself stays the same, so the test sees the moments before the new one has installed
  if (p === '/about.html') body = body.toString().replace('<body', '<body data-release="' + release + '"');
  if (p === '/shell.js') body = body + '\nwindow.__release = ' + release + ';';
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  r.end(body);
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + srv.address().port;
let failed = 0;
const ok = (n, c, d = '') => {
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (c ? '' : ' :: ' + d));
  if (!c) failed++;
};
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const see = async () => {
    await page.goto(base + '/about');
    return page.evaluate(() => [+document.body.dataset.release, window.__release, !!navigator.serviceWorker.controller].join());
  };
  await page.goto(base + '/about');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 60000 });
  ok('the first release is saved and runs from the worker', (await see()) === '1,1,true', await see());
  release = 2;
  ok('the first visit after a release has the new page with the new script', (await see()) === '2,2,true', await see());
  ok('and the second one too', (await see()) === '2,2,true', await see());
  await ctx.setOffline(true);
  const off = await see();
  ok('offline the page and the script are of one release', off[0] === off[2], off);
} finally {
  await browser.close();
  srv.close();
}
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
