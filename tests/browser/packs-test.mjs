// tests offline tractates, offline-packs.js in node against a small cache api written here, then a browser that saves a tractate, goes offline and opens it through the service worker, run: node tests/browser/packs-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildPackList } from '../../scripts/build/build-pack-list.mjs';
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;

import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const Packs = require(clientPath(root, 'offline-packs.js'));
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}

// just enough of CacheStorage for offline-packs.js
function fakeCaches() {
  const stores = new Map();
  const keyOf = (r) => (typeof r === 'string' ? r : r.url);
  return {
    stores,
    async keys() {
      return [...stores.keys()];
    },
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const map = stores.get(name);
      return {
        async match(r) {
          const hit = map.get(keyOf(r));
          return hit ? hit.clone() : undefined;
        },
        async put(r, res) {
          map.set(keyOf(r), new Response(await res.arrayBuffer(), { headers: res.headers }));
        },
        async delete(r) {
          return map.delete(keyOf(r));
        },
        async keys() {
          return [...map.keys()].map((url) => ({ url }));
        },
      };
    },
  };
}
const BASE = 'https://iyun.test/';
const list = {
  version: 1,
  shared: [
    { url: 'gemara.html', bytes: 10 },
    { url: 'gemara.js', bytes: 20 },
  ],
  sharedBytes: 30,
  tractates: {
    Tamid: {
      files: [{ url: 'texts/daf/tamid.json', bytes: 5000 }],
      bytes: 5000,
      annotations: 'annotations/tamid.json',
    },
    Meilah: {
      files: [{ url: 'texts/daf/meilah.json', bytes: 300 }],
      bytes: 300,
      annotations: 'annotations/meilah.json',
    },
  },
};
function fakeFetch(broken = new Set(), slow = new Map()) {
  const calls = [],
    flagged = [];
  const fetch = async (url) => {
    const rel = url.replace(BASE, '').replace(/[?&]offline-pack=1$/, '');
    calls.push(rel);
    if (rel !== url.replace(BASE, '')) flagged.push(rel);
    if (slow.has(rel)) await slow.get(rel);
    if (rel === 'texts/packs.json') return new Response(JSON.stringify(list));
    if (broken.has(rel)) return new Response('no', { status: 500 });
    const file = [...list.shared, ...Object.values(list.tractates).flatMap((t) => t.files)].find(
      (f) => f.url === rel
    );
    if (!file) return new Response('missing', { status: 404 });
    return new Response('x'.repeat(file.bytes), {
      headers: { 'content-type': 'application/json' },
    });
  };
  return { fetch, calls, flagged };
}

console.log('offline-packs.js on its own');

{
  // Simulate termination after writes but before the commit point, then open a
  // new pack manager. Recovery cannot depend on the previous JS process.
  const caches = fakeCaches(), net = fakeFetch();
  const first = Packs.makePacks({ caches, fetch: net.fetch, base: BASE });
  await first.download('Tamid');
  const cache = await caches.open(Packs.CACHE);
  const old = BASE + 'texts/daf/tamid.json', added = BASE + 'texts/daf/meilah.json';
  const withdrawn = BASE + 'annotations/tamid.json';
  const backup = url => BASE + 'pack-rollback/bytes/' + encodeURIComponent(url);
  const manifest = BASE + 'pack-rollback/manifest.json';
  await cache.put(backup(old), await cache.match(old));
  await cache.put(manifest, new Response(JSON.stringify({version:1, entries:[
    {url:old, existed:true}, {url:added, existed:false}, {url:withdrawn, existed:true}
  ]})));
  await cache.put(old, new Response('y'.repeat(5000)));
  await cache.put(added, new Response('partial'));
  await cache.put(withdrawn, new Response('withdrawn'));
  const reopened = Packs.makePacks({ caches, fetch: net.fetch, base: BASE });
  ok('reopening restores committed bytes after an interrupted save',
    !!(await reopened.status('Tamid')) && (await (await cache.match(old)).text()) === 'x'.repeat(5000));
  ok('reopening removes files added by the interrupted save', !(await cache.match(added)));
  ok('recovery does not restore a file whose backup was withdrawn', !(await cache.match(withdrawn)));
  ok('recovery removes its durable journal and backup copies',
    !(await cache.match(manifest)) && !(await cache.match(backup(old))));
  await cache.put(backup(old), new Response('orphan'));
  await reopened.status('Tamid');
  ok('an orphaned backup after commit is cleaned without changing live bytes',
    !(await cache.match(backup(old))) && (await (await cache.match(old)).text()) === 'x'.repeat(5000));
}


{
  const caches = fakeCaches();
  const net = fakeFetch();
  const packs = Packs.makePacks({ caches, fetch: net.fetch, base: BASE });
  await packs.download('Tamid');
  const cache = await caches.open(Packs.CACHE);
  await cache.put(BASE+'gemara.js',new Response('wrong'));
  ok('invalid shared bytes are counted for repair',(await packs.size('Meilah')).shared===20);
  await packs.download('Meilah');
  ok('new pack repairs invalid shared bytes',(await (await cache.match(BASE+'gemara.js')).arrayBuffer()).byteLength===20);
  const before = await (await cache.match(BASE+'texts/daf/tamid.json')).text();
  const broken = fakeFetch(new Set(['gemara.html']));
  await cache.put(BASE+'gemara.html',new Response('old'));
  const retry = Packs.makePacks({caches,fetch:async url=>{
    if(url.includes('texts/daf/tamid.json'))return new Response('y'.repeat(5000));
    return broken.fetch(url);
  },base:BASE});
  let stopped=false;
  try{await retry.download('Tamid')}catch{stopped=true}
  ok('interrupted resave restores old tractate bytes',stopped && await (await cache.match(BASE+'texts/daf/tamid.json')).text()===before);
  ok('interrupted resave retains old pack info',!!(await retry.status('Tamid')));
}

{
  ok(
    'sizes are shown in KB and MB',
    Packs.formatBytes(8622807) === '8.6 MB' && Packs.formatBytes(264199) === '264 KB'
  );
  const plan = Packs.planPack(list, 'Tamid');
  ok(
    'a plan lists the tractate files and the shared reader files',
    plan.own.length === 1 && plan.shared.length === 2 && plan.bytes === 5000
  );
  ok('there is no plan for a tractate that is not listed', Packs.planPack(list, 'Nope') === null);

  const caches = fakeCaches(),
    net = fakeFetch();
  const packs = Packs.makePacks({ caches, fetch: net.fetch, base: BASE });
  const firstSize = await packs.size('Tamid');
  ok(
    'the first size counts the shared reader files too',
    firstSize.total === 5030 && firstSize.shared === 30,
    JSON.stringify(firstSize)
  );
  // tamid was read before so a copy sits in the normal text cache
  await (await caches.open('texts-v14')).put(BASE + 'texts/daf/tamid.json', new Response('old'));
  const seen = [];
  const info = await packs.download('Tamid', (done, all) => seen.push([done, all]));
  ok(
    'every file is fetched past the service worker caches',
    net.flagged.length === net.calls.length - 1,
    net.flagged.join()
  );
  ok(
    'the copy in the text cache is dropped once the pack has it',
    caches.stores.get('texts-v14').size === 0
  );
  const secondSize = await packs.size('Meilah');
  ok(
    'after that only the tractate itself is counted',
    secondSize.total === 300 && secondSize.shared === 0,
    JSON.stringify(secondSize)
  );
  const store = caches.stores.get(Packs.CACHE);
  ok(
    'progress starts at zero and ends at the total',
    seen[0][0] === 0 && seen.at(-1)[0] === 5030 && seen.at(-1)[1] === 5030,
    JSON.stringify(seen.slice(-2))
  );
  ok(
    'progress never goes backwards',
    seen.every((p, i) => i === 0 || p[0] >= seen[i - 1][0])
  );
  ok(
    'the tractate and the reader files are saved',
    ['texts/daf/tamid.json', 'gemara.html', 'gemara.js'].every((u) => store.has(BASE + u))
  );
  ok(
    'a missing markup file is fine',
    !store.has(BASE + 'annotations/tamid.json') && info.title === 'Tamid'
  );
  ok(
    'the pack remembers what it saved',
    (await packs.status('Tamid')).files.includes('texts/daf/tamid.json')
  );
  const before = net.calls.length;
  await packs.download('Meilah');
  const fetchedForSecond = net.calls.slice(before).filter((u) => !u.startsWith('annotations/'));
  ok(
    'a second pack does not download the reader files again',
    fetchedForSecond.join() === 'texts/daf/meilah.json',
    fetchedForSecond.join()
  );
  ok(
    'both packs are listed',
    (await packs.saved())
      .map((p) => p.title)
      .sort()
      .join() === 'Meilah,Tamid'
  );

  await packs.remove('Tamid');
  ok(
    'removing a pack deletes its own files',
    !store.has(BASE + 'texts/daf/tamid.json') && !(await packs.status('Tamid'))
  );
  ok('the reader files stay while another pack needs them', store.has(BASE + 'gemara.js'));
  await packs.remove('Meilah');
  ok('removing the last pack leaves the cache empty', store.size === 0, [...store.keys()].join());
  ok('removing a pack that is not saved does nothing', (await packs.remove('Tamid')) === false);

  // removing the last saved pack while another one is still downloading must not take the shared files out from under it
  {
    let release;
    const gate = new Promise((r) => (release = r));
    const c = fakeCaches(),
      n = fakeFetch(new Set(), new Map([['texts/daf/tamid.json', gate]]));
    const pk = Packs.makePacks({ caches: c, fetch: n.fetch, base: BASE });
    await pk.download('Meilah');
    const saving = pk.download('Tamid');
    await new Promise((r) => setTimeout(r, 20));
    const removing = pk.remove('Meilah');
    release();
    await Promise.all([saving, removing]);
    const st = c.stores.get(Packs.CACHE);
    ok(
      'a removal waits for a download that is still running',
      st.has(BASE + 'gemara.js') &&
        st.has(BASE + 'texts/daf/tamid.json') &&
        !st.has(BASE + 'texts/daf/meilah.json'),
      [...st.keys()].join()
    );
    // a failed download leaves another saved pack + the shared files alone
    const failing = Packs.makePacks({
      caches: c,
      fetch: fakeFetch(new Set(['texts/daf/meilah.json'])).fetch,
      base: BASE,
    });
    await failing.download('Meilah').catch(() => {});
    ok(
      'a failed download keeps the shared files another pack uses',
      st.has(BASE + 'gemara.js') &&
        st.has(BASE + 'texts/daf/tamid.json') &&
        !!(await pk.status('Tamid'))
    );
  }

  const brokenNet = fakeFetch(new Set(['gemara.js']));
  const brokenCaches = fakeCaches();
  const brokenPacks = Packs.makePacks({ caches: brokenCaches, fetch: brokenNet.fetch, base: BASE });
  let error = null;
  await brokenPacks.download('Tamid').catch((e) => (error = e));
  ok(
    'a failed download says which file failed',
    error && /gemara\.js/.test(error.message),
    String(error)
  );
  ok(
    'a failed download keeps nothing',
    brokenCaches.stores.get(Packs.CACHE).size === 0,
    [...brokenCaches.stores.get(Packs.CACHE).keys()].join()
  );
}

console.log('Integrity: checksums, verify and repair (MED-06)');
{
  const { createHash, webcrypto } = await import('node:crypto');
  const sha = (t) => createHash('sha256').update(t).digest('hex');
  const body = { 'gemara.html': 'A'.repeat(10), 'gemara.js': 'B'.repeat(20), 'texts/daf/tamid.json': 'T'.repeat(50) };
  const mk = (extra = {}) => ({
    version: 2,
    shared: [
      { url: 'gemara.html', bytes: 10, sha256: sha(body['gemara.html']) },
      { url: 'gemara.js', bytes: 20, sha256: sha(body['gemara.js']) },
    ],
    sharedBytes: 30,
    tractates: { Tamid: { files: [{ url: 'texts/daf/tamid.json', bytes: 50, sha256: sha(body['texts/daf/tamid.json']) }], bytes: 50, annotations: 'annotations/tamid.json' } },
    ...extra,
  });
  const serve = (override = {}) => async (url) => {
    const rel = url.replace(BASE, '').replace(/[?&]offline-pack=1$/, '');
    if (rel === 'texts/packs.json') return new Response(JSON.stringify(mk()));
    if (rel in override) return new Response(override[rel], { status: 200 });
    if (rel in body) return new Response(body[rel]);
    return new Response('no', { status: 404 });
  };
  // case 1, a good download is saved and verifies clean
  let caches = fakeCaches();
  let packs = Packs.makePacks({ caches, fetch: serve(), base: BASE, crypto: webcrypto });
  await packs.download('Tamid');
  let v = await packs.verify('Tamid');
  ok('a good download verifies clean', v.saved && v.ok && !v.missing.length && !v.corrupt.length, JSON.stringify(v));
  // case 2, same size but different bytes is refused and nothing is kept
  caches = fakeCaches();
  packs = Packs.makePacks({ caches, fetch: serve({ 'texts/daf/tamid.json': 'X'.repeat(50) }), base: BASE, crypto: webcrypto });
  let err = null;
  try { await packs.download('Tamid'); } catch (e) { err = e; }
  ok('a file with the right size but the wrong bytes is rejected by its checksum', err && /checksum/.test(err.message), err && err.message);
  const left = (await caches.open(Packs.CACHE).then((c) => c.keys())).map((k) => k.url);
  ok('a rejected download leaves nothing behind', left.length === 0, left.join());
  // case 3, a truncated file is refused by size
  caches = fakeCaches();
  packs = Packs.makePacks({ caches, fetch: serve({ 'gemara.js': 'B'.repeat(7) }), base: BASE, crypto: webcrypto });
  err = null;
  try { await packs.download('Tamid'); } catch (e) { err = e; }
  ok('a truncated file is rejected by its size', err && /bytes/.test(err.message), err && err.message);
  // case 4, eviction and corruption are detected, and repair fixes exactly those files
  caches = fakeCaches();
  packs = Packs.makePacks({ caches, fetch: serve(), base: BASE, crypto: webcrypto });
  await packs.download('Tamid');
  const store = await caches.open(Packs.CACHE);
  await store.delete(BASE + 'gemara.js');
  await store.put(BASE + 'texts/daf/tamid.json', new Response('Z'.repeat(50)));
  v = await packs.verify('Tamid');
  ok('verify reports the evicted file as missing', v.missing.map((f) => f.url).join() === 'gemara.js', JSON.stringify(v.missing));
  ok('verify reports the altered file as corrupt', v.corrupt.map((f) => f.url).join() === 'texts/daf/tamid.json', JSON.stringify(v.corrupt));
  ok('verify changes nothing', (await (await store.match(BASE + 'texts/daf/tamid.json')).text()) === 'Z'.repeat(50));
  const rep = await packs.repair('Tamid');
  ok('repair downloads only the two bad files', rep.ok && rep.repaired.length === 2, JSON.stringify(rep));
  v = await packs.verify('Tamid');
  ok('after repair everything verifies', v.ok, JSON.stringify(v));
  // case 5, a failed repair keeps the old copy and reports the error
  await store.put(BASE + 'texts/daf/tamid.json', new Response('Z'.repeat(50)));
  const packs2 = Packs.makePacks({ caches, fetch: serve({ 'texts/daf/tamid.json': 'Q'.repeat(50) }), base: BASE, crypto: webcrypto });
  err = null;
  try { await packs2.repair('Tamid'); } catch (e) { err = e; }
  ok('a repair that downloads a bad file fails and keeps the previous copy', err && (await (await store.match(BASE + 'texts/daf/tamid.json')).text()) === 'Z'.repeat(50));
  // case 6, not saved
  v = await Packs.makePacks({ caches: fakeCaches(), fetch: serve(), base: BASE, crypto: webcrypto }).verify('Tamid');
  ok('verify on a tractate that was never saved says so', v.saved === false && v.ok === false);
  // case 7, a version 1 list (no checksums) still works, size only
  caches = fakeCaches();
  const net = fakeFetch();
  packs = Packs.makePacks({ caches, fetch: net.fetch, base: BASE, crypto: webcrypto });
  await packs.download('Meilah');
  ok('a version 1 list without checksums still downloads (size check only)', (await packs.verify('Meilah')).ok);
}


{
  // A newly opened offline reader cannot get texts/packs.json. Previously
  // both check and remove failed in that situation, despite a committed pack.
  const caches = fakeCaches(), net = fakeFetch();
  const online = Packs.makePacks({ caches, fetch: net.fetch, base: BASE });
  await online.download('Tamid');
  await online.download('Meilah');
  const cache = await caches.open(Packs.CACHE);
  const offline = Packs.makePacks({ caches, fetch: async () => { throw Error('offline'); }, base: BASE });
  let checked;
  try { checked = await offline.verify('Tamid'); } catch {}
  ok('cold offline verification uses the committed manifest', checked?.ok && checked.fromSavedManifest);
  await cache.delete(BASE + 'texts/daf/tamid.json');
  try { checked = await offline.verify('Tamid'); } catch {}
  ok('cold offline verification identifies an evicted file', checked?.missing?.some(f => f.url === 'texts/daf/tamid.json'));
  let refused = false;
  try { await offline.repair('Tamid'); } catch { refused = true; }
  ok('cold offline repair does not falsely claim it repaired a missing file', refused);
  let removed = false;
  try { removed = await offline.remove('Tamid'); } catch {}
  ok('removing a saved copy does not require a network list', removed && !(await offline.status('Tamid')));
  ok('offline removal preserves another pack and its shared reader files',
    !!(await cache.match(BASE + 'gemara.js')) && !!(await cache.match(BASE + 'texts/daf/meilah.json')));
  // Old shared assets from a previous release should not be left behind.
  await cache.put(BASE + 'obsolete-reader.js', new Response('old'));
  try { removed = await offline.remove('Meilah'); } catch { removed = false; }
  ok('the last offline removal also clears old shared assets', removed && !(await cache.keys()).length);
}
{
  const caches = fakeCaches(), net = fakeFetch();
  const online = Packs.makePacks({ caches, fetch: net.fetch, base: BASE });
  await online.download('Tamid');
  const cache = await caches.open(Packs.CACHE), key = BASE + 'pack-info/Tamid.json';
  const info = await (await cache.match(key)).json();
  delete info.verification; // a saved pack from an older client
  await cache.put(key, new Response(JSON.stringify(info)));
  const offline = Packs.makePacks({ caches, fetch: async () => { throw Error('offline'); }, base: BASE });
  let refused = false;
  try { await offline.verify('Tamid'); } catch { refused = true; }
  ok('legacy offline packs without a checksum snapshot do not claim verification', refused);
  let removed = false;
  try { removed = await offline.remove('Tamid'); } catch {}
  ok('legacy saved packs remain removable without the network', removed && !(await cache.keys()).length);
}
{
  const { createHash, webcrypto } = await import('node:crypto');
  const hash = body => createHash('sha256').update(body).digest('hex');
  const file = 'texts/daf/test.json';
  let current = 'old';
  let manifests = 0;
  const fetch = async url => {
    const rel = url.replace(BASE, '').replace(/[?&]offline-pack=1$/, '');
    if (rel === 'texts/packs.json') {
      manifests++;
      return new Response(JSON.stringify({version:2, shared:[], sharedBytes:0, tractates:{
        Test:{files:[{url:file,bytes:current.length,sha256:hash(current)}],bytes:current.length}
      }}));
    }
    return new Response(current);
  };
  const caches = fakeCaches(), pack = Packs.makePacks({ caches, fetch, base: BASE, crypto: webcrypto });
  await pack.size('Test'); // page loaded with the old release's list
  current = 'new'; // a new release activates before the save
  let stopped = false;
  try { await pack.download('Test'); } catch { stopped = true; }
  ok('a mid-page release change stops the mismatched download', stopped && !(await pack.status('Test')));
  let saved = false;
  try { saved = !!(await pack.download('Test')); } catch {}
  ok('retry fetches the updated manifest and saves the new release', saved && manifests >= 2);
  current = 'next';
  const next = Packs.makePacks({ caches, fetch, base: BASE, crypto: webcrypto });
  let repaired = false;
  try { repaired = (await next.repair('Test')).ok; } catch {}
  const cold = Packs.makePacks({ caches, fetch: async () => { throw Error('offline'); }, base: BASE, crypto: webcrypto });
  let checked;
  try { checked = await cold.verify('Test'); } catch {}
  ok('repair updates the stored checksum snapshot for a later offline check',
    repaired && checked?.ok && checked.fromSavedManifest);
}

console.log('The built pack list');
if (fs.existsSync(path.join(root, 'texts', 'names.json'))) {
  const built = buildPackList();
  ok('every one of the 37 tractates has a pack', Object.keys(built.tractates).length === 37);
  ok(
    'every listed file exists with the size given',
    [...built.shared, ...Object.values(built.tractates).flatMap((t) => t.files)].every(
      (f) => fs.statSync(clientPath(root, f.url)).size === f.bytes
    )
  );
  ok(
    'the reader files include the page, its scripts and the daf data',
    [
      'gemara.html',
      'gemara.js',
      'daf-loader.js',
      'daf-data.js',
      'offline-packs.js',
      'fonts/fonts.css',
    ].every((u) => built.shared.some((f) => f.url === u))
  );
  ok(
    'Shabbat is one file with its text, commentary and English',
    built.tractates.Shabbat.files.length === 1 && built.tractates.Shabbat.bytes > 5e6
  );
} else console.log('  (texts/ is not built, skipped)');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
if (!fs.existsSync(path.join(root, 'texts', 'packs.json'))) {
  console.error('texts/packs.json is missing. Run: npm run build:packs');
  process.exit(1);
}
const PORT = await freePort(),
  SITE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'packs-'));
const startServer = () =>
  spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data },
    stdio: 'ignore',
  });
const waitForServer = async () => {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(SITE + '/api/status')).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
};
let srv = startServer();
await waitForServer();
const browser = await chromium.launch();
const errors = [];
// serious and critical wcag a and aa problems inside one part of the page
const axeSrc = fs.readFileSync(path.join(root, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
async function axeProblems(page, selector) {
  if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ content: axeSrc });
  return page.evaluate(async (sel) => {
    const r = await window.axe.run(document.querySelector(sel), {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
    });
    return r.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => v.id + ': ' + v.nodes[0].target.join(' '));
  }, selector);
}
try {
  console.log('Saving a tractate and reading it offline');
  const context = await browser.newContext({
    bypassCSP: true,
    viewport: { width: 1300, height: 900 },
  });
  const page = await context.newPage();
  // webkit reports requests that failed while the connection was cut (a cancelled load, a service worker answering with a network error) as page errors, they are the expected result of going offline here
  const webkitOffline = /(due to access control checks\.?|^Context is stopped|Response served by service worker is an error|^Cannot load )/;
  page.on('pageerror', (e) => {
    if (browser.browserType().name() === 'webkit' && webkitOffline.test(e.message)) return;
    errors.push(e.message);
  });
  await page.goto(SITE + '/gemara.html?tractate=Tamid&daf=25b');
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload();
  await page.waitForSelector('#packSlot .pack-button', { state: 'attached' });
  const packList = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'packs.json'), 'utf8'));
  const firstTotal = Packs.formatBytes(packList.tractates.Tamid.bytes + packList.sharedBytes);
  await page.waitForFunction(() =>
    /download is/.test(document.querySelector('#packSlot .pack-status').textContent)
  );
  const sizeText = await page.textContent('#packSlot .pack-status');
  ok(
    'the first download size includes the reader files',
    sizeText.includes(firstTotal) && /reader files/.test(sizeText),
    sizeText + ' vs ' + firstTotal
  );
  await page.evaluate(() => {
    if (document.body.classList.contains('control-hidden'))
      document.getElementById('controlToggle').click();
  });
  ok(
    'axe finds no serious problems in the Control Center',
    (await axeProblems(page, '#controlCenter')).length === 0,
    JSON.stringify(await axeProblems(page, '#controlCenter'))
  );
  await page.click('#packSlot .pack-button');
  await page.waitForFunction(
    () => /is saved/.test(document.querySelector('#packSlot .pack-status').textContent),
    null,
    { timeout: 30000 }
  );
  ok(
    'saving finishes and says so',
    /is saved/.test(await page.textContent('#packSlot .pack-status')),
    await page.textContent('#packSlot .pack-status')
  );
  ok(
    'the button now offers to remove it',
    (await page.textContent('#packSlot .pack-button')) === 'Remove offline copy'
  );
  ok(
    'the progress bar is gone when it is done',
    await page.$eval('#packSlot .pack-bar', (n) => n.hidden)
  );
  const packNote = await page.$eval('#packSlot .pack-note', (n) => ({
    hidden: n.hidden,
    text: n.textContent,
  }));
  ok(
    'a saved copy says that a browser can clear stored files and what to do then',
    !packNote.hidden &&
      /clear saved files/.test(packNote.text) &&
      /iPhone and iPad/.test(packNote.text) &&
      /save it again/.test(packNote.text),
    JSON.stringify(packNote)
  );

  const copies = await page.evaluate(async () => {
    const found = [];
    for (const name of await caches.keys()) {
      if (name === 'iyun-packs') continue;
      for (const k of await (await caches.open(name)).keys())
        if (/texts\/daf\/tamid/.test(k.url)) found.push(name);
    }
    return found;
  });
  ok('the tractate is stored once, only in the pack', copies.length === 0, copies.join());
  // throw away every other cache so only the pack can answer
  await page.evaluate(async () => {
    for (const k of await caches.keys()) if (k !== 'iyun-packs') await caches.delete(k);
  });
  // webkit fails every navigation under setOffline (an emulation limit, not the app), so outside chromium the connection is really cut by stopping the server, which is what a reader going offline looks like to the page
  const offlineViaServer = browser.browserType().name() !== 'chromium';
  const goOffline = async () => {
    if (!offlineViaServer) return context.setOffline(true);
    srv.kill();
    await new Promise((r) => srv.once('exit', r));
  };
  const goOnline = async () => {
    if (!offlineViaServer) return context.setOffline(false);
    srv = startServer();
    await waitForServer();
  };
  await goOffline();
  await page.goto(SITE + '/gemara.html?tractate=Tamid&daf=26a');
  await page
    .waitForFunction(
      () => window.IYUN_READER || /could not/i.test(document.body.textContent),
      null,
      { timeout: 15000 }
    )
    .catch(() => {});
  const daf = await page.evaluate(() => window.IYUN_READER && window.IYUN_READER.daf().id);
  ok('offline, the saved tractate opens', /tamid/.test(daf || ''), String(daf));
  ok(
    'offline, the Gemara text is on the page',
    ((await page.textContent('#colMain')) || '').trim().length > 50
  );
  await page.goto(SITE + '/gemara.html?tractate=Meilah&daf=2a');
  await page.waitForTimeout(1500);
  ok(
    'offline, a tractate that is not saved says it could not load',
    /could not be loaded/.test(await page.textContent('#dafGrid'))
  );
  await goOnline();

  await page.goto(SITE + '/gemara.html?tractate=Tamid&daf=25b');
  await page.waitForFunction(() =>
    /is saved/.test(document.querySelector('#packSlot .pack-status')?.textContent || '')
  );
  await page.evaluate(() => {
    if (document.body.classList.contains('control-hidden'))
      document.getElementById('controlToggle').click();
  });
  await page.click('#packSlot .pack-button');
  await page.waitForFunction(
    () => document.querySelector('#packSlot .pack-button').textContent === 'Save for offline'
  );
  const left = await page.evaluate(
    async () => (await (await caches.open('iyun-packs')).keys()).length
  );
  ok('removing the pack empties its cache', left === 0, left + ' entries left');

  console.log('Library page');
  await page.goto(SITE + '/index.html');
  await page.click('#menuToggle');
  await page.locator('#libraryTabs button').filter({hasText: 'Talmud'}).click();
  await page.locator('.book-button').filter({hasText: /^Shabbos(?:\s|$)/}).click();
  const shabbatTotal = Packs.formatBytes(packList.tractates.Shabbat.bytes + packList.sharedBytes);
  await page
    .waitForFunction(
      (t) => (document.querySelector('.book-detail .pack-status')?.textContent || '').includes(t),
      shabbatTotal,
      { timeout: 15000 }
    )
    .catch(() => {});
  ok(
    'a tractate page in the library offers its pack with the full size',
    ((await page.textContent('.book-detail .pack-status').catch(() => '')) || '').includes(
      shabbatTotal
    ),
    shabbatTotal
  );
  await context.close();
  ok('no script errors', errors.length === 0, errors.join(' | '));
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
