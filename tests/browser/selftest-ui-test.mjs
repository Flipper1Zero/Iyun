// test yourself page in a browser: set up, ask, mark, result, the review schedule is left alone, phone width, run: node tests/browser/selftest-ui-test.mjs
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
await page.goto(base + '/selftest.html');
ok(
  'no cards says so and cannot start',
  /no cards to test/.test(await page.textContent('#st-pool')) &&
    (await page.isDisabled('#st-start'))
);
await page.evaluate(() => {
  const z = window.IYUN_CHAZARAH.shared();
  for (let i = 1; i <= 4; i++)
    z.addManual('front ' + i, 'back ' + i, {
      label: 'Berakhot 2a',
      url: 'gemara.html?tractate=Berakhot&daf=2a',
    });
});
const before = await page.evaluate(() =>
  JSON.stringify(Object.values(window.IYUN_CHAZARAH.shared().load().cards).map((c) => c.sched))
);
await page.reload();
ok(
  'cards are counted',
  /4 cards can be tested/.test(await page.textContent('#st-pool')),
  await page.textContent('#st-pool')
);
await page.selectOption('#st-count', '5');
await page.click('#st-start');
ok(
  'the front is shown and the answer is hidden',
  /front \d/.test(await page.textContent('#st-front')) && (await page.isHidden('#st-back'))
);
await page.click('#st-show');
ok(
  'the answer and the two marks appear',
  (await page.isVisible('#st-back')) &&
    (await page.isVisible('#st-known')) &&
    (await page.isVisible('#st-missed'))
);
await page.click('#st-known');
for (let i = 0; i < 3; i++) {
  await page.click('#st-show');
  await page.click('#st-missed');
}
ok(
  'the result counts the marks',
  /You knew 1 of 4 cards/.test(await page.textContent('#st-score')),
  await page.textContent('#st-score')
);
ok(
  'missed cards are listed with a link to their place',
  (await page.$$('#st-miss li')).length === 3 &&
    (await page.getAttribute('#st-miss a', 'href')).includes('daf=2a')
);
const after = await page.evaluate(() =>
  JSON.stringify(Object.values(window.IYUN_CHAZARAH.shared().load().cards).map((c) => c.sched))
);
ok('the review schedule is untouched', before === after);
ok(
  'the run is stored under the private key',
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.tests.v1')).length === 1)
);
await page.click('#st-again');
ok(
  'earlier tests show a result',
  /1 of 4 known/.test(await page.textContent('#st-hist')) ||
    /known/.test(await page.textContent('#st-hist'))
);
ok(
  'practising what was missed is offered',
  (await page.isVisible('#st-weak')) && /\(3\)/.test(await page.textContent('#st-weak')),
  await page.textContent('#st-weak')
);
await page.click('#st-weak');
ok(
  'that test asks only the missed cards',
  /1 of 3/.test(await page.textContent('#st-n')),
  await page.textContent('#st-n')
);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
await page.reload();
await page.click('#st-clear');
ok('earlier tests can be cleared', /No tests yet/.test(await page.textContent('#st-hist')));
// The setup panel retains its previous notice while hidden during a new test.
// Wait for the visible setup state and cleared question, not just its old notice.
const waitForCardInvalidation = () => page.waitForFunction(() => {
  const setup = document.getElementById('st-setup');
  const run = document.getElementById('st-run');
  return !setup.hidden && run.hidden &&
    /Your cards changed/.test(document.getElementById('st-pool').textContent) &&
    document.getElementById('st-front').textContent === '' &&
    document.getElementById('st-back').textContent === '';
});
// The open test must follow a second tab's saved cards, not keep deleted or changed questions.
const other = await ctx.newPage();
await other.goto(base + '/selftest.html');
await other.evaluate(() => window.IYUN_CHAZARAH.shared().addManual('fifth front', 'fifth back'));
await page.waitForFunction(() => /5 cards can be tested/.test(document.getElementById('st-pool').textContent));
ok('setup follows a new card saved in another tab', await page.isEnabled('#st-start'));
await page.click('#st-start');
const first = await page.textContent('#st-front');
await other.evaluate((front) => {
  const z = window.IYUN_CHAZARAH.shared();
  const card = Object.values(z.load().cards).find(c => c.front === front);
  z.remove(card.id);
}, first);
await waitForCardInvalidation();
ok('deleting a question aborts the stale test and clears its text',
  await page.isHidden('#st-run') && await page.textContent('#st-front') === '' &&
  await page.textContent('#st-back') === '' &&
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.tests.v1')).length === 0));
await page.click('#st-start');
const edited = await page.textContent('#st-front');
ok('a new test starts after the deleted question', await page.isVisible('#st-run') && !!edited);
await other.evaluate((front) => {
  const z = window.IYUN_CHAZARAH.shared();
  const card = Object.values(z.load().cards).find(c => c.front === front);
  z.edit(card.id, 'updated question', 'updated answer');
}, edited);
await waitForCardInvalidation();
ok('editing a selected question invalidates its earlier wording',
  await page.isVisible('#st-setup') && await page.isHidden('#st-run') &&
  await page.textContent('#st-front') === '' && await page.textContent('#st-back') === '' &&
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.tests.v1')).length === 0));
await other.close();
// A quota error must not strand the learner on the last question.
await page.evaluate(() => {
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function(k, v) {
    if (k === 'iyun.tests.v1') throw new Error('simulated quota');
    return original.call(this, k, v);
  };
});
await page.click('#st-start');
let sawEditedQuestion = false;
for (let i = 0; i < 4; i++) {
  const front = await page.textContent('#st-front');
  await page.click('#st-show');
  if (front === 'updated question' && await page.textContent('#st-back') === 'updated answer')
    sawEditedQuestion = true;
  await page.click('#st-known');
}
ok('the next test contains the new question and answer', sawEditedQuestion);
ok('a failed history write still shows a score and a clear save warning',
  /You knew 4 of 4 cards.*could not be saved/.test(await page.textContent('#st-score')));
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
