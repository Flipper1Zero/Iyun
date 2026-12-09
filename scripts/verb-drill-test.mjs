// checks verb-drill.js: which verbs can be asked about and how the answer choices are made
import { createRequire } from 'module';
const D = createRequire(import.meta.url)('../verb-drill.js');
let n = 0,
  bad = 0;
function ok(name, cond, detail = '') {
  n++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
}
const he = [
  [
    'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃',
    'וַיֹּ֥אמֶר אֱלֹהִ֖ים {פ} יְהִ֣י א֑וֹר וַֽיְהִי־אֽוֹר׃',
    'וַיֵּרָא אֵלָיו שָׁלוֹם',
  ],
];
const data = {
  '1:1': [
    'בראשית|b/7225|HR/Ncfsa',
    'ברא|1254 a|HVqp3ms',
    'אלהים|430|HNcmpa',
    'את|853|HTo',
    'השמים|d/8064|HTd/Ncmpa',
    'ואת|c/853|HC/To',
    'הארץ|d/776|HTd/Ncbsa',
  ],
  '1:2': [
    'ויאמר|559|HVqw3ms',
    'אלהים|430|HNcmpa',
    'יהי|1961|HVqj3ms',
    'אור|216|HNcmsa',
    'ויהי|c/1961|HC/Vqw3ms',
    'אור|216|HNcmsa',
  ],
  '1:3': ['וירא|7200|HVNw3ms', 'אליו|413|HR/Sp3ms', 'שלום|7965|HNcmsa'],
};
const c = D.candidates(he, data);
const key = (x) => x.chapter + ':' + x.verse + ':' + x.raw + ':' + x.stem;
ok(
  'a plain qal verb is a candidate',
  c.some((x) => key(x) === '1:1:1:qal'),
  c.map(key).join(' ')
);
ok(
  "a verb after a section marker is found by the reader's own count",
  c.some((x) => x.verse === 2 && x.raw === 3 && x.stem === 'qal'),
  c.map(key).join(' ')
);
ok(
  'a word with a prefix joined to a verb is not asked about',
  !c.some((x) => x.verse === 2 && x.raw === 4),
  c.map(key).join(' ')
);
ok(
  'a niphal verb is a candidate',
  c.some((x) => key(x) === '1:3:0:niphal'),
  c.map(key).join(' ')
);
ok(
  'nouns and particles are never asked about',
  c.every((x) => /^verb/.test(x.text))
);
ok(
  'a verse that does not line up gives no question',
  D.candidates([['בראשית ברא']], { '1:1': ['בראשית|a|HNcfsa', 'ברו|b|HVqp3ms'] }).length === 0
);
ok(
  'missing data gives no question',
  D.candidates(he, null).length === 0 && D.candidates(he, {}).length === 0
);
ok(
  'a stem outside the seven is not asked about',
  D.candidates([['הִשְׁתַּחֲוָה']], { '1:1': ['השתחוה|7812|HVvp3ms'] }).length === 0
);
ok(
  'an Aramaic verb is not asked about',
  D.candidates([['עֲבַד']], { '1:1': ['עבד|5648|AVqp3ms'] }).length === 0
);
for (let i = 0; i < 50; i++) {
  const ch = D.choices('piel', Math.random);
  ok(
    'four different choices, the answer among them',
    ch.length === 4 &&
      new Set(ch).size === 4 &&
      ch.includes('piel') &&
      ch.every((s) => D.STEMS.includes(s)),
    ch.join()
  );
}
const first = new Set();
for (let i = 0; i < 80; i++) first.add(D.choices('qal')[0]);
ok('the answer is not always in the same place', first.size > 1);
const many = [];
for (let i = 0; i < 90; i++) many.push({ stem: 'qal', chapter: 1, verse: 1, raw: i, text: 'x' });
many.push({ stem: 'hiphil', chapter: 1, verse: 1, raw: 0, text: 'x' });
let hiphil = 0;
for (let i = 0; i < 400; i++) if (D.pick(many).stem === 'hiphil') hiphil++;
ok(
  'a rare stem is asked about as often as a common one',
  hiphil > 120 && hiphil < 280,
  String(hiphil)
);
ok('nothing to pick gives null', D.pick([]) === null);
ok('seven stems', D.STEMS.length === 7);
console.log(bad ? bad + ' of ' + n + ' checks FAILED' : 'All ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
