// the citation flow a student uses to reach an assigned daf: home search resolves "Berachos 46a" in every spelling, the link opens that daf, reload keeps it, Back/Forward walk between dapim, a daf or section that does not exist says so, and other texts keep their own numbering run: node tests/browser/cite-test.mjs (needs the built library + playwright, like the smoke test)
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
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'cite-'));
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const search = async (q) => {
    await page.goto(BASE + '/index.html');
    await page.click('#searchToggle');
    await page.fill('#searchInput', q);
    await page.waitForTimeout(1200);
    return page.$$eval('#searchResults [role=option]', (a) =>
      a.map((x) => ({ href: x.getAttribute('href'), text: x.innerText }))
    );
  };
  const where = () =>
    page.evaluate(() => {
      const p = new URLSearchParams(location.search);
      return p.get('tractate') + ' ' + p.get('daf');
    });
  const head = () => page.evaluate(() => document.querySelector('#headDaf')?.innerText || '');

  console.log('citation search');
  for (const q of ['Berachos 46a', 'Berakhot 46a', 'Brachot 46a', 'ברכות מו ע״א', 'ברכות מו ע"א']) {
    const r = await search(q);
    ok(
      `"${q}" offers the daf first`,
      r[0]?.href === 'gemara.html?tractate=Berakhot&daf=46a',
      JSON.stringify(r[0])
    );
  }
  const alone = await search('ברכות');
  ok(
    'Hebrew tractate name alone surfaces the Bavli tractate first',
    alone[0]?.href === 'gemara.html?tractate=Berakhot&daf=2a',
    JSON.stringify(alone[0])
  );
  ok(
    'and the other Brachot books stay listed with their kind',
    alone.some((x) => /Mishnah/.test(x.text)) && alone.some((x) => /Yerushalmi/.test(x.text))
  );
  const bad = await search('Berachos 99a');
  ok(
    'a daf that does not exist is explained, with the last one offered',
    /no 99a/.test(await page.textContent('#searchResults')) &&
      /gemara\.html\?tractate=Berakhot&daf=64a$/.test(bad[0]?.href || ''),
    JSON.stringify(bad[0])
  );
  await search('zzzqq');
  ok(
    'no results says so and still offers the full-text search',
    /No book matches/.test(await page.textContent('#searchHint')) &&
      (await page.$$('#searchResults [role=option]')).length === 1
  );
  const mish = await search('Brachot 1');
  ok(
    'a Mishnah-style cite does not hide the Mishnah book',
    mish.some((x) => /category=Mishnah/.test(x.href))
  );

  console.log('chapter and verse cites in the other books');
  const gen = await search('Genesis 1:3');
  ok(
    '"Genesis 1:3" goes to Bereishit chapter 1, verse 3',
    gen[0]?.href === 'book.html?name=Bereishit&category=Tanach&group=Torah&ref=1&seg=3',
    JSON.stringify(gen[0])
  );
  await page.click('#searchResults [role=option]');
  await page.waitForSelector('.verse');
  await page.waitForTimeout(600);
  const sel = await page.evaluate(() => [
    document.querySelector('h1')?.innerText,
    [...document.querySelectorAll('.w.selected, .verse .selected')].map(
      (w) => w.closest('.verse').dataset.segment
    )[0],
  ]);
  ok(
    'the book opens on that chapter with verse 3 picked',
    /BEREISHIT 1$/.test(sel[0]) && sel[1] === '2',
    JSON.stringify(sel)
  );
  const heb = await search('תהילים כג');
  ok(
    'a Hebrew chapter ("תהילים כג") goes to Tehillim 23',
    heb[0]?.href === 'book.html?name=Tehillim&category=Tanach&group=Ketuvim&ref=23',
    JSON.stringify(heb[0])
  );
  const mc = await search('Mishnah Brachot 2');
  ok(
    '"Mishnah Brachot 2" is a Mishnah chapter, not a mistyped daf',
    mc[0]?.href === 'book.html?name=Brachot&category=Mishnah&group=Zeraim&ref=2' &&
      !/no 1a|runs from/.test(await page.textContent('#searchResults')),
    JSON.stringify(mc[0])
  );
  const sam = await search('1 Samuel 3');
  ok(
    '"1 Samuel 3" is Shmuel I',
    /name=Shmuel%20I&/.test(sam[0]?.href || ''),
    JSON.stringify(sam[0])
  );

  console.log('a commentator before the cite (ml-49) and one answer per place (ml-50)');
  const tos = await search('tosafot berakhot 2a');
  ok(
    '"tosafot berakhot 2a" opens Berakhot 2a, where Tosafot is printed',
    tos[0]?.href === 'gemara.html?tractate=Berakhot&daf=2a' && /Tosafot/.test(tos[0]?.text || ''),
    JSON.stringify(tos[0])
  );
  const rgen = await search('rashi bereishit 1');
  ok(
    '"rashi bereishit 1" offers Rashi on Genesis 1 first',
    rgen[0]?.href === 'book.html?name=Rashi%20on%20Genesis&category=Library&ref=1',
    JSON.stringify(rgen[0])
  );
  await page.click('#searchResults [role=option]');
  await page.waitForSelector('.verse', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
  const side = await page.textContent('#sideTitle').catch(() => '');
  ok(
    'and that link opens Rashi on Genesis with its text and no missing-section notice',
    /Rashi/.test(side) && (await page.$$('.verse')).length > 0 && !(await page.$('#refNotice')),
    side
  );
  await search('ramban bereishit 1');
  await page.click('#searchResults [role=option]');
  await page.waitForTimeout(1500);
  ok(
    '"ramban bereishit 1" opens chapter 1, not the introduction',
    !(await page.$('#refNotice')) && /ref=Text|ref=1/.test(page.url()),
    page.url()
  );
  await search('berachos 2a');
  await page.waitForTimeout(1500);
  ok(
    'a cite with a Go to does not also print an empty text search',
    !/No matches in the Talmud text|Searching the English translations/.test(await page.textContent('#searchResults'))
  );
  const ram = await search('ramban');
  const ramRows = ram.filter((x) => /^Ramban \(/.test(x.text)).map((x) => x.text.split('\n')[0]);
  ok(
    'two Ramban rows in one category say which group each is',
    ramRows.length < 2 || new Set(ramRows).size === ramRows.length,
    JSON.stringify(ramRows)
  );

  console.log('works found by the names people use (ml-24)');
  const firstBook = async (q) => {
    await search(q);
    await page.waitForTimeout(1500);
    return page.$$eval('#searchResults [role=group][aria-label=Books] [role=option]', (a) => a.map((x) => x.innerText.split('\n')[0]));
  };
  ok('"tanya" puts Likutei Amarim first', (await firstBook('tanya'))[0] === 'Likutei Amarim');
  ok('"hilchos shabbos" puts the Mishneh Torah laws of Shabbos first', (await firstBook('hilchos shabbos'))[0] === 'Hilchos Shabbos');
  ok('"orach chaim" puts the Shulchan Arukh volume first', /Orach Chayim/.test((await firstBook('orach chaim'))[0] || ''));
  ok('"שולחן ערוך" puts the Shulchan Arukh first', (await firstBook('שולחן ערוך'))[0] === 'Shulchan Arukh');
  const chumash = await firstBook('chumash');
  // rows show the reader's display names (bereishis, shemos), the catalog keys stay bereishit, shemot
  ok('"chumash" lists the five books of the Torah in order', JSON.stringify(chumash.slice(0, 5)) === JSON.stringify(['Bereishis', 'Shemos', 'Vayikra', 'Bamidbar', 'Devarim']), JSON.stringify(chumash));
  ok('"onkelos" finds the Torah books it is read in', (await firstBook('onkelos'))[0] === 'Bereishis');
  for (const q of ['avot de rabbi natan', "avos d'rabbi nosson", 'אבות דרבי נתן'])
    ok('"' + q + '" finds Avot D’Rabbi Natan', (await firstBook(q))[0] === "Avot D'Rabbi Natan");
  // a basic work the library lacks says so in one line, with no unrelated books (ml-52)
  for (const q of ['chovos halevavos', 'chofetz chaim', 'igros moshe', 'minchat chinuch', 'ketzos']) {
    await search(q);
    await page.waitForTimeout(1500);
    const line = await page.$eval('#searchResults [role=group][aria-label="Not in the library"]', (g) => g.innerText).catch(() => '');
    ok('"' + q + '" says it is not in the library yet', /not in the library yet/.test(line), line);
    const rows = await page.$$eval('#searchResults [role=group][aria-label=Books] [role=option]', (a) => a.map((x) => x.innerText.split('\n')[0]));
    ok('"' + q + '" shows only books about it', rows.every((t) => /Chafetz Chaim|Chovot|Igros|Minchas Chinuch|Ketzos/.test(t)), JSON.stringify(rows));
  }
  for (const [q, href] of [
    ['rambam teshuva 3', 'book.html?name=Mishneh%20Torah%2C%20Repentance&category=Library&group=&ref=3'],
    ['orach chaim 1', 'book.html?name=Shulchan%20Arukh%2C%20Orach%20Chayim&category=Library&group=&ref=1'],
    ['shulchan aruch oc 1', 'book.html?name=Shulchan%20Arukh%2C%20Orach%20Chayim&category=Library&group=&ref=1'],
    // a weekly portion opens the chumash where it starts
    ['vayigash', 'book.html?name=Bereishit&category=Tanach&group=Torah&ref=44&seg=18'],
    ['פרשת לך לך', 'book.html?name=Bereishit&category=Tanach&group=Torah&ref=12&seg=1'],
  ]) {
    await search(q);
    await page.waitForTimeout(2500);
    const go = await page.$$eval('#searchResults [role=group][aria-label="Go to"] [role=option]', (a) => a.map((x) => x.getAttribute('href')));
    ok('"' + q + '" offers a checked Go to', go[0] === href, JSON.stringify(go));
  }
  await search('rambam teshuva 99');
  await page.waitForTimeout(2500);
  ok('a section the edition does not have gets no Go to', !(await page.$('#searchResults [role=group][aria-label="Go to"]')));

  const hd = await search('ברכות מו');
  ok(
    '"ברכות מו" is daf 46a, not a Mishnah chapter 46',
    hd[0]?.href === 'gemara.html?tractate=Berakhot&daf=46a' &&
      !hd.some((x) => /chapter 46/.test(x.text)),
    JSON.stringify(hd[0])
  );
  const gm = await search('גמרא');
  ok(
    'a short Hebrew word does not fuzzy-match an unrelated book',
    !gm.some((x) => /Tevat Gome|תיבת גמא/.test(x.text)),
    JSON.stringify(gm.slice(0, 2))
  );

  console.log('opening and moving');
  await search('Berachos 46a');
  await page.click('#searchResults [role=option]');
  await page.waitForSelector('#colMain .w');
  ok(
    'the link opens 46a',
    (await where()) === 'Berakhot 46a' && (await head()) === 'מו.',
    await where()
  );
  await page.reload();
  await page.waitForSelector('#colMain .w');
  ok('reload stays on 46a', (await where()) === 'Berakhot 46a');
  await page.goto(BASE + '/gemara.html?tractate=Berachos&daf=46a');
  await page.waitForSelector('#colMain .w');
  ok(
    'a direct link with another spelling opens the same daf, address bar corrected',
    (await where()) === 'Berakhot 46a' && (await head()) === 'מו.',
    await where()
  );
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=45b');
  await page.waitForSelector('#colMain .w');
  await page.click('#railNext');
  await page.waitForTimeout(600);
  ok('45b then next goes to 46a', (await where()) === 'Berakhot 46a');
  await page.click('#railNext');
  await page.waitForTimeout(600);
  ok('and on to 46b', (await where()) === 'Berakhot 46b');
  await page.goBack();
  await page.waitForTimeout(600);
  ok('Back returns to 46a', (await where()) === 'Berakhot 46a' && (await head()) === 'מו.');
  await page.goBack();
  await page.waitForTimeout(600);
  ok(
    'Back again returns to 45b, the head shows the colon for amud b',
    (await where()) === 'Berakhot 45b' && (await head()) === 'מה:'
  );
  await page.goForward();
  await page.waitForTimeout(600);
  ok('Forward goes to 46a', (await where()) === 'Berakhot 46a');
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=99a');
  await page.waitForSelector('#colMain .w');
  // the notice comes from a timer after the page starts, so wait for it instead of reading it the moment the text is there
  await page
    .waitForFunction(() => /99a is not in this edition/.test(document.getElementById('toast').textContent), null, { timeout: 5000 })
    .catch(() => {});
  ok(
    'a daf link out of range says so instead of silently opening another',
    /99a is not in this edition/.test(await page.textContent('#toast'))
  );

  console.log('picker shows where a chapter starts');
  await page.goto(BASE + '/gemara.html?tractate=Shabbat&daf=20b');
  await page.waitForSelector('#colMain .w');
  const opts = await page.$$eval('#dafPicker option', (o) => o.map((x) => x.textContent));
  ok(
    'a daf that opens a chapter says so in the picker, the next one does not',
    opts.includes('Shabbat 20b · new chapter: במה') && opts.includes('Shabbat 21a'),
    JSON.stringify(opts.slice(36, 40))
  );

  console.log('a shared phrase link');
  const strip = () =>
    page.evaluate(() =>
      document.querySelector('#xlText .xl-meta, #xlText')?.innerText.replace(/\s+/g, ' ')
    );
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=46a&phrase=5');
  await page.waitForSelector('#colMain .w');
  await page.waitForTimeout(1000);
  // A source segment keeps its number even if editorial markup subdivides it.
  // Verify the canonical segment anchor and exact rendered range, not mutable draft English.
  const selection = () => page.evaluate(() => {
    const reader = window.IYUN_READER;
    const segment = reader.segment();
    const range = reader.range();
    const daf = reader.daf();
    const words = reader.tokens();
    const anchor = words[daf.translations[segment]?._range?.[0]]?.key;
    const active = [...document.querySelectorAll('#colMain .xl-active[data-key]')].map(w => w.dataset.key);
    const params = new URL(location.href).searchParams;
    return { segment, range, anchor, active, phrase: params.get('phrase'), rangeParam: params.get('range') };
  });
  const fifth = await selection();
  ok(
    '?phrase=5 opens on canonical segment five and highlights its starting word',
    fifth.segment === 4 && fifth.phrase === '5' && Boolean(fifth.anchor) && fifth.active.includes(fifth.anchor) &&
      fifth.range !== null && fifth.rangeParam === String(fifth.range + 1),
    JSON.stringify(fifth)
  );
  await page.click('#colMain .w >> nth=100');
  await page.waitForTimeout(400);
  const tapped = await page.evaluate(() => new URLSearchParams(location.search).get('phrase'));
  ok('tapping another phrase puts its number in the address', tapped === '4', tapped);
  const tappedText = await strip();
  const tappedSelection = await selection();
  await page.reload();
  await page.waitForSelector('#colMain .w');
  await page.waitForTimeout(1000);
  // the same phrase, whatever the draft explanation says today (the wording of the drafts changes as they are revised)
  const reloadedSelection = await selection();
  ok('a reload keeps that phrase and the exact independently numbered draft range',
    (await strip()) === tappedText && tappedSelection.segment === 3 &&
    tappedSelection.range !== null && tappedSelection.rangeParam === String(tappedSelection.range + 1) &&
    tappedSelection.active.length > 0 && JSON.stringify(reloadedSelection) === JSON.stringify(tappedSelection),
    JSON.stringify({ tappedSelection, reloadedSelection }));
  await page.click('#railNext');
  await page.waitForTimeout(600);
  ok(
    'the next daf does not carry the phrase number over',
    !(await page.evaluate(() => location.search.includes('phrase')))
  );
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=46a&phrase=99');
  await page.waitForSelector('#colMain .w');
  await page.waitForTimeout(800);
  ok('a phrase that does not exist says so', /no phrase 99/.test(await page.textContent('#toast')));

  console.log('recently opened');
  // earlier checks opened other dapim, in the old list and in the reading history that the home page now reads
  await page.evaluate(() => {
    localStorage.removeItem('iyun.recent.v1');
    localStorage.removeItem('iyun.reading-history.v1');
  });
  for (const d of ['2a', '46a', '47b']) {
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=' + d);
    await page.waitForSelector('#colMain .w');
    await page.waitForTimeout(300);
  }
  await page.goto(BASE + '/index.html');
  await page.waitForSelector('.recent-row a');
  const recent = await page.$$eval('.recent-row a', (a) =>
    a.map((x) => [x.textContent, x.getAttribute('href')])
  );
  ok(
    'home lists the dapim opened before the one it offers to continue, newest first',
    JSON.stringify(recent.map((r) => r[0])) === JSON.stringify(['Berachos 46a', 'Berachos 2a']) &&
      /Berachos 47b/.test(await page.textContent('.resume-card')),
    JSON.stringify(recent)
  );
  await page.click('.recent-row a');
  await page.waitForSelector('#colMain .w');
  ok('a recent link opens that daf', (await where()) === 'Berakhot 46a', await where());

  console.log('other texts keep their own numbering');
  const book = async (q) => {
    await page.goto(BASE + '/book.html?' + q);
    await page.waitForTimeout(1500);
    return page.evaluate(() => ({
      h1: document.querySelector('h1')?.innerText || '',
      note: document.getElementById('refNotice')?.innerText || '',
    }));
  };
  let r = await book('name=Brachot&category=Mishnah&group=Zeraim&ref=2');
  ok('Mishnah Brachot ref 2 is chapter 2', /BRACHOT 2$/.test(r.h1) && !r.note, JSON.stringify(r));
  r = await book('name=Brachot&category=Mishnah&group=Zeraim&ref=46a');
  ok(
    'a Bavli daf is not forced onto Mishnah: it says there is no such section',
    /no section/.test(r.note) && /BRACHOT 1$/.test(r.h1),
    JSON.stringify(r)
  );
  r = await book('name=Brachot&category=Talmud%20Yerushalmi&group=Zeraim&ref=46a');
  ok('nor onto the Yerushalmi', /no section/.test(r.note), JSON.stringify(r));
  // "6:2" in the Yerushalmi is halachah 2, which is several lines into the chapter
  await page.goto(BASE + '/book.html?name=Brachot&category=Talmud%20Yerushalmi&group=Zeraim&ref=6&halakhah=2');
  await page.waitForFunction(() => /&seg=\d+/.test(location.search));
  ok('a halachah of the Yerushalmi opens at its first line', await page.evaluate(() => { const at = Number(new URLSearchParams(location.search).get('seg')); const row = document.querySelectorAll('.bk-row')[at - 1]; return at > 2 && /בירך על פירות האילן/.test(row.textContent.replace(/[\u0591-\u05C7\u200d]/g, '')); }), page.url());
  r = await book('name=Bereishit&category=Tanach&ref=99');
  ok('a Tanach chapter that does not exist says so', /no section/.test(r.note), JSON.stringify(r));
  r = await book('name=Siddur%20Ashkenaz&category=Tefilla');
  ok(
    'Siddur opens on a named prayer, not a daf',
    /Modeh Ani/i.test(r.h1) && !r.note,
    JSON.stringify(r)
  );
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log('\n' + (failed ? failed + ' failed, ' : 'All ') + total + ' checks passed');
process.exit(failed ? 1 : 0);
