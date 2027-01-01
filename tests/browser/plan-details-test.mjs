// a copied passage names the source of each english text in it, and the write page's "/" menu opens at the caret inside the window, run: node tests/browser/plan-details-test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const port = await freePort(),
  BASE = 'http://127.0.0.1:' + port;
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'plan-')) }, stdio: 'ignore' });
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let failed = 0;
const ok = (n, c, d = '') => {
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage();
  await page.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (t) => (window.__copied.push(t), Promise.resolve()) } });
  });
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await page.waitForSelector('#colMain .w');
  // selects the first words of the gemara or of one comment, and presses a button of the menu that opens
  const copy = async (src, ci, button, count = 3) => {
    await page.evaluate(({ src, ci, count }) => {
      const words = [...document.querySelectorAll(src ? '.cw[data-src="' + src + '"][data-ci="' + ci + '"]' : '#colMain .w')].slice(0, count),
        r = document.createRange();
      r.setStartBefore(words[0]);
      r.setEndAfter(words[words.length - 1]);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      document.dispatchEvent(new Event('selectionchange'));
      words[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      window.__copied = [];
    }, { src, ci, count });
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.waitForFunction(() => window.__copied.length);
    return page.evaluate(() => window.__copied[0]);
  };
  const D = await page.evaluate(() => {
    const d = Object.values(window.IYUN_DAFS).find((x) => x.dafEn === 'Berakhot 2a' || /2a$/.test(x.id || '')) || Object.values(window.IYUN_DAFS)[0],
      shown = (src, i) => !!document.querySelector('.cw[data-src="' + src + '"][data-ci="' + i + '"]'),
      list = (src) => d[src].map((c, i) => ({ i, en: c.en, credit: c.enCredit })).filter((c) => c.en && c.credit && shown(src, c.i));
    return { gemara: d.translations[0].credit, comments: [...list('rashi').map((c) => ({ ...c, src: 'rashi' })), ...list('tosafot').map((c) => ({ ...c, src: 'tosafot' }))] };
  });
  const g = await copy('', 0, 'Copy both');
  ok('copied Gemara names its translation', !!D.gemara && g.includes('English: ' + D.gemara), g);
  const other = [...new Map(D.comments.filter((c) => c.credit !== D.gemara).map((c) => [c.credit, c])).values()];
  ok('there are comments by other translators to try', other.length >= 2, JSON.stringify(D.comments.map((c) => c.credit)));
  for (const c of other) {
    const t = await copy(c.src, c.i, 'Copy both');
    ok('a copied ' + c.src + ' names its own source (' + c.credit + '), not the Gemara’s', t.includes('English: ' + c.credit) && !t.includes(D.gemara), t.slice(-200));
  }
  // a whole comment, its repeated words included, from the band over the columns into the column
  const long = await page.evaluate(() => {
    const d = Object.values(window.IYUN_DAFS)[0];
    for (const src of ['rashi', 'tosafot'])
      for (let i = 0; i < d[src].length; i++) {
        const words = (d[src][i].dh + ' ' + (d[src][i].text || '')).split(/\s+/).filter(Boolean),
          nodes = [...document.querySelectorAll('.cw[data-src="' + src + '"][data-ci="' + i + '"]')];
        if (new Set(words).size < words.length && nodes.length === words.length && nodes[0].closest('#dafTop') && !nodes[nodes.length - 1].closest('#dafTop')) return { src, i, n: words.length, text: words.join(' ') };
      }
    return null;
  });
  ok('a comment that runs from the top lines into its column was found', !!long);
  if (long) {
    const t = await copy(long.src, long.i, 'Copy selection', long.n);
    ok('all of its words are copied, in order, and nothing of the other commentary', t.split('\n')[0] === long.text, t.slice(0, 300) + ' / ' + long.text.slice(0, 300));
  }
  ok('Hebrew alone claims no translation', !/English:/.test(await copy('', 0, 'Copy selection')));

  // sharing says whose translation it is, as copying does
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: (d) => (window.__copied.push(d.text), Promise.resolve()) });
  });
  const shared = await copy('', 0, 'Share');
  ok('a shared passage names its translation', shared.includes('English: ' + D.gemara), shared);

  // a book: each copy names the edition of what was copied, and not of the language left out
  const reader = page.url();
  await page.goto(BASE + '/book.html?name=Genesis&category=Tanach&ref=1');
  await page.waitForSelector('.bk-row .bk-he');
  const bookCopy = async (button) => {
    await page.evaluate(() => {
      const r = document.createRange();
      r.selectNodeContents(document.querySelector('.bk-row .bk-he'));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      document.dispatchEvent(new Event('selectionchange'));
      document.querySelector('.bk-row .bk-he').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      window.__copied = [];
    });
    await page.getByRole('button', { name: button, exact: true }).click();
    await page.waitForFunction(() => window.__copied.length);
    return page.evaluate(() => window.__copied[0]);
  };
  const he = await bookCopy('Copy selection'),
    en = await bookCopy('Copy translation'),
    both = await bookCopy('Copy both');
  ok('copied Hebrew of a book names its Hebrew edition only', /\nHebrew: .*CC-BY-SA/.test(he) && !/English:/.test(he), he.slice(-250));
  ok('a copied translation names the translation only', /\nEnglish: .*1917/.test(en) && !/Hebrew:/.test(en), en.slice(-250));
  ok('copying both names both', /Hebrew: .*English: /.test(both), both.slice(-300));
  await page.goto(reader);
  await page.waitForSelector('#colMain .w');

  // a word goes from the page to Word Lab, and into Chazarah once it has a meaning (IY-T194)
  const wordAt = async (sel, count, button) => {
    await page.evaluate(({ sel, count }) => {
      const words = [...document.querySelectorAll(sel)].slice(0, count),
        r = document.createRange();
      r.setStartBefore(words[0]);
      r.setEndAfter(words[count - 1]);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      document.dispatchEvent(new Event('selectionchange'));
      words[0].dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    }, { sel, count });
    await page.getByRole('button', { name: 'Copy selection', exact: true }).waitFor();
    const b = page.getByRole('button', { name: button, exact: true });
    if (!(await b.count())) return null;
    await b.click();
    return page.textContent('#toast');
  };
  ok('one word of the daf can be saved', /^Saved to your words/.test((await wordAt('#colMain .w', 1, 'Save word')) || ''));
  ok('a second press says it is there already', /^Already/.test((await wordAt('#colMain .w', 1, 'Save word')) || ''));
  ok('a long passage is not offered as a word', (await wordAt('#colMain .w', 8, 'Save word')) === null);
  const kept = await page.evaluate(() => window.IYUN_WORDS.list());
  await page.goto(BASE + '/wordlab.html');
  await page.waitForSelector('#wl-list li, .wl-list li, main li');
  const row = page.locator('main li', { hasText: 'No meaning yet' });
  ok('Word Lab shows it once, without a meaning, and links to the daf', kept.length === 1 && (await row.count()) === 1 && /daf=2a/.test(await row.locator('a').first().getAttribute('href')), JSON.stringify(kept));
  ok('it is not offered for practice before it has one', (await row.getByRole('button', { name: /^Practise/ }).count()) === 0);
  await row.getByRole('button', { name: /^Edit/ }).click();
  await page.fill('main li input[type=text]', 'from when');
  await page.getByRole('button', { name: /^Save changes/ }).click();
  await page.locator('main li', { hasText: 'from when' }).first().getByRole('button', { name: /^Practise, make a card/ }).click();
  ok('with a meaning it becomes a Chazarah card', /In Chazarah: 1 card/.test(await page.locator('main li', { hasText: 'from when' }).first().textContent()));
  await page.goto(BASE + '/book.html?name=Genesis&category=Tanach&ref=1');
  await page.waitForSelector('.bk-row .word');
  ok('a word of a book can be saved too', /^Saved to your words/.test((await wordAt('.bk-row .word', 1, 'Save word')) || '') && (await page.evaluate(() => { const w = window.IYUN_WORDS.list().pop(); return !/[\u0591-\u05AF]/.test(w.head) && /^book\.html\?/.test(w.source.url); })));
  await page.goto(reader);
  await page.waitForSelector('#colMain .w');

  // names and titles
  const title = () => page.title();
  ok('the tab names the daf', (await title()) === 'Berachos 2a · Iyun', await title());
  ok('the markup download is not offered to someone who marked nothing', await page.$eval('#exportMarkup', (b) => b.hidden && !b.offsetParent));
  const key = await page.$eval('#colMain .w', (w) => w.dataset.key);
  await page.evaluate((key) => {
    const all = JSON.parse(localStorage.getItem('iyun.daf.marks.v4') || '{}'),
      id = Object.values(window.IYUN_DAFS)[0].id;
    all[id] = Object.assign({}, all[id], { [key]: null });
    localStorage.setItem('iyun.daf.marks.v4', JSON.stringify(all));
  }, key);
  await page.reload();
  await page.waitForSelector('#colMain .w');
  ok('it is offered once they have', !(await page.$eval('#exportMarkup', (b) => b.hidden)));
  await page.$eval('#exportMarkup', (b) => b.click());
  const hint = await page.textContent('#annotationHint'),
    word = (await page.textContent('#colMain .w')).trim();
  ok('and its message names the word, not an internal id', hint.includes(word) && !/first: |\b[mg]\d+\b/.test(hint), hint);
  let let_through;
  const held = new Promise((r) => (let_through = r));
  await page.route('**/texts/daf/**', async (r) => (await held, r.continue()));
  await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=40a', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  ok('while a daf loads nothing says 2a and the picker has a name', (await page.textContent('#railDaf')) === '' && /Loading|Shabbos/.test(await page.textContent('#readerMenuToggle')));
  let_through();
  await page.waitForFunction(() => document.title === 'Shabbos 40a · Iyun', null, { timeout: 15000 }).catch(() => {});
  ok('then the tab names it', (await title()) === 'Shabbos 40a · Iyun', await title());
  await page.unroute('**/texts/daf/**');

  if (fs.existsSync(path.join(root, 'texts/names.json'))) {
    await page.evaluate(() => localStorage.removeItem('iyun.reading-history.v1'));
    for (const q of ['name=Berakhot&category=Mishnah&ref=1', 'name=Mishnah%20Berakhot&category=Tanach&ref=1', 'name=Mishnah%20Berakhot&category=Library&ref=1']) {
      await page.goto(BASE + '/book.html?' + q);
      await page.waitForFunction(() => window.IYUN_PROGRESS.history().length && Date.now() - window.IYUN_PROGRESS.history()[0].at < 3000 && / 1 · Iyun/.test(document.title));
      await page.waitForTimeout(200);
    }
    const list = await page.evaluate(() => window.IYUN_PROGRESS.history());
    ok('one Mishnah chapter opened three ways is one line in the recent list', list.length === 1 && list[0].category === 'Mishnah', JSON.stringify(list));
    await page.goto(BASE + '/index.html#search');
    await page.fill('#searchInput', 'Shekalim');
    const rows = () => page.evaluate(() => [...document.querySelectorAll('#searchResults [aria-label="Books"] a')].map((a) => a.textContent));
    await page.waitForFunction(() => /שקלים/.test(document.getElementById('searchResults').textContent)).catch(() => {});
    const he = await rows();
    ok('the Mishnah and Tosefta of Shekalim have their own Hebrew names', he.some((t) => /משנה שקלים/.test(t)) && he.some((t) => /תוספתא שקלים/.test(t)), JSON.stringify(he));
  }

  for (const [w, h] of [[1280, 800], [390, 800], [390, 420]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(BASE + '/write.html');
    const line = page.locator('.wr-text').last();
    await line.click();
    await page.keyboard.type('Before');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/');
    await page.waitForTimeout(400); // firefox scrolls the line into view after the key press
    const at = await page.evaluate(() => {
      const m = document.getElementById('wrMenu').getBoundingClientRect(),
        t = document.activeElement.getBoundingClientRect(),
        c = getSelection().getRangeAt(0).getBoundingClientRect(),
        k = c.height ? c : t;
      return { top: m.top, bottom: m.bottom, left: m.left, right: m.right, cTop: k.top, cBottom: k.bottom, cLeft: k.left, w: document.documentElement.clientWidth, h: innerHeight };
    });
    const gap = Math.min(Math.abs(at.top - at.cBottom), Math.abs(at.cTop - at.bottom));
    ok(`the "/" menu is within 8 px of the caret at ${w}x${h}`, gap <= 8, JSON.stringify(at));
    ok(`and inside the window at ${w}x${h}`, at.top >= 0 && at.bottom <= at.h && at.left >= 0 && at.right <= at.w, JSON.stringify(at));
  }
  // the page moves under an open menu
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.evaluate(() => {
    document.body.style.paddingTop = '200px';
    window.dispatchEvent(new Event('resize'));
  });
  await page.waitForTimeout(100);
  const moved = await page.evaluate(() => {
    const m = document.getElementById('wrMenu').getBoundingClientRect(),
      r = getSelection().getRangeAt(0).getBoundingClientRect(),
      k = r.height ? r : document.activeElement.getBoundingClientRect();
    return Math.min(Math.abs(m.top - k.bottom), Math.abs(k.top - m.bottom));
  });
  ok('an open menu follows its line when the page moves', moved <= 8 && !errors.length, moved + ' ' + errors);
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? failed + ' failed' : 'all passed');
process.exitCode = failed ? 1 : 0;
