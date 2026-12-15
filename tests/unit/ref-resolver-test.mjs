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
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
