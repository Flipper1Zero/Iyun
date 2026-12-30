// study sets page in a browser: import, flashcards, learn, test, match, export, phone width, run: node tests/browser/study-sets-test.mjs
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

await page.goto(base + '/sets.html');
ok('page loads with no sets', await page.locator('#ss-empty').isVisible());
// a pasted list becomes a set
await page.fill('#ss-title', 'Berachos words');
await page.fill('#ss-text', 'shema\trecite\nbracha\tblessing\nemes\ttruth\nsheker\tlie\nchesed\tkindness');
await page.click('#ss-create');
ok('set is made from pasted text', /5 cards/.test(await page.textContent('#ss-msg')), await page.textContent('#ss-msg'));
ok('set is listed', /Berachos words \(5 cards\)/.test(await page.textContent('#ss-sets')));
// a script in a term stays text
await page.fill('#ss-title', 'Odd');
await page.fill('#ss-text', '<img src=x onerror="window.__x=1">\t<b>bold</b>');
await page.click('#ss-create');
ok('markup in a term is not run', (await page.evaluate(() => window.__x)) === undefined);
// a file fills the box
await page.setInputFiles('#ss-file', { name: 'words.csv', mimeType: 'text/csv', buffer: Buffer.from('"a, b",first\nc,second\n') });
await page.waitForFunction(() => document.getElementById('ss-text').value.includes('first'));
await page.click('#ss-create');
ok('csv file imports', /2 cards/.test(await page.textContent('#ss-msg')), await page.textContent('#ss-msg'));
// open the real set
await page.click('#ss-sets button:has-text("Berachos words")');
ok('set view opens on flashcards', await page.locator('.ss-flash').isVisible());
const front = await page.textContent('.ss-flash');
await page.click('.ss-flash');
const back = await page.textContent('.ss-flash');
ok('flipping shows the other side', front !== back && /recite|blessing|truth|lie|kindness/.test(back), front + '|' + back);
await page.click('button:text-is("Next")');
ok('next moves on', /Card 2 of 5/.test(await page.textContent('#ss-stage')));
await page.click('#ss-flash-star');
await page.click('button:text-is("Starred only")');
ok('starred only shows the starred card', /Card 1 of 1/.test(await page.textContent('#ss-stage')));
// learn: answer every question right until done
await page.click('#ss-mode-learn');
const answers = { shema: 'recite', bracha: 'blessing', emes: 'truth', sheker: 'lie', chesed: 'kindness' };
for (let guard = 0; guard < 40; guard++) {
  if (/All 5 cards learned/.test(await page.textContent('#ss-stage'))) break;
  const term = (await page.textContent('.ss-prompt')).trim();
  if (await page.locator('.ss-options').count()) await page.click('.ss-options button:text-is("' + answers[term] + '")');
  else {
    await page.fill('#ss-stage input[type=text]', answers[term]);
    await page.press('#ss-stage input[type=text]', 'Enter');
  }
  await page.click('#ss-stage button:text-is("Continue")');
}
ok('learn finishes when every card is right twice', /All 5 cards learned/.test(await page.textContent('#ss-stage')), await page.textContent('#ss-stage'));
// test: wrong answers are listed
await page.click('#ss-mode-test');
await page.click('#ss-stage button:text-is("Start test")');
await page.click('#ss-stage button:text-is("Finish test")');
ok('an empty test scores zero and lists what to review', /0 of 5/.test(await page.textContent('#ss-stage')) && (await page.locator('#ss-stage li').count()) === 5, await page.textContent('#ss-stage'));
await page.click('button:text-is("Retry missed questions")');
const fields = page.locator('#ss-stage fieldset');
ok('retry asks for the five saved meanings', await fields.count() === 5 &&
  await page.locator('#ss-stage input[type=text]').count() === 5);
for (let i = 1; i < 5; i++) {
  const term = (await fields.nth(i).locator('legend').textContent()).replace(/^\d+\. /, '');
  await fields.nth(i).locator('input').fill(answers[term]);
}
await page.click('#ss-stage button:text-is("Finish test")');
await page.click('button:text-is("Retry missed questions")');
ok('only the remaining miss comes back with keyboard focus',
  await fields.count() === 1 && await page.evaluate(() => document.activeElement.closest('#ss-stage fieldset') !== null));
// match: pair every tile
await page.click('#ss-mode-match');
for (const [t, d] of Object.entries(answers)) {
  await page.click('.ss-tile:text-is("' + t + '")');
  await page.click('.ss-tile:text-is("' + d + '")');
}
ok('match finishes', /All matched/.test(await page.textContent('#ss-stage')), await page.textContent('#ss-stage'));
// edit and export
await page.click('#ss-mode-edit');
await page.fill('#ss-edit-text', 'one\tfirst\ntwo\tsecond');
await page.click('button:text-is("Save changes")');
ok('edit saves', /Saved 2 cards/.test(await page.textContent('#ss-stage')) && /2 cards/.test(await page.textContent('#ss-set-count')));
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('button:text-is("Download CSV")')]);
ok('csv downloads', /\.csv$/.test(dl.suggestedFilename()), dl.suggestedFilename());
await page.click('button:text-is("Add all to Chazarah")');
ok('cards go to Chazarah', /2 cards added to Chazarah/.test(await page.textContent('#ss-stage')), await page.textContent('#ss-stage'));
await page.goto(base + '/chazarah.html');
ok('Chazarah lists them', /first/.test(await page.textContent('#chz-cards')));
// the set survives a reload and is kept on this device only
await page.goto(base + '/sets.html');
ok('sets survive a reload', /Berachos words/.test(await page.textContent('#ss-sets')));
// phone width
ok('no sideways scroll at 375px', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
