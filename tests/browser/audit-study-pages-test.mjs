// audit faults on the study pages: cards in Chazarah, My words, bookmarks and note names, the shiur builder and its presentation, new groups, and titles on the compare page
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'audit-study-')) },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const b = await chromium.launch();
const got = (p) => p.then(() => true, () => false);
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const open = async (seed, size = { width: 1280, height: 900 }) => {
  const ctx = await b.newContext({ viewport: size, serviceWorkers: 'block' });
  await ctx.addInitScript((s) => {
    if (sessionStorage.seeded) return;
    sessionStorage.seeded = '1';
    for (const k in s) localStorage.setItem(k, JSON.stringify(s[k]));
  }, seed || {});
  const page = await ctx.newPage();
  page.errs = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => page.errs.push(e.message));
  return { ctx, page };
};
// one part failing to run is a failure of that part, the others still run
const part = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    ok(name, false, String(e.message).split('\n')[0]);
  }
};
const cards = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('iyun.chazarah.v1')));

await part('Chazarah: a card deleted during a review', async () => {
  const { ctx, page } = await open();
  await page.goto(BASE + '/chazarah.html');
  await page.waitForFunction(() => window.IYUN_CHAZARAH && window.FSRS);
  for (const q of ['one', 'two', 'three']) {
    await page.fill('#chz-q', q);
    await page.fill('#chz-a', 'answer ' + q);
    await page.click('#chz-save');
  }
  const front = () => page.textContent('#chz-front');
  await page.click('#chz-start');
  const first = await front();
  await page.click(`#chz-cards button[aria-label="Delete card: ${first}"]`);
  ok('the deleted card leaves the review at once', (await front()) !== first && (await page.isVisible('#chz-card')), await front());
  ok('and the count follows', (await page.textContent('#chz-count')) === 'Card 1 of 2', await page.textContent('#chz-count'));
  // answer one, take the answer back, delete that card (the reported steps)
  await page.click('text="Show answer"');
  await page.click('#chz-actions >> text="Good"');
  const second = await front();
  await page.click('text="Show answer"');
  await page.click('text="Undo last"');
  await page.click('text="Show answer"');
  const again = await front();
  await page.click(`#chz-cards button[aria-label="Delete card: ${again}"]`);
  ok('a card shown again by Undo last leaves too', (await front()) === second, await front());
  await page.click('text="Show answer"');
  await page.click('#chz-actions >> text="Good"');
  ok('answering goes on with no error', !/Could not save/.test(await page.textContent('#chz-summary')), await page.textContent('#chz-summary'));
  await page.click('#chz-start').catch(() => {});
  ok('no script errors in the review', !page.errs.length, page.errs.join(' | '));
  await ctx.close();
});

await part('Chazarah: edit and undo', async () => {
  const { ctx, page } = await open(null, { width: 375, height: 800 });
  await page.goto(BASE + '/chazarah.html');
  await page.waitForFunction(() => window.IYUN_CHAZARAH && window.FSRS);
  await page.fill('#chz-q', 'first wording');
  await page.fill('#chz-a', 'the answer');
  await page.click('#chz-save');
  await page.click('#chz-start');
  await page.click('text="Show answer"');
  await page.click('#chz-actions >> text="Good"');
  const before = await cards(page);
  await page.click('#chz-cards button[aria-label="Edit card: first wording"]');
  await page.fill('.chz-edit input', 'second wording');
  // another tab changes the store while this one is being typed in
  await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'iyun.chazarah.v1' })));
  ok('what is being typed survives a change in another tab', (await page.inputValue('.chz-edit input')) === 'second wording');
  ok('the edit form fits a phone', (await wide(page)) <= 1, String(await wide(page)));
  await page.click('text="Save changes"');
  const id = Object.keys(before.cards)[0];
  let now = await cards(page);
  ok('the card has the new wording and its old schedule', now.cards[id].front === 'second wording' && JSON.stringify(now.cards[id].sched) === JSON.stringify(before.cards[id].sched) && now.log.length === 1);
  await page.click('#chz-cards button[aria-label="Delete card: second wording"]');
  ok('deleting offers Undo', await page.isVisible('#chz-undo button'));
  await page.click('#chz-undo button');
  now = await cards(page);
  ok('Undo brings back the card, its schedule and its review', now.cards[id]?.front === 'second wording' && JSON.stringify(now.cards[id].sched) === JSON.stringify(before.cards[id].sched) && now.log.length === 1);
  ok('it is listed again and the offer is gone', (await page.textContent('#chz-cards')).includes('second wording') && !(await page.textContent('#chz-undo')));
  ok('no script errors while editing', !page.errs.length, page.errs.join(' | '));
  await ctx.close();
});

await part('Chazarah: an undone delete stays undone in the account', async () => {
  const ctx = await b.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(BASE + '/about.html');
  await page.evaluate(async () => fetch('/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Reader Two', email: 'two@example.org', password: 'long-enough-2', ageConfirmed: true }) }));
  const onServer = (want) => got(page.waitForFunction(async (w) => {
    const s = await (await fetch('/api/state')).json();
    const v = (s.state || s.values || s)['iyun.chazarah.v1'],
      c = v && (v.value || v).cards;
    return !!c && Object.values(c).some((x) => x.front === 'kept') === w;
  }, want, { timeout: 15000, polling: 400 }));
  await page.goto(BASE + '/chazarah.html');
  await page.waitForFunction(() => window.IYUN_CHAZARAH && window.FSRS && window.IYUN_CLOUD);
  await page.fill('#chz-q', 'kept');
  await page.fill('#chz-a', 'x');
  await page.click('#chz-save');
  ok('the card reaches the account', await onServer(true));
  await page.click('#chz-cards button[aria-label="Delete card: kept"]');
  ok('the delete reaches the account', await onServer(false));
  await page.click('#chz-undo button');
  ok('the undo reaches the account', await onServer(true));
  await page.reload();
  await page.waitForTimeout(1500);
  ok('and the card is still there after another sync', (await page.textContent('#chz-cards')).includes('kept'));
  await ctx.close();
});

await part('My words', async () => {
  const { ctx, page } = await open(null, { width: 375, height: 800 });
  await page.goto(BASE + '/notes.html');
  const text = async () => (await page.innerText('main')).replace(/\s+/g, ' ');
  ok('My words no longer sends anyone to a dictionary card', !/dictionary card|Tap a word/.test(await text()));
  ok('it says how to save one', /press “Save word”/.test(await page.innerText('#wordEmpty')));
  await page.fill('#wordNew', 'סוגיא');
  await page.fill('#wordMeaning', 'a topic');
  await page.fill('#wordPlace', 'Berachos 2a');
  await page.click('text="Save word"');
  const row = (await page.innerText('#wordList')).replace(/\s+/g, ' ');
  ok('a word is saved with the meaning and the place', /סוגיא/.test(row) && /a topic/.test(row) && /Berachos 2a/.test(row), row);
  await page.fill('#wordNew', 'סוגיא');
  await page.fill('#wordMeaning', 'a topic');
  await page.click('text="Save word"');
  ok('the same word twice is said, not saved', /already have/.test(await page.innerText('#wordMsg')) && (await page.locator('#wordList .card').count()) === 1);
  ok('the page fits a phone', (await wide(page)) <= 1, String(await wide(page)));
  await page.goto(BASE + '/chazarah.html');
  await page.click('#chz-words button[aria-label="Practise: סוגיא"]');
  ok('Chazarah can practise it', (await page.innerText('#chz-cards')).includes('a topic'));
  ok('Chazarah names the same button', /“Save word”/.test(await text()) && !/dictionary|Save this meaning|Tap a word/.test(await text()));
  await page.goto(BASE + '/wordlab.html');
  const lab = (await page.innerText('main')).replace(/\s+/g, ' ');
  ok('Word Lab shows it as the learner’s meaning, not a dictionary’s', /My meaning: a topic/.test(lab) && !/Dictionary:/.test(lab), lab.slice(0, 500));
  ok('no script errors with words', !page.errs.length, page.errs.join(' | '));
  await ctx.close();
});

const lesson = (id, title) => ({ id, title, at: 5, blocks: [{ type: 'source', title: 'A source', text: 'Some lines', ref: '', url: '', attribution: 'me', answer: '', minutes: 5 }, { type: 'question', title: 'Why?', text: 'A question', ref: '', url: '', attribution: '', answer: '', minutes: 0 }] });
await part('Shiur builder', async () => {
  const { ctx, page } = await open({ 'iyun.lessons.v1': [lesson('l1', 'First'), lesson('l2', 'Second')] });
  await page.goto(BASE + '/lesson.html');
  const stored = () => page.evaluate(() => JSON.stringify(window.IYUN_LESSON.load(localStorage)));
  const before = await stored();
  await page.click('#ls-list >> text=Second');
  await page.fill('#ls-title', 'Second, not saved yet');
  await page.click('#ls-delete');
  const undo = page.locator('#ls-msg button');
  ok('deleting a lesson offers Undo', await undo.isVisible().catch(() => false), await page.innerText('#ls-msg'));
  await undo.click();
  ok('Undo puts the lesson back as it was saved', (await stored()) === before);
  ok('and what was on the page', (await page.inputValue('#ls-title')) === 'Second, not saved yet' && (await page.locator('.ls-block').count()) === 2);
  ok('no script errors in the shiur builder', !page.errs.length, page.errs.join(' | '));
  await ctx.close();
});

await part('Present a shiur', async () => {
  const { ctx, page } = await open({ 'iyun.lessons.v1': [lesson('l1', 'First')] });
  await page.goto(BASE + '/present.html?id=l1');
  const size = () => page.evaluate(() => ['strong', '.pr-text'].map((s) => parseFloat(getComputedStyle(document.querySelector('.pr-block ' + s)).fontSize)));
  await page.setViewportSize({ width: 1440, height: 900 });
  const start = await size();
  ok('titles and text start at 28px or more on a 1440 screen', start.every((n) => n >= 28), start.join());
  await page.click('#pr-bigger');
  const up = await size();
  ok('A+ makes both larger', up.every((n, i) => n >= start[i] + 4), start + ' to ' + up);
  await page.click('#pr-smaller');
  await page.click('#pr-smaller');
  const down = await size();
  ok('A- makes both smaller', down.every((n, i) => n <= start[i] - 4), start + ' to ' + down);
  await page.setViewportSize({ width: 360, height: 700 });
  while (await page.isEnabled('#pr-bigger') && (await size())[0] < 200 && (await page.evaluate(() => localStorage.getItem('iyun.present.size'))) !== '5') await page.click('#pr-bigger');
  ok('the largest text still fits a phone', (await wide(page)) <= 1, String(await wide(page)));
  ok('no script errors in the presentation', !page.errs.length, page.errs.join(' | '));
  await ctx.close();
});

await part('Chavruta: joining by a link', async () => {
  const owner = await open(),
    guest = await open();
  for (const [p, name] of [[owner.page, 'Owner'], [guest.page, 'Guest']]) {
    await p.goto(BASE + '/about.html');
    await p.evaluate(async (n) => fetch('/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n, email: n.toLowerCase() + '-join@example.org', password: 'a long password', ageConfirmed: true }) }), name);
  }
  const room = await owner.page.evaluate(async () => (await fetch('/api/rooms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Joined by link', mode: 'open' }) })).json());
  // the news that someone joined asks for the list again while the join's own request is still out, and that one answers first
  let joined = false,
    asked = 0;
  await guest.ctx.route('**/api/rooms/join', async (r) => {
    joined = true;
    await r.continue();
  });
  await guest.ctx.route('**/api/rooms', async (r) => {
    if (joined && r.request().method() === 'GET') {
      const n = ++asked;
      if (n === 1) await guest.page.evaluate(() => window.dispatchEvent(new CustomEvent('iyun:roomchange', { detail: { roomId: 'x' } })));
      await new Promise((d) => setTimeout(d, n === 1 ? 300 : 900));
    }
    await r.continue().catch(() => {});
  });
  await guest.page.goto(BASE + '/chavruta.html?join=' + encodeURIComponent(room.room.code));
  await guest.page.waitForFunction(() => /Joined/.test(document.getElementById('sideMsg').textContent), null, { timeout: 15000 });
  await guest.page.waitForTimeout(1200);
  ok('the list was asked for twice', asked >= 2, String(asked));
  ok('the group is open, not an empty page', (await guest.page.isVisible('#refInput')) && (await guest.page.innerText('#roomName')) === 'Joined by link', await guest.page.innerText('#app'));
  await owner.ctx.close();
  await guest.ctx.close();
});

await part('Chavruta: a new group', async () => {
  const { ctx, page } = await open();
  await page.goto(BASE + '/about.html');
  await page.evaluate(async () => fetch('/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Reader Three', email: 'three@example.org', password: 'long-enough-3', ageConfirmed: true }) }));
  await page.goto(BASE + '/chavruta.html');
  await page.waitForSelector('#createBtn');
  await page.waitForFunction(() => /No matching/.test(document.getElementById('rooms').textContent));
  // the list is slow, as it was for the auditor
  await ctx.route('**/api/rooms', async (r) => {
    if (r.request().method() === 'GET') await new Promise((d) => setTimeout(d, 3000));
    await r.continue().catch(() => {});
  });
  const create = async (name) => {
    await page.fill('#newName', name);
    await page.evaluate(() => { document.getElementById('sideMsg').textContent = ''; });
    await page.press('#newName', 'Enter');
    await page.waitForFunction(() => /Group created/.test(document.getElementById('sideMsg').textContent));
    return page.innerText('#rooms');
  };
  const list = await create('Morning seder');
  ok('the group is listed when the page says it was created', /Morning seder/.test(list) && /owner/.test(list), list);
  ok('and it is open', await page.isVisible('#inviteCode') && (await page.innerText('#roomName')) === 'Morning seder');
  await page.fill('#roomSearch', 'zzz');
  const second = await create('Evening seder');
  ok('a search left on does not hide the new group', /Evening seder/.test(second) && /Morning seder/.test(second), second);
  await page.waitForTimeout(3600);
  const settled = await page.innerText('#rooms');
  ok('both are there once, after the list has answered', settled.split('Morning seder').length === 2 && settled.split('Evening seder').length === 2, settled);
  ok('no script errors with groups', !page.errs.length, page.errs.join(' | '));
  await ctx.close();
});

await part('Bookmarks', async () => {
  const { ctx, page } = await open();
  await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=5a');
  const btn = page.locator('#bookmarkBtn');
  await page.waitForFunction(() => window.IYUN_PROGRESS && document.querySelector('.w'));
  ok('the daf bookmark says it is off', (await btn.getAttribute('aria-pressed')) === 'false', String(await btn.getAttribute('aria-pressed')));
  await btn.click();
  ok('and on', (await btn.getAttribute('aria-pressed')) === 'true' && (await btn.getAttribute('aria-label')) === 'Bookmarked');
  ok('the button in the small-screen menu agrees', await page.evaluate(() => { const q = document.getElementById('qsBookmark'); return q.getAttribute('aria-pressed') === 'true' && q.textContent === 'Bookmarked'; }));
  for (const url of ['/book.html?name=Brachot&category=Mishnah&group=Zeraim&ref=2', '/book.html?name=Mishneh%20Torah%2C%20Repentance&category=Halacha&group=Popular&ref=3']) {
    await page.goto(BASE + url);
    await page.waitForSelector('.bk-he .word, .word');
    await page.click('#bookmark');
    ok('the book reader says it too', (await page.getAttribute('#bookmark', 'aria-pressed')) === 'true');
  }
  await page.goto(BASE + '/notes.html');
  await got(page.waitForFunction(() => document.querySelectorAll('#bookmarkList li').length === 3 && document.querySelector('#bookmarkList a[href*="category=Mishnah"]')));
  const rows = await page.$$eval('#bookmarkList a', (a) => a.map((x) => [x.textContent, x.getAttribute('href')]));
  ok('My notes lists the bookmarks of both readers by name', rows.map((r) => r[0]).join(' | ') === 'Shabbos 5a | Hilchos Teshuvah 3 | Mishnah Berachos 2', JSON.stringify(rows));
  for (const [name, href] of rows) {
    await page.goto(BASE + '/' + href);
    const at = await got(page.waitForFunction((bk) => document.getElementById(bk)?.getAttribute('aria-pressed') === 'true', href.startsWith('gemara') ? 'bookmarkBtn' : 'bookmark'));
    ok(name + ' opens the bookmarked place', at, href);
  }
  await page.goto(BASE + '/notes.html');
  await page.click('button[aria-label="Remove the bookmark on Mishnah Berachos 2"]');
  ok('a bookmark can be removed', (await page.locator('#bookmarkList li').count()) === 2);
  ok('the removal is remembered for the other devices', await page.evaluate(() => {
    window.IYUN_PROGRESS.reconcileBookmarks(localStorage);
    return !JSON.parse(localStorage.getItem('iyun.book.bookmarks')).includes('Mishnah Berakhot.2');
  }));
  ok('no script errors with bookmarks', !page.errs.length, page.errs.join(' | '));
  await ctx.close();
});

await part('Names and links of book notes', async () => {
  const seed = { 'iyun.daf.notes': { 'shabbat-59b49f:3a': 'a daf note' } };
  const want = {
    'Mishnah Berakhot.2': ['Mishnah Berachos 2', 'Mishnah'],
    'Tosefta Berakhot.1': ['Tosefta Berachos 1', 'Tosefta'],
    'Jerusalem Talmud Berakhot.2a': ['Yerushalmi Berachos 3', 'Talmud Yerushalmi'],
    'Rashi on Genesis.1': ['Rashi on Bereishis 1', 'Commentaries'],
    'Bartenura on Mishnah Berakhot.1': ['Bartenura on Mishnah Berachos 1', 'Commentaries'],
    'Genesis.3': ['Bereishis 3', 'Tanach'],
  };
  for (const k in want) seed['iyun.book.' + k + '.notes'] = 'note on ' + k;
  const { ctx, page } = await open(seed);
  await page.goto(BASE + '/notes.html');
  await got(page.waitForFunction(() => document.querySelector('#list a[href*="name=Brachot"]')));
  const rows = await page.$$eval('#list .card', (c) => c.map((x) => [x.querySelector('a').textContent, x.querySelector('a').getAttribute('href'), x.querySelector('textarea').value]));
  for (const k in want) {
    const r = rows.find((x) => x[2] === 'note on ' + k) || [];
    ok(k + ' is listed as ' + want[k][0], r[0] === want[k][0], r[0]);
    ok('its link says ' + want[k][1], new URL(r[1] || '', BASE).searchParams.get('category') === want[k][1], r[1]);
    await page.goto(BASE + '/' + r[1]);
    ok('and opens the note', await got(page.waitForFunction((t) => document.getElementById('notes')?.value === t, 'note on ' + k)), r[1]);
  }
  ok('a daf note has the site’s name too', rows.some((r) => r[0] === 'Shabbos 3a'), rows.map((r) => r[0]).join(' | '));
  await page.goto(BASE + '/notes.html');
  await page.fill('#q', 'mishnah berakhot');
  ok('searching the other spelling still finds it', (await page.locator('#list .card').count()) === 2, String(await page.locator('#list .card').count()));
  await ctx.close();
});

await part('Compare: the site’s own names', async () => {
  const { ctx, page } = await open();
  for (const name of ['Rashi on Genesis', 'Rashi on Bereishis', 'Rashi on Bereishit']) {
    await page.goto(BASE + '/compare.html');
    await page.waitForSelector('#titleList option', { state: 'attached' });
    await page.fill('#pickTitle', name);
    // Safari gives the first Enter to its own open list of suggestions, so the button is pressed for a name that is on the list
    if (name === 'Rashi on Bereishis') await page.click('#pick button');
    else await page.press('#pickTitle', 'Enter');
    ok(name + ' opens Rashi on Genesis', await got(page.waitForFunction(() => /name=Rashi%20on%20Genesis/.test(document.getElementById('frameB').getAttribute('src') || ''), null, { timeout: 3000 })), await page.textContent('#pickMsg'));
  }
  await page.goto(BASE + '/compare.html');
  await page.waitForSelector('#titleList option', { state: 'attached' });
  await page.fill('#pickTitle', 'Shabbos');
  await page.click('#pick button');
  ok('Shabbos opens the daf', await got(page.waitForFunction(() => /^gemara\.html\?tractate=Shabbat/.test(document.getElementById('frameB').getAttribute('src') || ''), null, { timeout: 3000 })));
  await ctx.close();
});

// V4-034: the page styles used to wipe out the arrow of every drop-down, so it looked like a box to type in
await part('Drop-downs show their arrow', async () => {
  const names = fs.readdirSync(path.join(root, 'src/pages')).filter((f) => /<select/.test(fs.readFileSync(path.join(root, 'src/pages', f), 'utf8')));
  for (const theme of ['blue', 'light']) {
    const { ctx, page } = await open({ 'iyun.workspace.appearance.v1': { theme, themePicked: true } });
    const bare = [];
    let seen = 0;
    for (const name of names) {
      await page.goto(BASE + '/' + name);
      const r = await page.evaluate(() => {
        const all = [...document.querySelectorAll('select')].filter((e) => !e.multiple && e.size < 2);
        const no = all.filter((e) => getComputedStyle(e).appearance === 'none' && getComputedStyle(e).backgroundImage === 'none');
        return { n: all.length, no: no.map((e) => e.id || e.className) };
      });
      seen += r.n;
      if (r.no.length) bare.push(name + ' ' + r.no.join());
    }
    ok('every drop-down has its arrow in the ' + theme + ' theme', seen > 20 && !bare.length, seen + ' ' + bare.join('; '));
    await ctx.close();
  }
  const { ctx, page } = await open({});
  await page.goto(BASE + '/board.html');
  const tops = await page.$$eval('.bd-tools[aria-label="Board tools"] select', (ns) => ns.map((n) => Math.round(n.getBoundingClientRect().top)));
  ok('the board tools stand in one row', tops.length === 3 && new Set(tops).size === 1, tops.join());
  // the picker and its buttons differ in height, so their middles are compared
  const mids = await page.$$eval('.bd-tools[aria-label="Your boards"] :is(select, button)', (ns) => ns.map((n) => { const r = n.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
  ok('and the board picker with its buttons in one above it', mids.length === 4 && Math.max(...mids) - Math.min(...mids) <= 2 && mids[0] < tops[0], mids.join());
  await ctx.close();
});

await b.close();
srv.kill();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
