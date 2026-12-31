// fnd-04, the unified reference contract (exact / section / ambiguous / unavailable) checked over fixtures; run: node tests/unit/ref-resolver-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
for (const f of ['catalog.js', 'daf-jump.js', 'book-cite.js']) require(clientPath(root, f));
const { resolve, verify } = require(clientPath(root, 'ref-resolver.js'));
let failed = 0,
  total = 0;
function want(q, status, firstRef, ctx) {
  total++;
  const r = resolve(q, ctx);
  const got =
    r.status + (firstRef !== undefined ? '|' + r.candidates.map((c) => c.ref).join(' / ') : '');
  const exp = status + (firstRef !== undefined ? '|' + firstRef : '');
  if (got !== exp || r.label !== q) {
    failed++;
    console.log('  ✗ ' + JSON.stringify(q) + ' → ' + got + ' (wanted ' + exp + ')');
  } else console.log('  ✓ ' + JSON.stringify(q) + ' → ' + r.status);
}
want('Berachot 2a', 'exact', 'Berakhot 2a');
want('ברכות מו', 'exact', 'Berakhot 46a');
want('שבת י.', 'exact', 'Shabbat 10a');
want('Bava Kamma 10b', 'exact', 'Bava Kamma 10b');
want('Genesis 1:1', 'unverified', 'Bereishit 1:1');
want('בראשית א:ג', 'unverified', 'Bereishit 1:3');
want('Mishnah Berachot 2', 'unverified', 'Brachot 2');
want('ירושלמי ברכות א', 'unverified', 'Brachot 1');
want('Shmuel A 9:2', 'unverified', 'Shmuel I 9:2');
want('Melachim B 1:1', 'unverified', 'Melachim II 1:1');
want('Divrei Hayamim A 1:1', 'unverified', 'Divrei Hayamim I 1:1');
want('Ohr HaChaim to Shemot 23:2', 'unverified', 'Or HaChaim on Exodus 23');
want('Shabbat', 'section', 'Shabbat 2a');
want('Psalms 23', 'unverified', 'Tehillim 23');
// ambiguous, never pick one
want('Berachot 2', 'ambiguous', 'Berakhot 2a / Brachot 2');
want('Peah 2', 'unverified', 'Peah 2'); // only a mishnah tractate: peah has no bavli
want('Berachot 99a', 'unavailable', '');
want('Foo 3', 'unavailable', '');
want('', 'unavailable', '');
want('   ', 'unavailable', '');
want('Genesis 1:1; DROP TABLE', 'unavailable', undefined);
total++;
const un = resolve('Berachot 99a');
if (!/runs from 2a to 64a/.test(un.message)) {
  failed++;
  console.log('  ✗ unavailable explains why: ' + un.message);
} else console.log('  ✓ unavailable explains why');
total++;
const cur = resolve('10b', { current: 'Shabbat' });
if (cur.status !== 'exact' || cur.candidates[0].ref !== 'Shabbat 10b') {
  failed++;
  console.log('  ✗ bare daf uses the tractate on screen: ' + JSON.stringify(cur));
} else console.log('  ✓ bare daf uses the tractate on screen');
total++;
const urls = resolve('Berachot 2').candidates.map((c) => c.url);
if (
  !urls[0].startsWith('gemara.html?tractate=Berakhot&daf=2a') ||
  !urls[1].startsWith('book.html?name=Brachot&category=Mishnah')
) {
  failed++;
  console.log('  ✗ urls: ' + urls);
} else console.log('  ✓ candidates carry real reader urls');
const fixture = { resolve:async()=>({title:'Genesis'}),book:async()=>({outline:[{id:'1'}]}),section:async()=>({he:['א','ב'],en:[]}) };
for (const [q,status] of [['Genesis 1:2','exact'],['Genesis 99:1','unavailable'],['Genesis 1:999','unavailable']]) {
  total++;
  const result=await verify(q,{library:fixture});
  if(result.status!==status){failed++;console.log('FAIL verified '+q+' '+result.status)}
}
// 187 books name their chapters "Text, 1", chapter 1 must not be reported as missing
const named = {...fixture, load:async()=>({books:{'Mishnah Berurah':'fixture'}}), book:async()=>({outline:[{id:'Introduction'},{id:'Text, 1'}]})};
for (const [q,status] of [['Mishnah Berurah 1:2','exact'],['Mishnah Berurah 1:3','unavailable'],['Mishnah Berurah 2:1','unavailable']]) {
  total++;
  const result=await verify(q,{library:named});
  if(result.status!==status||(status==='exact'&&(result.candidates[0].section!=='Text, 1'||!/&ref=1&seg=2/.test(result.candidates[0].url)))){failed++;console.log('FAIL named chapter '+q+' '+JSON.stringify(result))}
}
const indexed = {...fixture, load:async()=>({books:{'Mishneh Torah, Foundations of the Torah':'fixture'}})};
for (const [q,status] of [['Mishneh Torah, Foundations of the Torah 1:2','exact'],['Mishneh Torah, Foundations of the Torah 1:3','unavailable'],['Mishneh Torah, Foundations of the Torah 9:1','unavailable']]) {
  total++;
  const result=await verify(q,{library:indexed});
  if(result.status!==status){failed++;console.log('FAIL indexed '+q+' '+result.status)}
}
for (const q of ['Hilchos Yesodei HaTorah 1:2','Rambam Hilchos Yesodei HaTorah 1:2','Mishneh Torah, Hilchos Yesodei HaTorah 1:2']) {
  total++;
  const result=await verify(q,{library:indexed});
  if(result.status!=='exact'||result.candidates[0].title!=='Mishneh Torah, Foundations of the Torah'){
    failed++; console.log('FAIL canonical traditional reference '+q+' '+JSON.stringify(result));
  }
}
// Tanach parser still resolves through its canonical catalog; indexed aliases never guess between editions.
const duplicate={...fixture,load:async()=>({books:{'Mishneh Torah, Foundations of the Torah':'one','Mishneh Torah, Hilchos Yesodei HaTorah':'two'}})};
total++;
if((await verify('Rambam Hilchos Yesodei HaTorah 1:2',{library:duplicate})).status!=='ambiguous'){
  failed++; console.log('FAIL ambiguous indexed traditional title');
}
// ml-49, a commentator's name before a cite, rashi and tosafot open the daf (they are on the page), others open "<name> on <book>" in the book reader, a verse opens the chapter because a commentary's lines are its comments
import fs from 'node:fs';
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
const books = names.books;
const withBooks = { books };
want('tosafot berakhot 2a', 'exact', 'Tosafot, Berakhot 2a', withBooks);
want('Tosafos Berachos 2a', 'exact', 'Tosafot, Berakhot 2a', withBooks);
want('תוספות ברכות ב.', 'exact', 'Tosafot, Berakhot 2a', withBooks);
want('rashi shabbat 31a', 'exact', 'Rashi, Shabbat 31a', withBooks);
want('rashi bereishit 1', 'unverified', 'Rashi on Genesis 1', withBooks);
want('רש"י בראשית א', 'unverified', 'Rashi on Genesis 1', withBooks);
want('rashi on genesis 1:3', 'unverified', 'Rashi on Genesis 1', withBooks);
want('ramban bereishit', 'section', 'Ramban on Genesis', withBooks);
want('rashba berakhot 10a', 'unverified', 'Rashba on Berakhot 10a', withBooks);
// no such commentary in the library: nothing is offered for it
want('sforno yehoshua 1', 'unavailable', '', withBooks);
// tractate and book names that begin like a commentator are left alone
want('Rosh Hashanah 2a', 'exact', 'Rosh Hashanah 2a', withBooks);
want('ראש השנה ב.', 'exact', 'Rosh Hashanah 2a', withBooks);
for (const [q, want1] of [
  ['tosafot berakhot 2a', 'gemara.html?tractate=Berakhot&daf=2a'],
  ['rashi bereishit 1', 'book.html?name=Rashi%20on%20Genesis&category=Library&ref=1'],
  ['rashba berakhot 10a', 'book.html?name=Rashba%20on%20Berakhot&category=Talmud&ref=10a'],
]) {
  total++;
  const u = resolve(q, withBooks).candidates[0]?.url;
  if (u !== want1) {
    failed++;
    console.log('  ✗ ' + q + ' url ' + u);
  } else console.log('  ✓ ' + q + ' links to ' + u);
}
// ml-51, the kind of numbered line follows the work
for (const [q, k] of [['avot 2:1', 'mishnah'], ['Genesis 1:3', 'verse'], ['Mishnah Brachot 2', 'chapter']]) {
  total++;
  const got = resolve(q).candidates[0]?.kind;
  if (got !== k) {
    failed++;
    console.log('  ✗ ' + q + ' kind ' + got);
  } else console.log('  ✓ ' + q + ' is a ' + k);
}
// every title a commentator cite can produce for tanach is a book the library has
total++;
const missing = [];
for (const who of ['rashi', 'ramban', 'ibn ezra', 'radak', 'malbim', 'metzudat david'])
  for (const b of ['bereishit', 'shemot', 'yeshayahu', 'tehillim', 'mishlei', 'shmuel i'])
    for (const c of resolve(who + ' ' + b + ' 1', {}).candidates) if (!books[c.title]) missing.push(c.title);
// rashi covers all of tanach in the library, so any rashi title that is missing means the english name table is wrong
const rashiMissing = [];
for (const b of ['bereishit','shemot','vayikra','bamidbar','devarim','yehoshua','shoftim','shmuel i','shmuel ii','melachim i','melachim ii','yeshayahu','yirmiyahu','yechezkel','hoshea','yoel','amos','ovadiah','yonah','michah','nachum','chavakuk','tzefaniah','chaggai','zechariah','malachi','tehillim','mishlei','iyov','shir hashirim','ruth','eicha','kohelet','esther','daniel','ezra','nechemiah','divrei hayamim i','divrei hayamim ii'])
  for (const c of resolve('rashi ' + b + ' 1', {}).candidates) if (!books[c.title]) rashiMissing.push(c.title);
if (rashiMissing.length) {
  failed++;
  console.log('  ✗ rashi titles the library lacks: ' + rashiMissing.join(', '));
} else console.log('  ✓ every rashi on tanach title matches a library book (' + missing.length + ' other combinations the library does not have)');
// the weekly portions: names, hebrew and parashat in front all find the start, and every start is a real verse in the library's chumash
{
  const { parasha } = require(clientPath(root, 'ref-resolver.js'));
  const fs = require('node:fs');
  const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
  const flat = (n) => (Array.isArray(n) ? n.flatMap(flat) : n == null ? [] : [n]);
  const real = {
    load: async () => names,
    resolve: async (c, n) => names.names[n] || (names.books[n] ? { title: n } : null),
    book: async (t) => JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names.books[t] + '.json'), 'utf8')),
    section: async (rec, item) => ({ he: flat(item.i != null ? rec.he?.[item.i] : rec.he), en: [] }),
  };
  for (const [q, want] of [
    ['vayigash', 'Bereishit 44:18'],
    ['Parashat Vayigash', 'Bereishit 44:18'],
    ['ויגש', 'Bereishit 44:18'],
    ['פרשת לך לך', 'Bereishit 12:1'],
    ['lech-lecha', 'Bereishit 12:1'],
    ['Ki Seitzei', 'Devarim 21:10'],
    ['parshas shoftim', 'Devarim 16:18'],
    ['shoftim', null],
    ['bereishit', null],
    ['vayigash 3', null],
  ]) {
    total++;
    const got = parasha(q)?.ref || null;
    if (got !== want) {
      failed++;
      console.log('  ✗ portion ' + q + ' gave ' + got);
    } else console.log('  ✓ portion ' + q + ' → ' + got);
  }
  // citations by daf and by chapter, against the built library
  for (const [q, status, want] of [
    ['Rashba on Berakhot 2a', 'exact', 'name=Rashba%20on%20Berakhot&category=Talmud&ref=2a'],
    ['Ritva Kiddushin 4b', 'exact', 'name=Ritva%20on%20Kiddushin&category=Talmud&ref=4b'],
    ['Ramban on Bava Metzia 2a', 'exact', 'name=Chiddushei%20Ramban%20on%20Bava%20Metzia&category=Talmud&ref=2a'],
    ['Rashba on Bava Kamma 2a', 'exact', 'name=Rashba%20on%20Bava%20Kamma&category=Talmud&ref=2a'],
    ['Rashbam on Bava Batra 29a', 'exact', 'name=Rashbam%20on%20Bava%20Batra&category=Talmud&ref=29a'],
    ['Rashi on Bava Metzia 2a', 'exact', 'gemara.html?tractate=Bava%20Metzia&daf=2a'],
    ['Bava Metzia 2a', 'exact', 'gemara.html?tractate=Bava%20Metzia&daf=2a'],
    ['Bava Metzia', 'section', 'gemara.html?tractate=Bava%20Metzia&daf=2a'],
    ['Rashba on Berakhot', 'unavailable', 'No matching text'],
    ['Rashba on Berakhot 5a', 'unavailable', 'This edition has no section 5a.'],
    ['Ramban on Shabbat 2a', 'unavailable', '"Ramban on Shabbat" is not in the library.'],
    ['Kli Yakar on Jonah 1', 'unavailable', '"Kli Yakar on Jonah" is not in the library.'],
    ['Or HaChaim on Exodus 23', 'exact', 'name=Or%20HaChaim%20on%20Exodus&category=Library&ref=23'],
  ]) {
    total++;
    const r = await verify(q, { library: real }),
      got = r.status + ' ' + (r.candidates[0]?.url || r.message);
    const good = r.status === status && got.includes(want);
    if (!good) failed++;
    console.log((good ? '  ✓ ' : '  ✗ ') + 'citation ' + q + ' → ' + got);
  }
  total++;
  {
    // the opening words of the first comment are the pasuk it is on
    const words = async (t, i) => {
      const rec = await real.book(t);
      return flat((await real.section(rec, rec.outline.find((o) => o.id === '23'))).he)[i].replace(/<[^>]*>/g, '').normalize('NFD').replace(/[^א-ת]/g, '');
    };
    const good = (await words('Exodus', 1)).startsWith('לאתהיהאחרירבים') && (await words('Or HaChaim on Exodus', 0)).startsWith('לאתהיהאחרירבים');
    if (!good) failed++;
    console.log((good ? '  ✓ ' : '  ✗ ') + 'the comments of Or HaChaim on Exodus 23 begin with the words of 23:2');
  }
  total++;
  const bad = [];
  for (const q of ['noach','lech lecha','vayera','chayei sara','toldot','vayetzei','vayishlach','vayeshev','miketz','vayigash','vayechi','vaera','bo','beshalach','yitro','mishpatim','terumah','tetzaveh','ki tisa','vayakhel','pekudei','tzav','shemini','tazria','metzora','acharei mot','kedoshim','emor','behar','bechukotai','nasso','behaalotcha','shelach','korach','chukat','balak','pinchas','matot','masei','vaetchanan','eikev','reeh','parashat shoftim','ki teitzei','ki tavo','nitzavim','vayeilech','haazinu','vezot haberakhah']) {
    const p = parasha(q);
    const r = p && (await verify(p.ref, { library: real }));
    if (!r || r.status !== 'exact') bad.push(q + ' ' + (p?.ref || 'not found') + ' ' + (r?.message || ''));
  }
  if (bad.length) {
    failed++;
    console.log('  ✗ portions that do not open a real verse: ' + bad.join('; '));
  } else console.log('  ✓ all 49 portions open a verse that exists in the library');
}
{
  const { titles } = require(clientPath(root, 'ref-resolver.js'));
  const all = ['Rashi on Genesis', 'Rashi on Exodus', 'Genesis', 'Tosafot on Berakhot', 'Berakhot', 'Mishnah Berakhot', 'Jerusalem Talmud Berakhot'];
  for (const [q, exp] of [
    ['Rashi on Bereishis', 'Rashi on Genesis'], ['Rashi on Bereishit', 'Rashi on Genesis'], ['Rashi on Genesis', 'Rashi on Genesis'], ['rashi on  bereshit', 'Rashi on Genesis'],
    ['Tosafos on Berachos', 'Tosafot on Berakhot'], ['Berachos', 'Berakhot'], ['Mishnah Berachos', 'Mishnah Berakhot'], ['Yerushalmi Berachos', 'Jerusalem Talmud Berakhot'], ['Rashi', ''], ['', ''],
  ]) {
    total++;
    const got = titles ? titles(q, all).join(' / ') : 'no titles()';
    if (got !== exp) failed++;
    console.log((got === exp ? '  ✓ ' : '  ✗ ') + JSON.stringify(q) + ' names ' + (got || 'nothing'));
  }
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
