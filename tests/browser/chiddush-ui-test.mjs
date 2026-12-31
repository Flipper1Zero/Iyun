// chiddush builder page in a browser: write, link a place, save, reload, copy, delete, phone width, run: node tests/browser/chiddush-ui-test.mjs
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
  const f = clientPath(root, decodeURIComponent(q.url.split('?')[0]));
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
const ctx = await b.newContext({
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
  viewport: { width: 375, height: 800 },
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on(
  'response',
  (r) => r.status() >= 400 && !/\/api\//.test(r.url()) && errs.push(r.status() + ' ' + r.url())
);
await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
await page.goto(base + '/chiddush.html');
ok('nothing written at first', /not written anything/.test(await page.textContent('#cd-summary')));
await page.fill('#cd-title', 'Why two verses');
await page.fill('#cd-place', 'Berakhot 2a');
ok(
  'an exact place is linked',
  /Matches Berakhot 2a/.test(await page.textContent('#cd-place-note')) &&
    (await page.getAttribute('#cd-place-note a', 'href')).includes('daf=2a'),
  await page.textContent('#cd-place-note')
);
ok('only a canonical daf goes to the private chart, without draft text',
  await page.getAttribute('#cd-place-note a[href^="flowchart"]', 'href') ===
    'flowchart.html?ref=daf%3ABerakhot%3A2a');
await page.fill('#cd-place', 'qwertyuiop');
await page.waitForFunction(() => /not linked/.test(document.getElementById('cd-place-note').textContent));
ok(
  'an unknown place is not linked',
  (await page.$('#cd-place-note a')) === null &&
    /not linked/.test(await page.textContent('#cd-place-note')) &&
    /No matching text/.test(await page.textContent('#cd-place-note')),
  await page.textContent('#cd-place-note')
);
// A slow verification must not attach its link to a newer entry or field value.
await page.evaluate(() => {
  const R = window.IYUN_REF;
  const original = R.verify;
  R.verify = () => new Promise(resolve => { window.finishPlaceCheck = resolve; });
  window.restorePlaceCheck = () => { R.verify = original; };
});
await page.fill('#cd-place', 'qwertyuiop');
await page.fill('#cd-place', 'Berakhot 2a');
await page.evaluate(() => {
  window.finishPlaceCheck({status:'exact', candidates:[{ref:'Stale reference',url:'book.html?name=Wrong'}]});
  window.restorePlaceCheck();
});
ok('a stale verification cannot overwrite the current link',
  /Matches Berakhot 2a/.test(await page.textContent('#cd-place-note')) &&
  (await page.getAttribute('#cd-place-note a', 'href')).includes('daf=2a'));

await page.fill('#cd-place', 'Berakhot 2a');
await page.fill('#cd-question', 'Why does it ask twice?');
await page.fill('[aria-label="Answer 1"]', 'A different case');
await page.fill('[aria-label="Source of answer 1"]', 'Rashi');
await page.click('#cd-add');
ok('a second answer row appears', (await page.$$('#cd-answers .cd-answer')).length === 2);
await page.fill('#cd-idea', 'Maybe the second is about time.');
await page.click('#cd-form button[type=submit]');
ok('saving says so', /Saved on this device/.test(await page.textContent('#cd-msg')));
ok(
  'the entry is listed as a draft',
  /Why two verses \(draft\)/.test(await page.textContent('#cd-list'))
);
await page.reload();
await page.click('#cd-list button');
ok(
  'it reloads with its parts',
  (await page.inputValue('#cd-idea')).includes('time') &&
    (await page.inputValue('[aria-label="Source of answer 1"]')) === 'Rashi'
);
ok(
  'the link is rebuilt on reload',
  /Matches Berakhot 2a/.test(await page.textContent('#cd-place-note'))
);
await page.click('#cd-sheet');
ok('explicit export copies the writing as notes without publishing',
  /Nothing was published/.test(await page.textContent('#cd-msg')) &&
  await page.evaluate(()=>JSON.parse(localStorage.getItem('iyun.sheet.draft')).some(b=>b.type==='note' && b.text.includes('Maybe the second is about time.'))));
await page.click('#cd-sheet');
ok('repeat export does not duplicate the draft', /already in the source sheet draft/.test(await page.textContent('#cd-msg')));
await page.click('#cd-copy');
await page
  .waitForFunction(() =>
    /Copied|Could not copy/.test(document.getElementById('cd-msg').textContent)
  )
  .catch(() => {});
ok(
  'copy says it worked or that it could not',
  /Copied|Could not copy/.test(await page.textContent('#cd-msg'))
);
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#cd-download')]);
ok('the download is a text file', dl.suggestedFilename() === 'chiddush.txt');
await page.click('#cd-new');
await page.click('#cd-form button[type=submit]');
ok('an empty entry is refused', /Write a title/.test(await page.textContent('#cd-msg')));
ok(
  'stored under the private key',
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.chiddush.v1')).length === 1)
);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
await page.click('#cd-list button');
await page.click('#cd-delete');
ok('delete removes it', /not written anything/.test(await page.textContent('#cd-summary')));
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
