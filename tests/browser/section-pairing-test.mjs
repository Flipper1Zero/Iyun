// a verse missing on the hebrew side must not pull the english of every later verse up against the wrong hebrew (IY-T020). Nineteen Letters, letter 6 has no hebrew in slot 56 but has english. needs the built library (texts/)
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
const names = path.join(root, 'texts', 'names.json');
if (!fs.existsSync(names)) {
  console.log('skipped: texts/ is not built');
  process.exit(0);
}
const book = JSON.parse(fs.readFileSync(names, 'utf8')).books['Nineteen Letters'];
const rec = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'b', book + '.json'), 'utf8'));
const heSlot = rec.he[5],
  enSlot = rec.en[5];
// the premise of the test, stated so a data change shows up here instead of passing for the wrong reason
if (heSlot[55] !== '' || !enSlot[55] || !heSlot[56] || !enSlot[56]) {
  console.log('FAIL the test data changed: slot 56 of letter 6 is no longer empty in hebrew only');
  process.exit(1);
}
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  const f = clientPath(root, p === '/' ? '/index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(0, r));
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const b = await chromium.launch();
const page = await b.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://127.0.0.1:' + srv.address().port + '/book.html?name=Nineteen%20Letters&ref=6&category=Jewish%20Thought');
await page.waitForSelector('.bk-row');
const rows = await page.$$eval('.bk-row', (rs) => rs.map((r) => ({ he: (r.querySelector('.verse')?.textContent || '').replace(/^\d+/, '').trim(), en: (r.querySelector('.bk-en')?.textContent || '').trim() })));
const find = (h) => rows.find((r) => r.he.startsWith(h));
const head = (s) => s.replace(/\s+/g, ' ').slice(0, 30);
const r56 = find(heSlot[56].slice(0, 12));
ok('the verse after the gap shows its own english', r56 && r56.en.replace(/\s+/g, ' ').startsWith(head(enSlot[56])), r56 && r56.en.slice(0, 60));
const gap = rows.find((r) => r.en.replace(/\s+/g, ' ').startsWith(head(enSlot[55])));
ok('the english of the gap is kept, on a line with no hebrew', gap && gap.he === '', JSON.stringify(gap && gap.he));
const before = find(heSlot[54].slice(0, 8));
ok('the verse before the gap is unchanged', before && before.en.replace(/\s+/g, ' ').startsWith(head(enSlot[54])), before && before.en.slice(0, 40));
const last = rows[rows.length - 1];
ok('the last verse still has its own english', last.en.replace(/\s+/g, ' ').startsWith(head(enSlot[enSlot.length - 1])), last.en.slice(0, 40));
// IY-T033: a Mishnah link for Berakhot opens the Mishnah (chapter 1), not the Bavli (daf 2a)
await page.goto('http://127.0.0.1:' + srv.address().port + '/book.html?name=Berakhot&ref=1&category=Mishnah');
await page.waitForSelector('.bk-row');
ok('a Mishnah link for Berakhot opens the Mishnah, not the Bavli', /[?&]ref=1(&|$)/.test(page.url()) && /Berachos 1\b/.test(await page.title()), page.url() + ' ' + (await page.title()));
ok('no script errors', errs.length === 0, errs.join(';'));
await b.close();
srv.close();
process.exit(fail ? 1 : 0);
