// fnd-04 in the real ui: the home search box goes through the one resolver (exact, section, ambiguous, unavailable)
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
const page = await (await b.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(base + '/index.html');
await page.click('#heroSearch button');
async function go(q) {
  await page.fill('#searchInput', q);
  await page.waitForTimeout(500);
  return page.$$eval('#searchResults a[role=option]', (l) =>
    l.map((a) => ({ href: a.getAttribute('href'), text: a.textContent }))
  );
}
const note = () =>
  page.$$eval('#searchResults .site-search-wait', (l) => l.map((x) => x.textContent).join('|'));
// if-033: quote marks do not make the book list looser
{
  const books = async (q) => {
    await go(q);
    return page.$$eval('#searchResults [role=group]', (gs) =>
      gs.filter((g) => /Books/.test(g.getAttribute('aria-label') || '')).flatMap((g) => [...g.querySelectorAll('a[role=option] strong')].map((s) => s.textContent))
    );
  };
  const plain = await books('Shema'),
    quoted = await books('"Shema"');
  ok('a quoted word lists the same books as the plain word', JSON.stringify(plain) === JSON.stringify(quoted), plain.join('|') + ' vs ' + quoted.join('|'));
  ok('and the plain word finds Hilchos Krias Shema', plain.some((n) => /Krias Shema/.test(n)), plain.join('|'));
}
let r = await go('Shabbat 10a');
ok(
  'exact daf: one link to that daf',
  r.some((x) => /gemara\.html\?tractate=Shabbat&daf=10a/.test(x.href)),
  JSON.stringify(r)
);
r = await go('Berachot 2');
ok(
  'ambiguous: both the daf and the Mishnah chapter are offered',
  r.some((x) => /gemara\.html/.test(x.href)) && r.some((x) => /book\.html/.test(x.href)),
  JSON.stringify(r)
);
ok('ambiguous: says to choose', /Choose one/.test(await note()));
r = await go('Genesis 1:3');
ok(
  'verse cite goes to the book',
  r.some((x) => /book\.html\?name=Bereishit.*seg=3/.test(x.href)),
  JSON.stringify(r)
);
r = await go('Shabbat 999a');
ok(
  'out of range daf says why and offers the first daf',
  /Talmud Bavli/.test(await note()) &&
    (await page.$$eval('#searchResults a[role=option]', (l) => l.length)) >= 1,
  await note()
);
ok('no script errors', errs.length === 0, errs.join('|'));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
