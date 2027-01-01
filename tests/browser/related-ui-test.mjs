// res-01 in the book reader: the related sources tool, with a shard built from the hand-written fixture and served only inside the test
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
const R = createRequire(import.meta.url)(clientPath(root, 'related.js'));
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
const slug = names.books.Genesis;
const built = R.buildEdges(
  R.parseCsv(fs.readFileSync(path.join(root, 'scripts/fixtures/links-sample.csv'), 'utf8')),
  { has: (b) => !!names.books[b] || b === 'Rashi on Genesis' }
);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]);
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
const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1100, height: 800 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
let mode = 'data';
await page.route('**/texts/related/' + slug + '.json', (r) =>
  mode === 'data'
    ? r.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ book: 'Genesis', sections: built.shards.Genesis }),
      })
    : mode === 'none'
      ? r.fulfill({ status: 404, body: '' })
      : r.abort()
);
async function open(ref) {
  await page.goto(base + '/book.html?name=Bereishit&category=Tanach&ref=' + ref);
  await page.waitForTimeout(1200);
  await page.click('#appsToggle');
  await page.click('[data-workspace-tool="related"]');
  await page.waitForFunction(
    () => !/Loading/.test(document.querySelector('#toolBody')?.textContent || 'Loading'),
    null,
    { timeout: 8000 }
  );
  return page.textContent('#toolBody');
}
let t = await open('1');
ok(
  'groups appear with their type names',
  /Commentary/.test(t) && /Quotation/.test(t),
  t.slice(0, 200)
);
ok(
  'provenance is stated and says the links are not reviewed',
  /Sefaria links dataset/.test(t) && /not reviewed by Iyun/.test(t)
);
const nested = page.locator('#toolBody li').filter({ hasText: 'Rashi on Genesis 1:1:1' });
ok('an unsupported nested target stays unlinked without a claim about availability',
  /exact location not checked/.test(await nested.textContent()) &&
  !await nested.locator('a, button').count());
const psalm = page.locator('#toolBody li').filter({ hasText: 'Psalms 33:6' });
ok('an unchecked location does not start as a link', !await psalm.locator('a').count());
await psalm.getByRole('button', { name: 'Check edition for Psalms 33:6' }).click();
await psalm.locator('a').waitFor({ timeout: 12000 });
const resolved = new URL(await psalm.locator('a').getAttribute('href'), base);
ok('the link opens the supplied place and distinguishes evidence from interpretation',
  /^\/book(\.html)?$/.test(resolved.pathname) && resolved.searchParams.get('ref') === '33' &&
  resolved.searchParams.get('seg') === '6' && /Hebrew edition/.test(await psalm.textContent()) &&
  /not rabbi-reviewed/.test(await psalm.textContent()));
const links = await page.$$eval('#toolBody a', (l) =>
  l.map((a) => a.textContent + ' -> ' + a.getAttribute('href'))
);
console.log('links:', links.join(' ; '));
ok(
  'a target the resolver finds exactly becomes a link, the rest stay plain text',
  links.every((x) => /\.html/.test(x)) &&
    (await page.$$eval('#toolBody li', (l) => l.length)) > links.length
);
const opts = await page.$$eval('#toolBody select option', (l) => l.map((o) => o.textContent));
ok('the type filter lists the groups', opts.length >= 3 && opts[0] === 'All types', opts.join('|'));
await page.selectOption('#toolBody select', { label: opts.find((o) => /^Commentary/.test(o)) });
const only = await page.textContent('#toolBody');
ok(
  'filtering to one type hides the others',
  /Rashi on Genesis/.test(only) && !/Psalms 33:6/.test(only)
);
mode = 'none';
t = await open('2');
ok(
  'a book with no data says so plainly',
  /No related-source data is available/.test(t),
  t.slice(0, 160)
);
mode = 'abort';
t = await open('3');
ok(
  'when the data cannot be fetched (offline) it says how to get it',
  /could not be loaded/.test(t),
  t.slice(0, 160)
);
ok('no script errors', errs.length === 0, errs.join('|'));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
