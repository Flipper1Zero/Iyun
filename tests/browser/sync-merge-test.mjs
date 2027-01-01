// work done in two tabs and on two devices must all survive: notes, bookmarks, highlights, marks, collections and the sheet draft, driven through the pages in a real browser against the node server, run: node tests/browser/sync-merge-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? '  → ' + d : ''));
};
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-merge-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch();
const errors = [];
const DAF = '/gemara.html?tractate=Berakhot&daf=2a',
  BOOK = '/book.html?title=Genesis&section=1';
const HL = 'iyun.daf.highlights.v1',
  MK = 'iyun.daf.marks.v4',
  COL = 'iyun.daf.collections.v1',
  SH = 'iyun.sheet.draft';
const context = () => browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
async function open(ctx, url) {
  const p = await ctx.newPage();
  // WebKit reports a request cut off on purpose (the lost answer below) or by a reload as a page error, that is not a script error
  p.on('pageerror', (e) => /due to access control checks/.test(e.message) || errors.push(url + ': ' + e.message));
  p.on('dialog', (d) => d.accept());
  await p.goto(BASE + url);
  if (url === DAF) await p.waitForSelector('#colMain .w', { state: 'attached', timeout: 30000 });
  if (url === BOOK) await p.waitForSelector('#bookText .word', { state: 'attached', timeout: 30000 });
  await p.evaluate(() => window.IYUN_CLOUD && window.IYUN_CLOUD.ready);
  return p;
}
// Firefox and WebKit show one tab's write to another a moment later, so a value is read after a short pause
const get = async (p, k) => {
  await p.waitForTimeout(120);
  return p.evaluate((x) => JSON.parse(localStorage.getItem(x) || 'null'), k);
};
const type = (p, sel, text) => p.evaluate(([s, t]) => {
  const e = typeof s === 'string' ? document.querySelector(s) : null;
  e.value = t;
  e.dispatchEvent(new Event('input', { bubbles: true }));
}, [sel, text]);
const word = (p, i) => p.evaluate((n) => document.querySelectorAll('#colMain .w')[n].click(), i);
const click = (p, sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
const pause = (p) => p.waitForTimeout(250);
// one part failing (an older build without the feature) must not hide the others
async function part(name, fn) {
  console.log(name);
  try {
    await fn();
  } catch (e) {
    ok(name + ': ran to the end', false, String(e.message || e).split('\n')[0]);
  }
}
try {
  await part('two tabs: notes', async () => {
    const ctx = await context(),
      a = await open(ctx, DAF),
      b = await open(ctx, DAF);
    await type(a, '#notes', 'from tab one');
    await pause(b);
    ok('the daf note typed in one tab shows in the other', (await b.inputValue('#notes')) === 'from tab one');
    await type(b, '#notes', (await b.inputValue('#notes')) + ' and two');
    await pause(a);
    ok('typing on in the second tab keeps both', (await get(a, 'iyun.daf.notes'))['2a'] === 'from tab one and two' && (await a.inputValue('#notes')) === 'from tab one and two', JSON.stringify(await get(a, 'iyun.daf.notes')));
    // the storage event has not reached the tab yet when the reader types: written behind its back
    await a.evaluate(() => {
      const n = JSON.parse(localStorage.getItem('iyun.daf.notes'));
      n['2a'] = 'from tab one and THREE';
      localStorage.setItem('iyun.daf.notes', JSON.stringify(n));
      const t = document.querySelector('#notes');
      t.value += ' and four';
      t.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const t = (await get(a, 'iyun.daf.notes'))['2a'];
    ok('both versions stay when both tabs change the same words at once', /THREE/.test(t) && /and four/.test(t), t);
    const list = await open(ctx, '/notes.html');
    await list.focus('#list textarea');
    await list.evaluate(() => document.querySelector('#list textarea').setSelectionRange(4, 4));
    await b.evaluate(() => {
      const n = document.querySelector('#notes');
      n.value += ' end';
      n.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await pause(list);
    ok('the place of the cursor is kept when the text is updated', (await list.evaluate(() => document.activeElement.selectionStart)) === 4 && (await list.inputValue('#list textarea')).endsWith(' end'));
    const c = await open(ctx, BOOK),
      d = await open(ctx, BOOK);
    await type(c, '#notes', 'book one');
    await pause(d);
    await type(d, '#notes', (await d.inputValue('#notes')) + ' book two');
    ok('a book note typed in two tabs keeps both', /book one/.test(await get(c, 'iyun.book.Genesis.1.notes')) && /book two/.test(await get(c, 'iyun.book.Genesis.1.notes')), await get(c, 'iyun.book.Genesis.1.notes'));
    await ctx.close();
  });
  await part('two tabs: phrase notes', async () => {
    const ctx = await context(),
      a = await open(ctx, DAF);
    const make = (p, i, text) => p.evaluate(([n, t]) => {
      window.IYUN_PN.fromWords([document.querySelectorAll('#colMain .w')[n]]);
      document.querySelector('.pn-text').value = t;
      document.querySelector('.pn-save').click();
    }, [i, text]);
    await make(a, 1, 'first');
    await make(a, 3, 'second');
    const b = await open(ctx, DAF);
    const texts = async (p) => (await get(p, 'iyun.daf.pnotes.v1'))['2a'].map((n) => n.text).sort().join();
    // both tabs open the same note, one saves, then the other
    const openNote = (p, t) => p.evaluate((x) => {
      document.querySelector('#pnList').click();
      [...document.querySelectorAll('.pn-item')].find((i) => i.textContent.includes(x)).querySelector('.pn-small').click();
    }, t);
    const saveNote = (p, t) => p.evaluate((x) => {
      document.querySelector('.pn-text').value = x;
      document.querySelector('.pn-save').click();
    }, t);
    await openNote(a, 'first');
    await openNote(b, 'first');
    await saveNote(a, 'first from A');
    await pause(b);
    ok('the note being written in the other tab stays open', (await b.locator('.pn-card .pn-text').count()) === 1);
    await saveNote(b, 'first from B');
    ok('one phrase note edited in two tabs keeps both versions', (await texts(a)) === 'first from A,first from B,second', await texts(a));
    await pause(a);
    await b.evaluate(() => {
      document.querySelector('#pnList').click();
      [...document.querySelectorAll('.pn-item')].find((i) => i.textContent.includes('second')).querySelectorAll('.pn-small')[1].click();
    });
    await make(a, 5, 'third');
    ok('a phrase note deleted in one tab is not brought back by the other', !(await texts(a)).includes('second'), await texts(a));
    await ctx.close();
  });
  await part('two tabs: bookmarks', async () => {
    const ctx = await context(),
      a = await open(ctx, BOOK),
      b = await open(ctx, BOOK),
      c = await open(ctx, DAF),
      d = await open(ctx, '/gemara.html?tractate=Berakhot&daf=3a');
    await click(a, '#bookmark');
    await pause(b);
    ok('a book bookmark set in one tab shows in the other without a reload', await b.evaluate(() => document.querySelector('#bookmark').classList.contains('on')));
    await d.waitForSelector('#colMain .w', { state: 'attached' });
    await click(c, '#bookmarkBtn');
    await click(d, '#bookmarkBtn');
    await pause(c);
    ok('daf bookmarks set in two tabs are both kept', (await get(c, 'iyun.daf.bm')).sort().join() === '2a,3a', JSON.stringify(await get(c, 'iyun.daf.bm')));
    await ctx.close();
  });
  await part('two tabs: highlights, marks and collections', async () => {
    const ctx = await context(),
      a = await open(ctx, DAF),
      b = await open(ctx, DAF);
    const key = (i) => a.evaluate((n) => document.querySelectorAll('#colMain .w')[n].dataset.key, i);
    for (const p of [a, b]) await click(p, '#hlBar .hl-btn');
    await word(a, 1);
    await word(b, 4);
    await pause(a);
    ok('words highlighted in two tabs are both kept', !!(await get(a, HL))['2a'][await key(1)] && !!(await get(a, HL))['2a'][await key(4)], JSON.stringify(await get(a, HL)));
    ok('and both show in the first tab', await a.evaluate(() => { const w = document.querySelectorAll('#colMain .w'); return !!w[1].dataset.hl && !!w[4].dataset.hl; }));
    // a category neither word has from the daf's own markup, so a mark can only come from these taps
    const seeded = (await get(a, MK) || {})['2a'] || {},
      had = [seeded[await key(6)], seeded[await key(8)]];
    const cat = await a.evaluate((l) => [...document.querySelectorAll('.mb-cat')].map((c) => c.dataset.cat).reverse().find((c) => !l.includes(c)) || '', had);
    ok('a mark category these words do not have is there to test with', !!cat);
    for (const p of [a, b]) {
      await click(p, '#hlBar .hl-btn');
      // the roles of the map bar only show a role, words are marked from the Markup tool
      await click(p, '#appsToggle');
      await click(p, '[data-workspace-tool=markup]');
      await click(p, '[data-mark-role="' + cat + '"]');
      await click(p, '#toolClose');
    }
    await word(a, 6);
    await word(b, 8);
    await a.waitForTimeout(400);
    const mk = (await get(a, MK) || {})['2a'] || {};
    ok('words marked in two tabs are both kept', mk[await key(6)] === cat && mk[await key(8)] === cat, cat + ' ' + mk[await key(6)] + ' ' + mk[await key(8)]);
    const tool = (p) => p.evaluate(() => document.querySelector('[data-workspace-tool="collections"]').click());
    const save = (p, n) => p.evaluate((x) => {
      const box = document.querySelector('#toolContent');
      box.querySelector('input').value = x;
      [...box.querySelectorAll('button')].find((q) => q.textContent === 'Save passage').click();
    }, n);
    await tool(a);
    await tool(b);
    await save(a, 'from A');
    await save(b, 'from B');
    await a.waitForTimeout(400);
    ok('passages saved to collections in two tabs are both kept', (await get(a, COL)).map((x) => x.name).sort().join() === 'from A,from B', JSON.stringify(await get(a, COL)));
    const c = await open(ctx, BOOK),
      d = await open(ctx, BOOK);
    await c.evaluate(() => localStorage.setItem('iyun.book.Genesis.1.marks', JSON.stringify({ '0:0': 'proof' })));
    await pause(d);
    ok('a book mark made in one tab shows in the other', (await d.evaluate(() => document.querySelector('#bookText .word').dataset.mark)) === 'proof');
    await ctx.close();
  });
  await part('two tabs: the sheet draft', async () => {
    const ctx = await context(),
      a = await open(ctx, '/notes.html');
    await click(a, '#addText');
    await a.fill('#blocks textarea', 'started in A');
    const b = await open(ctx, '/notes.html');
    await a.focus('#blocks textarea');
    await b.click('#addText');
    await b.locator('#blocks textarea').nth(1).fill('added in B');
    await a.evaluate(() => {
      const t = document.querySelector('#blocks textarea');
      t.value += ' and more';
      t.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // the two saves can fall in the same instant, joining them takes a moment
    await a.waitForTimeout(400);
    const texts = (await get(a, SH)).map((x) => x.text).join('|');
    ok('a block added in one tab survives typing in the other', texts === 'started in A and more|added in B', texts);
    ok('the box being typed in was not redrawn', await a.evaluate(() => document.activeElement.tagName === 'TEXTAREA'));
    await a.evaluate(() => document.activeElement.blur());
    ok('leaving the box shows the other tab\'s block', (await a.locator('#blocks textarea').count()) === 2);
    await ctx.close();
  });
  // the second tab still reads what was there before the first one saved, which is what a browser shows it when both save in the same instant, so its save takes the first one's work out of storage every time
  const sameInstant = async (p, k, first, second) => {
    await p.evaluate((x) => {
      const { getItem, setItem } = Storage.prototype,
        old = getItem.call(localStorage, x);
      Storage.prototype.getItem = function (y) { return y === x ? old : getItem.call(this, y); };
      // a tab always sees its own write
      Storage.prototype.setItem = function (y, v) {
        setItem.call(this, y, v);
        if (y === x) Object.assign(Storage.prototype, { getItem, setItem });
      };
    }, k);
    await first();
    await second();
  };
  const until = async (p, k, good) => {
    let v;
    for (let i = 0; i < 40 && !good(v); i++) v = await get(p, k);
    return v;
  };
  await part('two tabs saving in the same instant', async () => {
    let ctx = await context();
    const a = await open(ctx, DAF),
      b = await open(ctx, DAF);
    for (const p of [a, b]) await p.evaluate(() => document.querySelector('[data-workspace-tool="collections"]').click());
    const save = (p, n) => () => p.evaluate((x) => {
      const box = document.querySelector('#toolContent');
      box.querySelector('input').value = x;
      [...box.querySelectorAll('button')].find((q) => q.textContent === 'Save passage').click();
    }, n);
    await sameInstant(b, COL, save(a, 'from A'), save(b, 'from B'));
    const names = (l) => (l || []).map((x) => x.name).sort().join();
    const col = await until(a, COL, (l) => names(l) === 'from A,from B');
    ok('passages saved to collections are both kept', names(col) === 'from A,from B' && names(await get(b, COL)) === 'from A,from B', JSON.stringify(col));
    for (const p of [a, b]) await click(p, '#hlBar .hl-btn');
    await sameInstant(b, HL, () => word(a, 5), () => word(b, 7));
    const hl = await until(a, HL, (d) => d && Object.keys(d['2a'] || {}).length === 2);
    ok('words highlighted are both kept', Object.keys((hl || {})['2a'] || {}).length === 2, JSON.stringify(hl));
    const lit = (p) => p.evaluate(() => [5, 7].every((n) => document.querySelectorAll('#colMain .w')[n].dataset.hl));
    ok('and both tabs show both', (await lit(a)) && (await lit(b)));
    const e = await open(ctx, '/gemara.html?tractate=Berakhot&daf=3a');
    await e.waitForSelector('#colMain .w', { state: 'attached', timeout: 30000 });
    await sameInstant(e, 'iyun.daf.bm', () => click(a, '#qsBookmark'), () => click(e, '#qsBookmark'));
    const marks = await until(a, 'iyun.daf.bm', (l) => (l || []).length === 2);
    ok('bookmarks are both kept', (marks || []).slice().sort().join() === '2a,3a', JSON.stringify(marks));
    await ctx.close();
    ctx = await context();
    const c = await open(ctx, '/notes.html');
    await click(c, '#addText');
    await c.fill('#blocks textarea', 'started');
    const d = await open(ctx, '/notes.html');
    await pause(d);
    await sameInstant(d, SH, () => c.fill('#blocks textarea', 'started and finished'), () => click(d, '#addText'));
    await d.locator('#blocks textarea').last().fill('added');
    const texts = (l) => (l || []).map((x) => x.text).join('|');
    const sheet = await until(c, SH, (l) => texts(l) === 'started and finished|added');
    ok('an edited sheet block and a new one are both kept', texts(sheet) === 'started and finished|added', texts(sheet));
    // the notes page also removes bookmarks and keeps the folders of notes
    const BM = 'iyun.daf.bm',
      ORG = 'iyun.notes.organize.v1';
    await c.evaluate(() => {
      localStorage.setItem('iyun.daf.bm', '["2a","3a","4a"]');
      localStorage.setItem('iyun.daf.notes', '{"2a":"one","3a":"two"}');
    });
    for (const p of [c, d]) {
      await p.reload();
      await p.waitForSelector('#list details');
    }
    const drop = (p, n) => () => p.evaluate((i) => document.querySelectorAll('#bookmarkList button')[i].click(), n);
    await sameInstant(d, BM, drop(c, 0), drop(d, 1));
    const left = await until(c, BM, (l) => (l || []).length === 1);
    ok('two bookmarks removed on the notes page are both gone', (left || []).join() === '2a', JSON.stringify(left));
    const folder = (p, n, name) => () => p.evaluate(([i, x]) => {
      const box = document.querySelectorAll('#list details')[i];
      box.querySelector('input').value = x;
      box.querySelector('button').click();
    }, [n, name]);
    await sameInstant(d, ORG, folder(c, 0, 'first'), folder(d, 1, 'second'));
    const org = await until(c, ORG, (o) => Object.keys(o || {}).length === 2);
    ok('the folders of two notes are both kept', Object.values(org || {}).map((o) => o.folder).sort().join() === 'first,second', JSON.stringify(org));
    const e2 = await open(ctx, '/markup.html'),
      f = await open(ctx, '/markup.html');
    for (const p of [e2, f]) {
      await p.waitForSelector('#text .w');
      await p.evaluate(() => document.querySelector('.swatch').click());
    }
    const mark = (p, n) => () => p.evaluate((i) => document.querySelectorAll('#text .w')[i].click(), n);
    await sameInstant(f, 'iyun.marks.v1', mark(e2, 2), mark(f, 5));
    const count = (m) => Object.values(m || {}).reduce((k, v) => k + Object.keys(v).length, 0);
    const mk = await until(e2, 'iyun.marks.v1', (m) => count(m) === 2);
    ok('words marked on the markup page are both kept', count(mk) === 2, JSON.stringify(mk));
    await ctx.close();
  });
  await part('two tabs: the writing page', async () => {
    const ctx = await context(),
      a = await open(ctx, '/write.html'),
      b = await open(ctx, '/write.html');
    await a.fill('#wrTitle', 'Title from A');
    await a.waitForTimeout(700);
    ok('a sheet changed in one tab shows in the other', (await b.inputValue('#wrTitle')) === 'Title from A', await b.inputValue('#wrTitle'));
    await ctx.close();
  });
  await part('two devices', async () => {
    const A = await context(),
      B = await context();
    let a = await open(A, '/notes.html'),
      b = await open(B, '/notes.html');
    await a.evaluate(() => window.IYUN_CLOUD.signUp('Dev', 'merge@example.test', 'correct horse battery', true));
    await b.evaluate(() => window.IYUN_CLOUD.signIn('merge@example.test', 'correct horse battery'));
    const sync = async (p) => {
      try {
        await p.evaluate(() => window.IYUN_CLOUD.sync());
      } catch (e) {
        if (!/context was destroyed|navigation/i.test(String(e))) throw e;
      }
      for (let i = 0; i < 20; i++) {
        try {
          await p.waitForLoadState('load');
          await p.waitForFunction(() => window.IYUN_CLOUD && window.IYUN_CLOUD.ready);
          await p.evaluate(() => window.IYUN_CLOUD.ready);
          await p.waitForTimeout(300);
          await p.evaluate(() => 1);
          return;
        } catch (e) {
          if (!/context was destroyed|navigation/i.test(String(e))) throw e;
        }
      }
    };
    const set = (p, k, v) => p.evaluate(([x, y]) => localStorage.setItem(x, JSON.stringify(y)), [k, v]);
    const settle = async () => {
      for (const p of [a, b, a, b]) await sync(p);
    };
    const note = (text) => ({ type: 'note', text });
    await set(a, HL, { '2a': { g1: 'yellow', g2: 'blue' } });
    await set(a, SH, [note('shared')]);
    await settle();
    ok('both devices start from the same work', JSON.stringify(await get(b, HL)) === JSON.stringify(await get(a, HL)) && (await get(b, SH)).length === 1);
    await set(a, HL, { '2a': { g1: 'yellow', g2: 'blue', g3: 'pink' } });
    await set(b, HL, { '2a': { g2: 'blue', g4: 'green' } });
    await set(a, MK, { '2a': { g1: 'proof' } });
    await set(b, MK, { '2a': { g5: 'attack' } });
    await set(a, COL, [{ name: 'A', daf: '2a', segment: 0 }]);
    await set(b, COL, [{ name: 'B', daf: '2a', segment: 1 }]);
    await set(a, SH, [note('shared, edited on A')]);
    await set(b, SH, [note('shared'), note('new on B')]);
    await set(a, 'iyun.book.Genesis.1.marks', { '0:1': 'proof' });
    await set(b, 'iyun.book.Genesis.1.marks', { '0:2': 'attack' });
    await a.evaluate(() => { localStorage.setItem('iyun.daf.bm', '["2a"]'); window.IYUN_PROGRESS.noteBookmark(localStorage, 'daf', '2a', true); });
    await b.evaluate(() => { localStorage.setItem('iyun.daf.bm', '["3a"]'); window.IYUN_PROGRESS.noteBookmark(localStorage, 'daf', '3a', true); });
    await settle();
    const same = async (k) => JSON.stringify(await get(a, k)) === JSON.stringify(await get(b, k));
    const hl = (await get(a, HL))['2a'];
    ok('highlights from both devices are kept and the one taken off stays off', Object.keys(hl).sort().join() === 'g2,g3,g4' && (await same(HL)), JSON.stringify(hl));
    const mk = (await get(a, MK))['2a'];
    ok('marks from both devices are kept', mk.g1 === 'proof' && mk.g5 === 'attack', JSON.stringify(mk));
    ok('collections from both devices are kept', (await get(b, COL)).map((x) => x.name).sort().join() === 'A,B', JSON.stringify(await get(b, COL)));
    ok('sheet draft blocks from both devices are kept', (await get(a, SH)).map((x) => x.text).join('|') === 'shared, edited on A|new on B' && (await same(SH)), JSON.stringify(await get(a, SH)));
    ok('book marks from both devices are kept', Object.keys(await get(a, 'iyun.book.Genesis.1.marks')).sort().join() === '0:1,0:2');
    ok('bookmarks from both devices are kept', (await get(a, 'iyun.daf.bm')).sort().join() === '2a,3a' && (await get(b, 'iyun.daf.bm')).length === 2, JSON.stringify(await get(a, 'iyun.daf.bm')));
    // the same word on both devices
    await set(a, HL, { '2a': { ...hl, g2: 'pink' } });
    await set(b, HL, { '2a': { ...hl, g2: 'green' } });
    await settle();
    ok('one word in two colours: both devices agree on one', (await get(a, HL))['2a'].g2 === 'pink' && (await same(HL)), JSON.stringify(await get(b, HL)));
    await b.goto(BASE + '/notes.html');
    await b.waitForSelector('.nc-clash', { timeout: 8000 });
    const shown = await b.textContent('.nc-clash');
    ok('the other colour is kept and shown on the notes page', /Berakhot 2a/.test(shown) && /pink/.test(shown) && /green/.test(shown), shown);
    await b.click('.nc-clash button:has-text("Use this one instead")');
    await b.waitForSelector('.nc-clash', { state: 'detached', timeout: 8000 });
    await settle();
    ok('choosing the other one uses it on both devices', (await get(a, HL))['2a'].g2 === 'green' && (await get(b, HL))['2a'].g2 === 'green', JSON.stringify(await get(a, HL)));
    // offline, answer lost, then more work
    await a.route('**/api/state', async (r) => {
      if (r.request().method() !== 'PUT') return r.continue();
      await r.fetch();
      await r.abort();
    });
    await set(a, HL, { '2a': { g3: 'pink', g7: 'blue' } });
    await a.evaluate(() => window.IYUN_CLOUD.sync().catch(() => {}));
    await a.unroute('**/api/state');
    await set(a, HL, { '2a': { g3: 'pink', g7: 'yellow' } });
    await settle();
    const lost = (await get(b, HL))['2a'];
    ok('a save whose answer was lost causes no loss and no false clash', lost.g7 === 'yellow' && !lost.g2 && !(await a.evaluate(() => localStorage.getItem('iyun.clashes.v1'))), JSON.stringify(lost));
    // typing is not interrupted by a sync that brings something in
    await a.goto(BASE + DAF);
    await a.waitForSelector('#colMain .w', { state: 'attached' });
    await a.evaluate(() => window.IYUN_CLOUD.ready);
    await a.evaluate(() => {
      window.stillHere = true;
      window.IYUN_PN.fromWords([document.querySelectorAll('#colMain .w')[2]]);
      document.querySelector('.pn-text').value = 'half a thought';
    });
    await set(b, HL, { '2a': { ...lost, g9: 'pink' } });
    await sync(b);
    await a.evaluate(() => window.IYUN_CLOUD.sync());
    await a.waitForTimeout(1200);
    ok('a page is not reloaded under an unsaved note', (await a.evaluate(() => window.stillHere && document.querySelector('.pn-text')?.value)) === 'half a thought');
    ok('and the other device\'s work has arrived', (await get(a, HL))['2a'].g9 === 'pink');
    await A.close();
    await B.close();
  });
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
