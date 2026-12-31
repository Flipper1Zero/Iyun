// the index of tanach and mishnah: plain typing finds a pointed verse on its own line, words read otherwise than written are found both ways, only the books in the folder are listed, and when the library is built also a few places in the real texts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadBooks, buildBooksIndex, writeIndex, linesOfVerse } from '../../scripts/build/build-search-index.mjs';
const S = createRequire(import.meta.url)('../../src/js/daf-search.js'), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let n = 0;
const at0 = async (e, q) => (await run(e, q, 5000)).filter((h) => h.kind === 'Tanach').length;
const ok = (name, v, d) => (assert.ok(v, name + (d ? ': ' + d : '')), n++, console.log('  ✓ ' + name));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-books-'));
const engine = (dir) => S.createSearch(dir + '/', async (f) => JSON.parse(fs.readFileSync(f, 'utf8')), 'books');
const run = async (e, q, k = 50) => (await e.search(q)).more(k);
try {
  fs.mkdirSync(path.join(tmp, 'texts/b'), { recursive: true });
  const put = (file, title, categories, he) => fs.writeFileSync(path.join(tmp, 'texts/b', file + '.json'), JSON.stringify({ title, heTitle: '', categories, he, en: [], heV: { title: 'Made up edition' } }));
  put('m', 'Mishnah Test', ['Mishnah', 'Seder Zeraim'], [['אָמַר (שם) רַבִּי. וְהָלַךְ לוֹ']]);
  put('t', 'Test', ['Tanakh', 'Torah'], [['', 'וַיֵּ֣לֶךְ אֶת־הָאִ֗ישׁ (הוצא) [הַיְצֵ֣א] אִתָּ֑ךְ {פ}'], ['דָּבָ֥ר אַחֵֽר׃']]);
  put('c', 'Rashi on Test', ['Tanakh', 'Rishonim', 'Rashi'], [['את האיש']]);
  put('gone', 'Withheld', ['Tanakh', 'Torah'], [['את האיש']]);
  fs.writeFileSync(path.join(tmp, 'texts/names.json'), JSON.stringify({ books: { 'Mishnah Test': 'm', Test: 't', 'Rashi on Test': 'c', Missing: 'nofile' } }));
  const books = loadBooks(tmp);
  ok('tanach comes first, commentaries and withheld books are left out', books.map((b) => b.title).join() === 'Test,Mishnah Test', books.map((b) => b.title).join());
  const dir = path.join(tmp, 'index');
  writeIndex(buildBooksIndex(books), dir);
  const e = engine(dir);
  let hits = await run(e, 'את האיש');
  ok('plain typing finds the pointed verse once, on its own line', hits.length === 1 && hits[0].tractate === 'Test' && hits[0].daf === '1:2' && hits[0].kind === 'Tanach' && hits[0].edition === 'Made up edition', JSON.stringify(hits));
  hits = await run(e, 'האיש היצא אתך');
  ok('a phrase runs over a word as it is read', hits.length === 1 && hits[0].source === 'TEXT' && hits[0].snippet.match.includes('[היצא]'), JSON.stringify(hits));
  hits = await run(e, 'האיש הוצא אתך');
  ok('and as it is written, which is said', hits.length === 1 && hits[0].source === 'WRITTEN' && hits[0].snippet.match.includes('(הוצא)'), JSON.stringify(hits));
  ok('the two forms do not run together', !(await run(e, 'הוצא היצא')).length);
  ok('a paragraph mark is not a word of the verse', linesOfVerse({ line: 'אָב {ס}' }, 'Tanach')[0] === 'אב');
  hits = await run(e, 'והלך לו');
  ok('a mishnah is found', hits.length === 1 && hits[0].kind === 'Mishnah' && hits[0].daf === '1:1');
  ok('words that are not there are not found', !(await run(e, 'אין כאן')).length);
  // a file that does not load in the middle of a search
  {
    put('long', 'Long', ['Tanakh', 'Torah'], [Array.from({ length: 3000 }, (x, i) => 'כי טוב ' + 'אבגדהוזחטי'[i % 10] + 'ש')]);
    fs.writeFileSync(path.join(tmp, 'texts/names.json'), JSON.stringify({ books: { Long: 'long' } }));
    const far = path.join(tmp, 'far');
    writeIndex(buildBooksIndex(loadBooks(tmp)), far);
    let down = false, asked = 0;
    const loose = S.createSearch(far + '/', async (f) => { asked++; if (down && /\/t\/0\/1[2-5]\.json$/.test(f)) throw new Error('offline'); return JSON.parse(fs.readFileSync(f, 'utf8')); }, 'books');
    const r = await loose.search('כי טוב'), got = (await r.more(100)).map((h) => h.daf);
    down = true;
    let threw = 0;
    for (let i = 0; i < 2; i++) await r.more(4000).catch(() => threw++);
    down = false;
    while (!r.done) got.push(...(await r.more(150)).map((h) => h.daf));
    ok('a file that does not load is not asked for at every place', asked < 80, String(asked));
    ok('a lost connection loses no match', threw === 2 && got.length === 3000 && got.every((d, i) => d === '1:' + (i + 1)), threw + ' ' + got.length);
  }
  if (fs.existsSync(path.join(root, 'texts/search-books/manifest.json'))) {
    const real = engine(path.join(root, 'texts/search-books')), m = await real.manifest(), at = async (q) => (await run(real, q)).map((h) => h.tractate + ' ' + h.daf);
    ok('the built index holds the 39 books of tanach and 63 of mishnah', m.tractates.filter((t) => t.kind === 'Tanach').length === 39 && m.tractates.filter((t) => t.kind === 'Mishnah').length === 63);
    ok('every book says its edition', m.tractates.every((t) => t.edition));
    ok('shema yisrael', (await at('שמע ישראל יהוה אלהינו יהוה אחד')).join() === 'Deuteronomy 6:4', (await at('שמע ישראל יהוה אלהינו יהוה אחד')).join());
    ok('a common pair is found in many verses, each once', await at('ויאמר אליו').then((a) => a.length === 50 && new Set(a).size === 50));
    ok('the first mishnah', (await at('מאימתי קורין את שמע בערבית')).join() === 'Mishnah Berakhot 1:1');
    ok('a word read otherwise than written, in Genesis 8:17', (await at('על הארץ היצא אתך')).join() === 'Genesis 8:17' && (await at('על הארץ הוצא אתך')).join() === 'Genesis 8:17');
    ok('an invisible character inside a word does not hide it', (await at('לא תרצח')).join() === 'Exodus 20:13,Deuteronomy 5:17' && (await at('אם אשכחך ירושלם')).join() === 'Psalms 137:5', (await at('לא תרצח')).join() + ' / ' + (await at('אם אשכחך ירושלם')).join());
    // what the index finds is what reading every line finds
    const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8')).books;
    for (const q of ['כי טוב', 'ירושלם', 'בית המקדש', 'רבי עקיבא אומר']) {
      const want = [];
      for (const t of m.tractates) JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names[t.title] + '.json'), 'utf8')).he.forEach((c, i) => c.forEach((v, j) => linesOfVerse({ line: v }, t.kind).some((x) => S.findPhrase(S.normalize(x), q) >= 0) && want.push(t.title + ' ' + (i + 1) + ':' + (j + 1))));
      const got = (await run(real, q, 5000)).map((h) => h.tractate + ' ' + h.daf);
      ok('the index finds the same ' + want.length + ' lines as reading every line', want.length > 5 && got.join() === want.join(), got.length + ' of ' + want.length);
    }
    // counted without the search's own letter cleaning, so a fault in it shows here
    let lines = 0;
    for (const t of m.tractates.filter((x) => x.kind === 'Tanach')) for (const c of JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names[t.title] + '.json'), 'utf8')).he) for (const v of c) if ([...v].filter((x) => /[\u05D0-\u05EA \u05BE]/.test(x)).join('').split(/[ \u05BE]/).some((w) => /^[ושהבכלמד]{0,2}ירושלם$/.test(w))) lines++;
    ok('every verse with ירושלם, ' + lines + ' of them', lines > 550 && (await at0(real, 'ירושלם')) === lines, String(await at0(real, 'ירושלם')));
  } else console.log('  (texts/search-books is not built, so the real texts are skipped. Run: npm run build:search)');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`\nall ${n} passed`);
