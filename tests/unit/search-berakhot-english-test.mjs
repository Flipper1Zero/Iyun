// x07/cx-02: berakhot english reaches the english search index, and only from the library it was given (so a rights-filtered dist never brings back a withheld translation), run: node tests/unit/search-berakhot-english-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadTractates, buildIndex } from '../../scripts/build/build-search-index.mjs';

let failed = 0,
  total = 0;
const ok = (n, c, detail = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || !detail ? '' : ' (' + detail + ')'));
};

// a tiny library laid out like dist: daf-data.js at the top, names.json and the berakhot book under texts
function library({ withEnglish }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-search-en-'));
  fs.mkdirSync(path.join(dir, 'texts', 'b'), { recursive: true });
  const dafs = [
    { id: 'berakhot-2a', dafEn: '2a', mishnah: 'מאימתי קורין', gemara: 'תנא היכא קאי', translations: [] },
    { id: 'berakhot-45b', dafEn: '45b', mishnah: '', gemara: 'שלשה שאכלו כאחד', translations: [] },
  ];
  fs.writeFileSync(path.join(dir, 'daf-data.js'), 'window.IYUN_DAFS = ' + JSON.stringify(dafs) + ';\n');
  fs.writeFileSync(path.join(dir, 'texts', 'names.json'), JSON.stringify({ books: { Berakhot: 'berakhot' }, dafs: {} }));
  const he = [];
  const en = [];
  he[0] = ['מאימתי קורין'];
  en[0] = ['From when may one recite Shema in the evening?'];
  he[89] = ['שלשה שאכלו כאחד'];
  en[89] = ['Three who ate together are obligated in the obligation of zimmun.'];
  const book = { title: 'Berakhot', he, heV: { title: 'Test Hebrew', license: 'Public Domain' } };
  if (withEnglish) {
    book.en = en;
    book.enV = { title: 'Test English', license: 'Public Domain' };
  } else {
    // what build-site leaves after strip-en
    book.enWithheld = true;
  }
  fs.writeFileSync(path.join(dir, 'texts', 'b', 'berakhot.json'), JSON.stringify(book));
  return dir;
}

function findEn(tractates, word) {
  const index = buildIndex(tractates, { lang: 'en' });
  return index.shards.size > 0 && [...index.shards.values()].some((shard) => Object.hasOwn(shard, word));
}

const open = library({ withEnglish: true });
const t1 = loadTractates(open);
const b45 = t1[0].dapim.find((d) => d.dafEn === '45b');
ok('berakhot 45b gets its english from the berakhot book', b45.translations.length === 1, JSON.stringify(b45.translations));
ok('the translation keeps its edition credit', /Test English/.test(b45.translations[0]?.credit || ''));
ok('the english index lists zimmun', findEn(t1, 'zimmun'));

const stripped = library({ withEnglish: false });
const t2 = loadTractates(stripped);
ok('a library whose berakhot english was withheld gives no translations', t2[0].dapim.every((d) => !d.translations.length));
ok('and the english index has no word from the withheld edition', !findEn(t2, 'zimmun'));

// a daf that already carries its own translation is left as it is
const own = library({ withEnglish: true });
const src = fs.readFileSync(path.join(own, 'daf-data.js'), 'utf8').replace('"translations":[]', '"translations":[{"label":"GEMARA","en":"hand built","he":"x","credit":"own"}]');
fs.writeFileSync(path.join(own, 'daf-data.js'), src);
const t3 = loadTractates(own);
ok('a hand-built translation is not replaced', t3[0].dapim[0].translations[0].en === 'hand built');

for (const d of [open, stripped, own]) fs.rmSync(d, { recursive: true, force: true });
console.log((failed ? '✗ ' : '✓ ') + (total - failed) + '/' + total + ' passed');
process.exit(failed ? 1 : 0);
