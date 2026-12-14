// worksheet page in a browser: write questions, preview, answer key, problems, cards, print view, phone width, run: node tests/browser/worksheet-ui-test.mjs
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
await page.goto(base + '/worksheet.html');
ok('nothing made at first', /not made a worksheet/.test(await page.textContent('#ws-summary')));
await page.fill('#ws-title', 'Chapter one quiz');
await page.click('[data-add=open]');
await page.fill('[aria-label="Question 1 text"]', 'Why is the first case needed?');
await page.fill('[aria-label="Answer to question 1"]', 'To show the exception.');
await page.click('[data-add=choice]');
await page.fill('[aria-label="Question 2 text"]', 'Which is earlier?');
await page.fill('[aria-label="Option A"]', 'Dawn');
await page.fill('[aria-label="Option B"]', 'Noon');
ok(
  'a choice question without a marked answer is a problem',
  /no correct option/.test(await page.textContent('#ws-problems'))
);
await page.check('[aria-label="Option A is correct"]');
ok('marking the answer clears the problem', (await page.textContent('#ws-problems')).trim() === '');
ok(
  'the preview shows the questions',
  /Why is the first case needed/.test(await page.textContent('#ws-sheet')) &&
    (await page.$$('#ws-sheet .ws-line')).length === 3
);
ok(
  'the preview holds no answers',
  !/To show the exception/.test(await page.textContent('#ws-sheet'))
);
ok(
  'the key holds the answers',
  /To show the exception/.test(await page.textContent('#ws-key')) &&
    /A\. Dawn/.test(await page.textContent('#ws-key'))
);
await page.click('[data-add=blank]');
await page.fill('[aria-label="Question 3 text"]', 'no gap here');
ok('a blank without ___ is a problem', /needs ___/.test(await page.textContent('#ws-problems')));
await page.fill('[aria-label="Question 3 text"]', 'The ___ is read at night.');
await page.fill('[aria-label="Answer to question 3"]', 'Shema');
await page.click('#ws-form button[type=submit]');
ok('saving says so', /Saved on this device/.test(await page.textContent('#ws-msg')));
ok(
  'the worksheet is listed',
  /Chapter one quiz \(3 questions\)/.test(await page.textContent('#ws-list'))
);
await page.reload();
await page.click('#ws-list button');
ok(
  'it reloads with its questions',
  (await page.$$('#ws-questions .ws-q')).length === 3 &&
    (await page.isChecked('[aria-label="Option A is correct"]'))
);
await page.uncheck('#ws-withkey');
ok('turning the key off hides it', await page.isHidden('#ws-key'));
await page.emulateMedia({ media: 'print' });
ok(
  'in print only the preview shows',
  (await page.isHidden('#ws-form')) &&
    (await page.isVisible('#ws-sheet')) &&
    (await page.isHidden('#ws-key'))
);
await page.emulateMedia({ media: 'screen' });
await page.check('#ws-withkey');
await page.emulateMedia({ media: 'print' });
ok('in print the key is shown when it is on', await page.isVisible('#ws-key'));
await page.emulateMedia({ media: 'screen' });
await page.evaluate(() => {
  const z = window.IYUN_CHAZARAH.shared();
  z.addManual('card front', 'card back', { label: 'Berakhot 2a' });
});
await page.reload();
await page.click('#ws-new');
await page.click('#ws-fromcards');
ok(
  'cards become questions',
  /1 question added/.test(await page.textContent('#ws-msg')) &&
    (await page.$$('#ws-questions .ws-q')).length === 1,
  await page.textContent('#ws-msg')
);
ok(
  'the stored value is under the private key',
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.worksheets.v1')).length === 1)
);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
await page.click('#ws-list button');
await page.click('#ws-delete');
ok('delete removes it', /not made a worksheet/.test(await page.textContent('#ws-summary')));
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
