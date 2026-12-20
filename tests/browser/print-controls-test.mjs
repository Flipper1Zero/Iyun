// what prints: the floating buttons of the reader must not appear on paper, run: node tests/browser/print-controls-test.mjs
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
  const page = await b.newPage({ viewport: { width: 1100, height: 1400 } });
  await page.goto(base + '/gemara.html?tractate=Berakhot&daf=2a');
  await page.waitForSelector('#colMain .w', { timeout: 20000 });
  const onScreen = await page.evaluate(() => {
    const e = document.getElementById('fabAnnotate');
    return !!e && getComputedStyle(e).display !== 'none';
  });
  ok('the annotate button shows on screen', onScreen);
  await page.emulateMedia({ media: 'print' });
  const floating = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('body *').forEach((e) => {
      const cs = getComputedStyle(e);
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') return;
      const r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) out.push((e.id || e.className || e.tagName) + '');
    });
    return out;
  });
  ok('nothing floats over the page in print', floating.length === 0, JSON.stringify(floating));
} finally {
  await b.close();
  srv.close();
}
process.exit(fail ? 1 : 0);
