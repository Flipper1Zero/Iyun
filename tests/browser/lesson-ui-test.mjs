// shiur builder page in a browser: blocks, reorder by keyboard, linked source, student copy leaks nothing, print view, copy, phone width, run: node tests/browser/lesson-ui-test.mjs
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
await page.goto(base + '/lesson.html');
ok('nothing planned at first', /not planned a lesson/.test(await page.textContent('#ls-summary')));
await page.fill('#ls-title', 'Opening of Berakhot');
await page.click('[data-add=source]');
await page.fill('[aria-label="Block 1 reference"]', 'Berakhot 2a');
ok(
  'an exact reference is linked',
  /Matches Berakhot 2a/.test(await page.textContent('#ls-blocks')) &&
    (await page.getAttribute('#ls-blocks a', 'href')).includes('daf=2a')
);
await page.fill('[aria-label="Block 1 text"]', 'Quoted lines');
ok(
  'quoted text with no source name is a problem',
  /names no source/.test(await page.textContent('#ls-problems'))
);
await page.fill('[aria-label="Block 1 source name"]', 'Edition name');
await page.fill('[aria-label="Block 1 minutes"]', '10');
await page.click('[data-add=note]');
await page.fill('[aria-label="Block 2 text"]', 'SECRET teacher note');
await page.fill('[aria-label="Block 2 minutes"]', '2');
await page.click('[data-add=question]');
await page.fill('[aria-label="Block 3 text"]', 'Why start with the evening?');
await page.fill('[aria-label="Block 3 answer"]', 'SECRET answer');
await page.fill('[aria-label="Block 3 minutes"]', '8');
ok(
  'the planned time adds up',
  /Planned time: 20 minutes/.test(await page.textContent('#ls-total')),
  await page.textContent('#ls-total')
);
ok(
  'the student copy shows source and question',
  /Quoted lines/.test(await page.textContent('#ls-preview')) &&
    /Why start/.test(await page.textContent('#ls-preview'))
);
const stu = await page.textContent('#ls-preview');
ok(
  'the student copy leaks no note, answer or time',
  !/SECRET/.test(stu) && !/min\)/.test(stu) && !/Teacher view/.test(stu),
  stu
);
await page.check('#ls-view-teacher');
const tea = await page.textContent('#ls-preview');
ok(
  'the teacher view shows note, answer and time',
  /SECRET teacher note/.test(tea) && /SECRET answer/.test(tea) && /\(10 min\)/.test(tea)
);
await page.check('#ls-view-student');
await page.focus('[aria-label="Move down block 1"]');
await page.keyboard.press('Enter');
ok(
  'a block moves down with the keyboard',
  /Note for me/.test(await page.textContent('#ls-blocks .ls-block:first-child legend')),
  await page.textContent('#ls-blocks .ls-block:first-child legend')
);
await page.click('#ls-form button[type=submit]');
ok('saving says so', /Saved on this device/.test(await page.textContent('#ls-msg')));
await page.click('#ls-copy-lesson');
ok(
  'a copy is made and listed',
  /2 lessons/.test(await page.textContent('#ls-summary')) &&
    /Copy of Opening/.test(await page.textContent('#ls-list')),
  await page.textContent('#ls-summary')
);
await page.emulateMedia({ media: 'print' });
ok(
  'in print only the preview shows, as the student copy',
  (await page.isHidden('#ls-form')) &&
    (await page.isVisible('#ls-preview')) &&
    !/SECRET/.test(await page.textContent('#ls-preview'))
);
await page.emulateMedia({ media: 'screen' });
ok(
  'stored under the private key',
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.lessons.v1')).length === 2)
);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
await page.click('#ls-delete');
await page.reload();
await page.click('#ls-list button');
await page.click('#ls-delete');
ok('delete removes them', /not planned a lesson/.test(await page.textContent('#ls-summary')));
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
