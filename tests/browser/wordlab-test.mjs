// lrn-02 word lab page in a browser: seeded words, search and filters, edits that leave the dictionary text alone, cards forward and both ways, shared state with chazarah, common words, phone width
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
const b = await chromium.launch();
const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 375, height: 800 } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
const seed = [
  {
    id: 'w1',
    form: 'דינא',
    head: 'דין',
    def: 'judgment',
    sense: 'a',
    exact: true,
    source: { url: 'gemara.html?tractate=Berakhot&daf=2a', label: 'Berakhot 2a' },
    note: '',
    at: 3,
  },
  {
    id: 'w2',
    form: 'דינא',
    head: 'דין',
    def: 'a law case',
    sense: 'b',
    exact: true,
    source: null,
    note: 'see Bava Kamma',
    at: 2,
  },
  {
    id: 'w3',
    form: 'ובדינא',
    head: 'דין',
    def: 'maybe judgment',
    sense: 'c',
    exact: false,
    source: { url: 'https://evil.example/x.html', label: 'x' },
    note: '',
    at: 1,
  },
];
await page.addInitScript((s) => {
  if (!sessionStorage.s) {
    sessionStorage.s = 1;
    localStorage.setItem('iyun.words.v1', JSON.stringify(s));
  }
}, seed);
await page.goto(base + '/wordlab.html');
await page.waitForTimeout(500);
ok('passage analysis starts closed and related forms start off',
  !await page.isVisible('#wl-passage') && !await page.isChecked('#wl-related'));
await page.click('#wl-context summary');
await page.fill('#wl-passage', '📚 ' + seed[0].form + ' ' + seed[0].form);
const savedBefore = await page.evaluate(() => localStorage.getItem('iyun.words.v1'));
await page.click('#wl-analyze');
ok('a repeated word shows both saved senses without picking one',
  /2 occurrences/.test(await page.textContent('#wl-occurrences')) &&
  /judgment/.test(await page.textContent('#wl-occurrences')) &&
  /a law case/.test(await page.textContent('#wl-occurrences')));
await page.locator('#wl-occurrences button').first().click();
ok('the original occurrence is selected and nothing was saved',
  await page.evaluate((word) => {
    const field = document.getElementById('wl-passage');
    return field.value.slice(field.selectionStart, field.selectionEnd) === word;
  }, seed[0].form) &&
  savedBefore === await page.evaluate(() => localStorage.getItem('iyun.words.v1')));
await page.click('#wl-clear');
ok('clear removes the input and all results',
  !await page.inputValue('#wl-passage') && !await page.textContent('#wl-occurrences'));
await page.click('#wl-context summary');
const count = () => page.$$eval('#wl-list > li', (l) => l.length);
ok('three saved words are listed', (await count()) === 3);
ok(
  'two meanings of the same spelling are two entries, each showing its own dictionary meaning',
  /judgment/.test(await page.textContent('#wl-list')) &&
    /a law case/.test(await page.textContent('#wl-list'))
);
ok('a closest match is marked as such', /closest match/.test(await page.textContent('#wl-list')));
ok(
  'no horizontal overflow at 375px',
  await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
);
await page.fill('#wl-q', 'bava');
ok('search finds the note text', (await count()) === 1);
await page.fill('#wl-q', '');
await page.selectOption('#wl-f', 'guess');
ok('closest-matches filter', (await count()) === 1);
await page.selectOption('#wl-f', 'exact');
ok('exact-only filter', (await count()) === 2);
await page.selectOption('#wl-f', 'note');
ok('with-a-note filter', (await count()) === 1);
await page.selectOption('#wl-f', '');
ok(
  'a source on this site becomes a link; an outside address is not shown as one',
  (await page.$$eval('#wl-list a', (l) => l.map((a) => a.getAttribute('href')))).join() ===
    'gemara.html?tractate=Berakhot&daf=2a'
);
// edit
await page.click('button[aria-label="Edit דין"] >> nth=0');
await page.fill('input[aria-label^="My meaning"]', 'a court ruling');
await page.fill('textarea[aria-label^="Note"]', 'my note');
await page.click('text=Save changes');
const w = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.words.v1')));
const edited = w.find((x) => x.gloss === 'a court ruling');
ok('the edit is saved as my meaning and note', !!edited && edited.note === 'my note');
ok(
  'the dictionary text is untouched by the edit',
  edited.def === 'judgment' || edited.def === 'a law case' || edited.def === 'maybe judgment'
);
ok(
  'both wordings are shown',
  /Dictionary: /.test(await page.textContent('#wl-list')) &&
    /My meaning: a court ruling/.test(await page.textContent('#wl-list'))
);
// WCAG 2.5.3: a button's name has to start with the text it shows, so voice control users can say what they see
{
  const mismatched = await page.evaluate(() =>
    [...document.querySelectorAll('#wl-list button[aria-label]')]
      .filter((b) => b.textContent.trim() && !b.getAttribute('aria-label').toLowerCase().startsWith(b.textContent.trim().toLowerCase()))
      .map((b) => b.textContent.trim() + ' | ' + b.getAttribute('aria-label')));
  ok('buttons in the word list are named from the text they show', mismatched.length === 0, mismatched.slice(0, 3).join('; '));
}
// cards
await page.click('button[aria-label="Practise both ways, make forward and reverse cards for דין"] >> nth=0');
let chz = await page.evaluate(() =>
  Object.values(JSON.parse(localStorage.getItem('iyun.chazarah.v1')).cards)
);
ok(
  'both-ways makes a forward and a reverse card that use my meaning',
  chz.length === 2 &&
    chz.some((c) => c.kind === 'word' && c.back === 'a court ruling') &&
    chz.some((c) => c.kind === 'word-reverse'),
  JSON.stringify(chz.map((c) => c.kind + ':' + c.back))
);
ok(
  'the word now says it is in Chazarah and cannot be made twice',
  /In Chazarah: 2 cards/.test(await page.textContent('#wl-list'))
);
await page.click('button[aria-label="Practise, make a card for דין"] >> nth=0');
chz = await page.evaluate(() =>
  Object.values(JSON.parse(localStorage.getItem('iyun.chazarah.v1')).cards)
);
ok(
  'the other meaning of the same spelling gets its own card',
  chz.length === 3,
  String(chz.length)
);
// remove word keeps cards
await page.click('button[aria-label="Remove דין from my words"] >> nth=0');
ok(
  'removing a word does not delete its cards',
  (await page.evaluate(
    () => Object.keys(JSON.parse(localStorage.getItem('iyun.chazarah.v1')).cards).length
  )) === 3 && (await count()) === 2
);
// common words
await page.click('#wl-common button >> nth=0');
chz = await page.evaluate(() =>
  Object.values(JSON.parse(localStorage.getItem('iyun.chazarah.v1')).cards)
);
ok(
  'a common word is added to Chazarah once',
  chz.length === 4 && /in Chazarah/.test(await page.textContent('#wl-common li'))
);
ok(
  'no horizontal overflow after use',
  await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
);
// a saved word can change in a second tab while a learner is reading a private passage
await page.click('#wl-context summary');
await page.fill('#wl-passage', seed[0].form);
await page.check('#wl-related');
await page.click('#wl-analyze');
await page.locator('#wl-list button[aria-label^="Edit "]').first().click();
const field = page.locator('.word-edit textarea');
await field.fill('local edit');
const other = await ctx.newPage();
await other.goto(base + '/wordlab.html');
const revision = await other.evaluate(() => {
  const list = JSON.parse(localStorage.getItem('iyun.words.v1'));
  for (const word of list) word.note = 'second tab';
  const value = JSON.stringify(list);
  localStorage.setItem('iyun.words.v1', value);
  return value;
});
await page.waitForFunction(() => document.getElementById('wl-summary').textContent.includes('another tab'));
ok('word changes clear obsolete results while preserving the passage and edits',
  await page.inputValue('#wl-passage') === seed[0].form &&
  !await page.textContent('#wl-occurrences') && await field.inputValue() === 'local edit');
await page.locator('.word-edit button').filter({ hasText: 'Save changes' }).click();
ok('a stale save preserves the new record and the unfinished edit',
  /changed/.test(await page.textContent('.word-edit [role=alert]')) &&
  await field.inputValue() === 'local edit' &&
  revision === await other.evaluate(() => localStorage.getItem('iyun.words.v1')));
await page.getByRole('button', { name: /^Discard edits/ }).click();
ok('discard shows the newer record', /second tab/.test(await page.textContent('#wl-list')));
await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'iyun.cloud.owner' })));
ok('owner change clears the private passage and resets guesses',
  !await page.inputValue('#wl-passage') && !await page.isChecked('#wl-related'));
await other.close();
ok('no script errors', errs.length === 0, errs.join('|'));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
