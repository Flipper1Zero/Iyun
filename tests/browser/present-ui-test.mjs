// presentation view in a browser: one block at a time, no teacher parts, keys, text size, projector size, run: node tests/browser/present-ui-test.mjs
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
  viewport: { width: 1920, height: 1080 },
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on(
  'response',
  (r) => r.status() >= 400 && !/\/api\//.test(r.url()) && errs.push(r.status() + ' ' + r.url())
);
await page.goto(base + '/present.html');
ok(
  'no lesson says so',
  /no lesson with a source or question/.test(await page.textContent('#pr-empty'))
);
await page.evaluate(() =>
  localStorage.setItem(
    'iyun.lessons.v1',
    JSON.stringify([
      {
        id: 'l1',
        title: 'Opening of Berakhot',
        blocks: [
          {
            type: 'source',
            title: 'First',
            text: 'Quoted lines',
            ref: 'Berakhot 2a',
            url: 'gemara.html?tractate=Berakhot&daf=2a',
            attribution: 'Edition name',
            minutes: 10,
          },
          { type: 'note', title: 'Remember', text: 'SECRET teacher note', minutes: 2 },
          {
            type: 'question',
            title: 'Why?',
            text: 'Why start with the evening?',
            answer: 'SECRET answer',
            minutes: 8,
          },
        ],
      },
    ])
  )
);
await page.reload();
await page.click('#pr-list button');
ok(
  'the stage opens with the first block only',
  (await page.isVisible('#pr-stage')) &&
    (await page.$$('#pr-blocks li')).length === 1 &&
    /Block 1 of 2/.test(await page.textContent('#pr-pos')),
  await page.textContent('#pr-pos')
);
ok(
  'the source shows its text, link and name',
  /Quoted lines/.test(await page.textContent('#pr-blocks')) &&
    (await page.getAttribute('#pr-blocks a', 'href')).includes('daf=2a') &&
    /Edition name/.test(await page.textContent('#pr-blocks'))
);
await page.keyboard.press('ArrowRight');
ok(
  'the right arrow reveals the next block',
  (await page.$$('#pr-blocks li')).length === 2 &&
    /Why start/.test(await page.textContent('#pr-blocks'))
);
ok('the next button is off at the end', await page.isDisabled('#pr-next'));
const all = await page.textContent('#pr-stage');
ok(
  'no teacher note, answer or time anywhere on the stage',
  !/SECRET/.test(all) && !/min\)/.test(all) && !/Teacher/.test(all) && !/Remember/.test(all),
  all
);
ok('the note block is not counted', /Block 2 of 2/.test(await page.textContent('#pr-pos')));
await page.keyboard.press('ArrowLeft');
ok('the left arrow goes back', (await page.$$('#pr-blocks li')).length === 1);
const before = await page.$eval('#pr-blocks', (n) => n.style.fontSize);
await page.keyboard.press('+');
const after = await page.$eval('#pr-blocks', (n) => n.style.fontSize);
ok('plus makes the text larger', parseInt(after) > parseInt(before), before + ' to ' + after);
ok(
  'the size is remembered',
  (await page.evaluate(() => localStorage.getItem('iyun.present.size'))) === '3'
);
await page.click('#pr-block-none').catch(() => {});
await page.click('#pr-blocks li');
ok(
  'a tapped block is marked',
  await page.$eval('#pr-blocks li', (n) => n.classList.contains('pr-mark'))
);
await page.click('#pr-all');
ok('show everything reveals all blocks', (await page.$$('#pr-blocks li')).length === 2);
const fits = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 1920px', fits <= 0, fits + 'px');
await page.click('#pr-exit');
ok('the list comes back', await page.isVisible('#pr-list'));
await page.goto(base + '/present.html?id=l1');
ok('a link with the lesson id opens it straight away', await page.isVisible('#pr-stage'));
await page.goto(base + '/present.html?id=missing');
ok(
  'an unknown id shows the list',
  (await page.isVisible('#pr-pick')) && (await page.isHidden('#pr-stage'))
);
ok(
  'no lesson text was changed',
  await page.evaluate(
    () => JSON.parse(localStorage.getItem('iyun.lessons.v1'))[0].blocks.length === 3
  )
);
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
