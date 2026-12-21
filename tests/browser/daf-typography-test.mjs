// what prints: the daf's main column keeps tight word spacing and the opening-word ornament stays small, run: node tests/browser/daf-typography-test.mjs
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
  const m = await page.evaluate(() => {
    const main = document.querySelector('#colMain');
    const frame = document.querySelector('#colMain .pk-frame');
    const opener = document.querySelector('#colMain .pk-opener');
    return {
      spacing: parseFloat(getComputedStyle(main).wordSpacing),
      frame: frame ? frame.getBoundingClientRect().width : null,
      opener: opener ? parseFloat(getComputedStyle(opener).fontSize) : null,
    };
  });
  ok('word spacing in the gemara column is 2px or less', m.spacing <= 2, JSON.stringify(m));
  ok('the opening-word ornament is at most 300px wide', m.frame !== null && m.frame <= 300.5, JSON.stringify(m));
  // Firefox measures the same word as 28.0032px, so there is 0.05px of room
  ok('the opening word is at most 28px', m.opener !== null && m.opener <= 28.05, JSON.stringify(m));
} finally {
  await b.close();
  srv.close();
}
process.exit(fail ? 1 : 0);
