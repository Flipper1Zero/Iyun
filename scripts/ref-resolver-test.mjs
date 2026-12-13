// FND-04: the unified reference contract (exact / section / ambiguous / unavailable) over fixtures. run: node scripts/ref-resolver-test.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
for (const f of ['catalog.js', 'daf-jump.js', 'book-cite.js']) require(path.join(root, f));
const { resolve } = require(path.join(root, 'ref-resolver.js'));
let failed = 0, total = 0;
function want(q, status, firstRef, ctx) {
  total++;
  const r = resolve(q, ctx);
  const got = r.status + (firstRef !== undefined ? '|' + (r.candidates.map((c) => c.ref).join(' / ')) : '');
  const exp = status + (firstRef !== undefined ? '|' + firstRef : '');
  if (got !== exp || r.label !== q) { failed++; console.log('  ✗ ' + JSON.stringify(q) + ' → ' + got + ' (wanted ' + exp + ')'); }
  else console.log('  ✓ ' + JSON.stringify(q) + ' → ' + r.status);
}
// exact
want('Berachot 2a', 'exact', 'Berakhot 2a');
want('ברכות מו', 'exact', 'Berakhot 46a');
want('שבת י.', 'exact', 'Shabbat 10a');
want('Bava Kamma 10b', 'exact', 'Bava Kamma 10b');
want('Genesis 1:1', 'exact', 'Bereishit 1:1');
want('בראשית א:ג', 'exact', 'Bereishit 1:3');
want('Mishnah Berachot 2', 'exact', 'Brachot 2');
want('ירושלמי ברכות א', 'exact', 'Brachot 1');
// section only: a tractate name alone, a Tanach chapter with no verse
want('Shabbat', 'section', 'Shabbat 2a');
want('Psalms 23', 'section', 'Tehillim 23');
// ambiguous: never pick one
want('Berachot 2', 'ambiguous', 'Berakhot 2a / Brachot 2');
want('Peah 2', 'exact', 'Peah 2'); // only a Mishnah tractate: Peah has no Bavli
// unavailable, with the original wording kept
want('Berachot 99a', 'unavailable', '');
want('Foo 3', 'unavailable', '');
want('', 'unavailable', '');
want('   ', 'unavailable', '');
want('Genesis 1:1; DROP TABLE', 'unavailable', undefined);
total++;
const un = resolve('Berachot 99a');
if (!/runs from 2a to 64a/.test(un.message)) { failed++; console.log('  ✗ unavailable explains why: ' + un.message); } else console.log('  ✓ unavailable explains why');
total++;
const cur = resolve('10b', { current: 'Shabbat' });
if (cur.status !== 'exact' || cur.candidates[0].ref !== 'Shabbat 10b') { failed++; console.log('  ✗ bare daf uses the tractate on screen: ' + JSON.stringify(cur)); } else console.log('  ✓ bare daf uses the tractate on screen');
total++;
const urls = resolve('Berachot 2').candidates.map((c) => c.url);
if (!urls[0].startsWith('gemara.html?tractate=Berakhot&daf=2a') || !urls[1].startsWith('book.html?name=Brachot&category=Mishnah')) { failed++; console.log('  ✗ urls: ' + urls); } else console.log('  ✓ candidates carry real reader urls');
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
