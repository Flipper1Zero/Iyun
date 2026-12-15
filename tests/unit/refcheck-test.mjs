// reference checker: exact, partial and missing quotes, nikud and punctuation ignored, parts of a daf, other dapim, hostile text, run: node tests/unit/refcheck-test.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.IYUN_DAF_SEARCH = require('../../src/js/daf-search.js');
const R = require('../../src/js/refcheck.js');
let failed = 0;
const ok = (name, cond, detail) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
  if (!cond) failed++;
};
const text = 'מאימתי קורין את שמע בערבין משעה שהכהנים נכנסין לאכול בתרומתן';
ok(
  'the whole quote is found word for word',
  R.compare('קורין את שמע בערבין', text).status === 'exact'
);
ok('the place of the words is reported', R.compare('קורין את שמע', text).at === 1);
ok(
  'vowels and punctuation are ignored',
  R.compare('קוֹרִין אֶת שְׁמַע, בערבין.', text).status === 'exact'
);
ok(
  'a quote with one wrong word is partial',
  R.compare('קורין את שמע בבקר', text).status === 'partial'
);
ok(
  'the length of the matching run is reported',
  R.compare('קורין את שמע בבקר', text).run === 3 && R.compare('קורין את שמע בבקר', text).total === 4
);
ok('words in a different order are not exact', R.compare('שמע את קורין', text).status !== 'exact');
ok('a quote that is not in the text is none', R.compare('הלכה למשה מסיני', text).status === 'none');
ok(
  'a single matching word is not enough',
  R.compare('שמע', text).status === 'none' || R.compare('שמע בבקר טוב', text).status === 'none'
);
ok(
  'an empty quote is said so',
  R.compare('   ', text).status === 'empty' && R.compare('', text).status === 'empty'
);
ok('an empty text gives none', R.compare('קורין את שמע', '').status === 'none');
ok(
  'latin text is ignored, so an english quote is empty',
  R.compare('hello world', text).status === 'empty'
);
ok('a very long quote is rejected without claiming a full match', R.compare('א '.repeat(5000), text).status === 'too-long');
const hostile = '<script>alert(1)</script> __proto__ constructor ' + text;
ok('hostile text is just text', R.compare('קורין את שמע', hostile).status === 'exact');
const daf = {
  dafEn: '2a',
  mishnah: 'מאימתי קורין את שמע בערבין',
  gemara: 'תנא היכא קאי דקתני מאימתי',
  rashi: [{ dh: 'מאימתי', text: ' — זמן קריאת שמע של ערבית' }, null, 'x'],
  tosafot: [{ dh: 'מאימתי', text: 'פירש הקונטרס זמן' }],
};
const c = R.checkDaf(daf, 'קורין את שמע בערבין');
ok(
  'each part is reported on its own',
  c.parts.length === 4 &&
    c.parts[0].part === 'Mishnah' &&
    c.parts[0].status === 'exact' &&
    c.parts[1].status === 'none'
);
ok('the best result is the highest', c.best === 'exact');
ok(
  'a quote found only in Rashi is reported for Rashi',
  R.checkDaf(daf, 'זמן קריאת שמע של ערבית').parts[2].status === 'exact'
);
ok(
  'bad commentary items do not break it',
  R.checkDaf({ rashi: [null, 5, 'x'], mishnah: 'א ב' }, 'א ב').best === 'exact'
);
ok('a missing daf gives none', R.checkDaf(null, 'קורין את שמע').best === 'none');
const others = [
  daf,
  { dafEn: '3a', gemara: 'ואמר קורין את שמע בערבין כדאמרן' },
  { dafEn: '4b', gemara: 'אחר' },
];
ok(
  'other dapim with the whole quote are listed, not the stated one',
  JSON.stringify(R.findElsewhere(others, 'קורין את שמע בערבין', '2a')) === '["3a"]'
);
ok(
  'at most ten other dapim are listed',
  R.findElsewhere(
    Array.from({ length: 40 }, (_, i) => ({ dafEn: i + 2 + 'a', gemara: 'קורין את שמע' })),
    'קורין את שמע',
    ''
  ).length === 10
);
ok(
  'the note says it compares words only',
  /only compares words/.test(R.NOTE) && /does not say whether the text supports/.test(R.NOTE)
);
ok('section check is scoped to the requested displayed line',
  R.checkSection({he:['אב גד','בראשית ברא אלהים']},1,'בראשית ברא אלהים').status==='none' &&
  R.checkSection({he:['אב גד','בראשית ברא אלהים']},2,'בראשית ברא אלהים').status==='exact');
ok('an unavailable displayed line cannot be checked',
  R.checkSection({he:['אב גד']},2,'אב גד')===null && R.checkSection({he:[],en:['hello']},null,'אב')===null);
ok('elsewhere search requires full normalized words',
  R.findElsewhere([{dafEn:'1a',gemara:'מקום'},{dafEn:'2a',gemara:'קום'}],'קום','').join()==='2a');
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
