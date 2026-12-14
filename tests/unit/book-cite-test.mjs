// the typed chapter/verse cites for non-daf books (genesis 1:3, תהילים כג, mishnah brachot 2) resolve to the right book + numbering run: node tests/unit/book-cite-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require(clientPath(root, 'catalog.js'));
require(clientPath(root, 'daf-jump.js'));
const B = require(clientPath(root, 'book-cite.js'));
const J = globalThis.IYUN_DAF_JUMP;
let failed = 0,
  total = 0;
function eq(q, want) {
  total++;
  const r = B.parseBookCite(q, globalThis.IYUN_CATALOG, J);
  const got = r && [r.name, r.category, r.ref, r.seg].join('|');
  if (got !== want) {
    failed++;
    console.log('  ✗ ' + q + '  → ' + got + '  (wanted ' + want + ')');
  }
}
eq('Genesis 1:1', 'Bereishit|Tanach|1|1');
eq('Bereishit 1', 'Bereishit|Tanach|1|');
eq('בראשית א:ג', 'Bereishit|Tanach|1|3');
eq('Psalms 23', 'Tehillim|Tanach|23|');
eq('תהילים כג', 'Tehillim|Tanach|23|');
eq('Shmuel I 3', 'Shmuel I|Tanach|3|');
eq('Samuel II 2:3', 'Shmuel II|Tanach|2|3');
eq('1 Kings 8', 'Melachim I|Tanach|8|');
eq('שמואל ב ג', 'Shmuel II|Tanach|3|');
eq('Song of Songs 2', 'Shir Hashirim|Tanach|2|');
eq('Mishnah Brachot 2', 'Brachot|Mishnah|2|');
eq('Mishnah Berachos 1:1', 'Brachot|Mishnah|1|1');
eq('משנה אבות ב', 'Pirkei Avot|Mishnah|2|');
eq('Pirkei Avos 3', 'Pirkei Avot|Mishnah|3|');
eq('Peah 2', 'Peah|Mishnah|2|');
eq('ירושלמי ברכות א', 'Brachot|Talmud Yerushalmi|1|');
eq('Yerushalmi Berachos 2', 'Brachot|Talmud Yerushalmi|2|');
// not chapter cites
eq('Shabbat 10b', null);
eq('ברכות מו', null); // a daf, not a Mishnah chapter
eq('Shabbat 10', 'Shabbat|Mishnah|10|');
eq('Berachos 46a', null);
eq('Genesis', null);
eq('Berachos', null);
eq('', null);
eq('zzz 4', null);
console.log(failed ? failed + ' failed of ' + total : 'book-cite: ' + total + ' checks passed');
process.exit(failed ? 1 : 0);
