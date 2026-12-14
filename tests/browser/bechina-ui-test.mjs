// test preparation page in a browser: add a test, topics, plan, reload, delete, phone width, run: node tests/browser/bechina-ui-test.mjs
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
await page.goto(base + '/bechina.html');
ok('nothing added at first', /not added a test/.test(await page.textContent('#bc-summary')));
await page.click('#bc-form button[type=submit]');
ok('a nameless test is refused', /Write a name/.test(await page.textContent('#bc-msg')));
await page.fill('#bc-name', 'Bechina on chapter one');
await page.fill('[aria-label="Topic 1"]', 'First mishnah');
await page.click('#bc-add');
await page.fill('[aria-label="Topic 2"]', 'Second mishnah');
await page.selectOption('[aria-label="How ready topic 2 feels"]', '3');
ok(
  'the plan shows days left and readiness',
  /7 days left, 50 percent/.test(await page.textContent('#bc-plan-note')),
  await page.textContent('#bc-plan-note')
);
ok(
  'the plan has a day each, the last for a read through',
  (await page.$$('#bc-plan li')).length === 7 &&
    /read through everything/.test(await page.textContent('#bc-plan li:last-child'))
);
ok(
  'the unready topic is planned, the ready one is not',
  /First mishnah/.test(await page.textContent('#bc-plan')) &&
    !/Second mishnah/.test(await page.textContent('#bc-plan'))
);
await page.click('#bc-form button[type=submit]');
ok('saving says so', /Saved on this device/.test(await page.textContent('#bc-msg')));
await page.reload();
ok(
  'the test is listed after a reload',
  /Bechina on chapter one \(7 days\)/.test(await page.textContent('#bc-list'))
);
await page.click('#bc-list button');
ok(
  'it reopens with its topics',
  (await page.inputValue('[aria-label="Topic 2"]')) === 'Second mishnah' &&
    (await page.inputValue('[aria-label="How ready topic 2 feels"]')) === '3'
);
ok(
  'practice is not offered before there are questions',
  await page.locator('#bc-prac-start').isDisabled()
);
await page.fill('[aria-label="Question 1"]', 'What is the first law?');
await page.fill('[aria-label="Your answer to question 1"]', 'My own answer one');
await page.click('#bc-add-q');
await page.fill('[aria-label="Question 2"]', 'What is the second law?');
await page.click('#bc-form button[type=submit]');
ok(
  'practice note counts untried questions',
  /2 questions: 2 not tried/.test(await page.textContent('#bc-prac-note')),
  await page.textContent('#bc-prac-note')
);
await page.click('#bc-prac-start');
ok(
  'first question shown without its answer',
  /Question 1 of 2/.test(await page.textContent('#bc-prac-count')) &&
    (await page.locator('#bc-prac-key').isHidden())
);
await page.click('#bc-prac-show');
ok(
  'own answer shown on request',
  (await page.locator('#bc-prac-key').isVisible()) &&
    /My own answer one|You wrote no answer/.test(await page.textContent('#bc-prac-key'))
);
await page.click('#bc-prac-rate button[data-r="2"]');
await page.click('#bc-prac-show');
await page.click('#bc-prac-rate button[data-r="0"]');
ok(
  'round ends and the note counts results',
  /Round finished/.test(await page.textContent('#bc-prac-note')) &&
    /1 missed last time/.test(await page.textContent('#bc-prac-note')) &&
    /1 known/.test(await page.textContent('#bc-prac-note')),
  await page.textContent('#bc-prac-note')
);
ok(
  'results are kept in storage',
  await page.evaluate(() =>
    JSON.parse(localStorage.getItem('iyun.bechina.v1'))[0].questions.every(
      (q) => q.history.length === 1
    )
  )
);
await page.reload();
await page.click('#bc-list button');
ok('results survive a reload', /1 missed last time/.test(await page.textContent('#bc-prac-note')));
await page.click('#bc-form button[type=submit]');
ok(
  'saving the form keeps the results',
  await page.evaluate(() =>
    JSON.parse(localStorage.getItem('iyun.bechina.v1'))[0].questions.every(
      (q) => q.history.length === 1
    )
  )
);
await page.evaluate(
  () => (window.print = () => (window.__printed = document.getElementById('bc-pack').textContent))
);
await page.click('#bc-pack-print');
ok(
  'print pack holds questions and own answers',
  await page.evaluate(
    () =>
      /1\. What is the first law\?/.test(window.__printed) &&
      /My own answer one/.test(window.__printed)
  )
);
await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
ok('pack hidden again after printing', await page.locator('#bc-pack').isHidden());
await page.click('#bc-copy');
await page.waitForFunction(() =>
  /Copied|Could not copy/.test(document.getElementById('bc-msg').textContent)
);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
await page.click('#bc-delete');
ok('delete removes it', /not added a test/.test(await page.textContent('#bc-summary')));
ok(
  'stored under the private key',
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.bechina.v1')).length === 0)
);
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
