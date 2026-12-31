// learning plans page in a browser: make a plan, see today's portion, standing from learned marks, removal, phone width, run: node tests/browser/plans-ui-test.mjs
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
await page.goto(base + '/plans.html');
ok('no plans at first', /no plans yet/.test(await page.textContent('#pl-summary')));
await page.selectOption('#pl-tractate', 'Tamid');
ok('Tamid is offered from its first page, 25b', (await page.inputValue('#pl-from')) === '25b');
await page.click('#pl-form button[type=submit]');
ok('and its plan opens there', /Today: Tamid 25b to 26a/.test(await page.textContent('#pl-list')), await page.textContent('#pl-list'));
await page.click('#pl-list li button');
await page.selectOption('#pl-tractate', 'Berakhot');
ok('another tractate is offered from 2a again', (await page.inputValue('#pl-from')) === '2a');
await page.selectOption('#pl-tractate', 'Berakhot');
await page.fill('#pl-name', 'Berakhot this winter');
await page.click('#pl-form button[type=submit]');
ok('the plan is listed', /1 plan on this device/.test(await page.textContent('#pl-summary')));
const text = await page.textContent('#pl-list');
ok('today shows a portion with a link', /Today: Berakhot 2a to 2b/.test(text), text);
ok(
  'the link opens the reader at that amud',
  (await page.getAttribute('#pl-list a', 'href')).includes('daf=2a')
);
ok('a finishing day is shown', /Planned finish: /.test(text));
ok('nothing learned yet means on time', /on time/.test(text), text);
await page.evaluate(() =>
  localStorage.setItem(
    'iyun.progress.berakhot',
    JSON.stringify({
      title: 'Berakhot',
      total: 125,
      learned: { '2a': 1, '2b': 1, '3a': 1 },
      cleared: {},
    })
  )
);
await page.reload();
ok(
  'learned marks count against the plan',
  /3 learned/.test(await page.textContent('#pl-list')),
  await page.textContent('#pl-list')
);
ok('the first unmarked amud is linked after the three learned marks',
  /first unmarked amud \(3b\)/.test(await page.textContent('#pl-list')));
await page.evaluate(() => {
  const plans = JSON.parse(localStorage.getItem('iyun.plans.v1'));
  plans[0].start = '2025-01-01';
  localStorage.setItem('iyun.plans.v1', JSON.stringify(plans));
});
await page.reload();
ok('passing the original finish does not imply completion',
  /planned finish date has passed/.test(await page.textContent('#pl-list')) &&
  /remaining work would end/.test(await page.textContent('#pl-list')));
await page.fill('#pl-from', 'nope');
await page.click('#pl-form button[type=submit]');
ok('a bad start amud is refused with a message', (await page.textContent('#pl-error')).length > 0);
ok(
  'the plan list is unchanged after a refusal',
  /1 plan on this device/.test(await page.textContent('#pl-summary'))
);
ok(
  'plans are kept in this browser only under the private key',
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.plans.v1')).length === 1)
);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
await page.click('#pl-list button');
ok('the plan is removed', /no plans yet/.test(await page.textContent('#pl-summary')));
ok('no script or console errors', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
