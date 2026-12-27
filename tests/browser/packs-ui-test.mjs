// med-06 in a real browser: save a tractate, then 'check saved copy' with missing files, damaged files, an interrupted download and no connection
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
const list = JSON.parse(fs.readFileSync(path.join(root, 'texts/packs.json'), 'utf8'));
const T = Object.entries(list.tractates)
  .filter(([k]) => k !== 'Berakhot')
  .sort((a, b) => a[1].bytes - b[1].bytes)[0][0];
const own = list.tractates[T].files[0].url;
const b = await chromium.launch();
const ctx = await b.newContext({ serviceWorkers: 'block' });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto(base + '/index.html');
await page.evaluate((t) => {
  const c = window.IYUN_PACKS.control(t);
  c.id = 'pc';
  document.body.prepend(c);
}, T);
const text = () => page.textContent('#pc .pack-status');
const note = () => page.textContent('#pc .pack-note');
const waitSaved = async () => {
  try {
    await page.waitForFunction(
      () =>
        /is saved on this device/.test(
          document.querySelector('#pc .pack-status')?.textContent || ''
        ),
      null,
      { timeout: 15000 }
    );
  } catch (e) {
    console.log('DBG', await text(), '|', await page.textContent('#pc .pack-button'));
    throw e;
  }
};
await page.waitForFunction(() => document.querySelector('#pc .pack-button')?.dataset.action, null, {
  timeout: 10000,
});
// interrupted download, one file fails the first time
let blocked = true;
await page.route(
  (u) => u.pathname.endsWith('/' + own),
  (r) => (blocked ? r.abort() : r.continue())
);
await page.click('#pc .pack-button');
await page.waitForFunction(
  () => /download stopped/.test(document.querySelector('#pc .pack-status')?.textContent || ''),
  null,
  { timeout: 30000 }
);
ok(
  'an interrupted download explains recovery and permits a retry',
  /download stopped/.test(await text()) &&
    /previous saved copy is kept when recovery succeeds/.test(await text()) &&
    await page.isEnabled('#pc .pack-button')
);
ok(
  'a failed first save leaves no committed pack or partial cache files',
  await page.evaluate(async (title) => {
    const info = await window.IYUN_PACKS.status(title);
    const cache = await caches.open('iyun-packs');
    return !info && (await cache.keys()).length === 0;
  }, T)
);
ok(
  'the check button is hidden while nothing is saved',
  !(await page.isVisible('#pc button:has-text("Check saved copy")'))
);
blocked = false;
await page.click('#pc .pack-button');
await waitSaved();
ok(
  'after retrying, the tractate is saved',
  /is saved on this device/.test(await text()) &&
    !!(await page.evaluate((title) => window.IYUN_PACKS.status(title), T))
);
ok(
  'the check button appears once saved',
  await page.isVisible('#pc button:has-text("Check saved copy")')
);
const check = async () => {
  await page.click('#pc button:has-text("Check saved copy")');
  await page.waitForFunction(
    () => {
      const n = document.querySelector('#pc .pack-note');
      return n && !n.hidden && /complete|Repaired|could not|Could not/.test(n.textContent);
    },
    null,
    { timeout: 30000 }
  );
  return note();
};
ok('an intact copy checks out', /complete and unchanged/.test(await check()));
// missing file
await page.evaluate(async (u) => {
  const c = await caches.open('iyun-packs');
  await c.delete(new URL(u, location.href).href);
}, own);
ok(
  'a file the browser evicted is found and downloaded again',
  /Repaired 1 file/.test(await check())
);
ok('the repaired copy is whole again', /complete and unchanged/.test(await check()));
// damaged file
await page.evaluate(async (u) => {
  const c = await caches.open('iyun-packs');
  await c.put(
    new URL(u, location.href).href,
    new Response('{"damaged":true}', { headers: { 'content-type': 'application/json' } })
  );
}, own);
ok('a damaged file is found and replaced', /Repaired 1 file/.test(await check()));
const body = await page.evaluate(
  async (u) =>
    (await (await caches.open('iyun-packs')).match(new URL(u, location.href).href)).text(),
  own
);
ok('the stored bytes are the real ones again', !/damaged/.test(body));
// offline: intact copy still checks; a missing file cannot be repaired and the rest is kept
await ctx.setOffline(true);
// Reload just the controller, as on a cold offline reader, to discard its
// previous in-memory pack list. This fixture blocks service workers, so the
// list cannot be returned from another cache.
await page.addScriptTag({ content: fs.readFileSync(clientPath(root, 'offline-packs.js'), 'utf8') });
await page.evaluate((t) => {
  document.getElementById('pc').remove();
  const c = window.IYUN_PACKS.control(t);
  c.id = 'pc';
  document.body.prepend(c);
}, T);
await waitSaved();
ok('a cold offline reader still exposes the saved pack controls',
  await page.isVisible('#pc button:has-text("Remove offline copy")') &&
  await page.isVisible('#pc button:has-text("Check saved copy")'));
const offlineCheck = await check();
ok('an intact copy checks out with no connection', /complete and unchanged/.test(offlineCheck));
ok('the offline result identifies the saved manifest, not the current online version',
  /stored manifest.*online version was not checked/.test(offlineCheck));
await page.evaluate(async (u) => {
  const c = await caches.open('iyun-packs');
  await c.delete(new URL(u, location.href).href);
}, own);
ok(
  'offline, a missing file is reported honestly, not as repaired',
  /could not be repaired|Could not/.test(await check())
);
const still = await page.evaluate(
  async () => (await (await caches.open('iyun-packs')).keys()).length
);
ok('offline repair failing does not delete the other saved files', still >= 1, String(still));
await ctx.setOffline(false);
ok('back online it repairs', /Repaired 1 file/.test(await check()));
// a storage failure shouldnt leave the removal button disabled
await page.evaluate(() => {
  const api = window.IYUN_PACKS;
  const remove = api.remove;
  api.remove = async () => { throw Error('test storage failure'); };
  window.restorePackRemove = () => { api.remove = remove; };
});
await page.click('#pc button:has-text("Remove offline copy")');
await page.waitForFunction(() => /Could not remove/.test(document.querySelector('#pc .pack-status').textContent));
ok('failed removal leaves the retry control enabled', await page.isEnabled('#pc .pack-button'));
await page.evaluate(() => window.restorePackRemove());
await page.click('#pc button:has-text("Remove offline copy")');
await page.waitForFunction(() => document.querySelector('#pc .pack-button').dataset.action === 'save');
ok('removal can be retried successfully', await page.isEnabled('#pc .pack-button'));
ok('no script errors', errs.length === 0, errs.join('|'));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
