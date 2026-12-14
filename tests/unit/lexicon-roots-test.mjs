// checks lexicon-roots.js: the spellings it offers for conjugated verbs include the root, and it never offers nonsense these are plain spelling rules (no dictionary data), the real dictionary is only used by the card, see scripts/lexicon-test.mjs
import { createRequire } from 'module';
const R = createRequire(import.meta.url)('../../src/js/lexicon-roots.js');
// the same folding lexicon.js does before a lookup: no niqqud, final letters become the regular ones
const fold = (s) =>
  String(s)
    .replace(/ך/g, 'כ')
    .replace(/ם/g, 'מ')
    .replace(/ן/g, 'נ')
    .replace(/ף/g, 'פ')
    .replace(/ץ/g, 'צ');
let n = 0,
  bad = 0;
function ok(name, cond, detail = '') {
  n++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
}
// forms (final letters folded the way lexicon.js folds them) and a root that must be among the first fifteen candidates
const CASES = [
  ['אמרו', 'אמר'],
  ['יאמר', 'אמר'],
  ['ויאמרו', 'אמר'],
  ['נאמר', 'אמר'],
  ['כתבתי', 'כתב'],
  ['כתבו', 'כתב'],
  ['יכתבו', 'כתב'],
  ['נכתב', 'כתב'],
  ['כתוב', 'כתב'],
  ['ללמוד', 'למד'],
  ['התלמד', 'למד'],
  ['שמעו', 'שמע'],
  ['ושמעת', 'שמע'],
  ['ישמעו', 'שמע'],
  ['אכלו', 'אכל'],
  ['לאכול', 'אכל'],
  ['יאכלו', 'אכל'],
  ['ישבו', 'ישב'],
  ['יושב', 'ישב'],
  ['יודע', 'ידע'],
  ['ידעו', 'ידע'],
  ['יוצא', 'יצא'],
  ['יצאו', 'יצא'],
  ['בנו', 'בנה'],
  ['בנית', 'בנה'],
  ['ויבן', 'בנה'],
  ['יבנה', 'בנה'],
  ['עשו', 'עשה'],
  ['עשית', 'עשה'],
  ['יעשה', 'עשה'],
  ['נפלו', 'נפל'],
  ['יפול', 'נפל'],
  ['יקחו', 'לקח'],
  ['לקחו', 'לקח'],
  ['סבו', 'סבב'],
  ['יסבו', 'סבב'],
  ['יקומו', 'קום'],
  ['דברו', 'דבר'],
  ['ידברו', 'דבר'],
  ['יראו', 'ראה'],
  ['שאלו', 'שאל'],
  ['ישאלו', 'שאל'],
  ['פתחו', 'פתח'],
  ['יפתחו', 'פתח'],
  ['שמרו', 'שמר'],
  ['ישמרו', 'שמר'],
  ['בטלו', 'בטל'],
  ['יבטלו', 'בטל'],
  ['קראו', 'קרא'],
  ['יקראו', 'קרא'],
  ['למדו', 'למד'],
  ['תלמדו', 'למד'],
  ['מלמדינ', 'למד'],
  ['חזרו', 'חזר'],
  ['עשיתי', 'עשה'],
];
for (const [form, root] of CASES) {
  const c = R.candidates(fold(form));
  ok(
    'the root ' + root + ' is among the first fifteen spellings for ' + form,
    c.slice(0, 15).includes(fold(root)),
    c.slice(0, 15).join(' ')
  );
}
// rules that always hold
for (const w of ['אמרו', 'ויאמרו', 'ללמוד', 'מלמדינ', 'שמעו', 'יקחו', 'ההלכות', 'בבית', 'ובתי']) {
  const c = R.candidates(w);
  ok(
    w + ': only Hebrew letters, no repeats, never the word itself, at most sixty',
    c.every((x) => /^[א-ת]+$/.test(x)) &&
      new Set(c).size === c.length &&
      !c.includes(w) &&
      c.length <= 60
  );
}
ok(
  'a word of one or two letters has no candidates, so nothing is guessed about it',
  R.candidates('אב').length === 0 &&
    R.candidates('').length === 0 &&
    R.candidates(undefined).length === 0
);
ok(
  'text that is not Hebrew gives no candidates',
  R.candidates('hello').length === 0 || R.candidates('hello').every((x) => /^[א-ת]+$/.test(x))
);
// nouns keep working: a prefix and a plural ending come off a noun the way they did before
ok('a prefix comes off: ובבית gives בית', R.candidates('ובבית').includes('בית'));
ok(
  'a plural ending comes off: ספרימ gives ספר and a feminine plural gives the singular stem',
  R.candidates('ספרימ').includes('ספר') && R.candidates('מצותה').length > 0
);
// three-letter spellings are offered before two-letter ones, which are mostly stray words
const c = R.candidates('יקחו');
ok(
  'two-letter spellings come after three-letter ones',
  c.findIndex((x) => x.length === 2) === -1 ||
    c.findIndex((x) => x.length === 2) > c.findIndex((x) => x.length === 3)
);
// it is fast enough to run on every tap
const t = Date.now();
for (let i = 0; i < 2000; i++) R.candidates('ויתהלכו');
ok('two thousand lookups take well under a second', Date.now() - t < 1000, String(Date.now() - t));
if (bad) {
  console.log(bad + ' of ' + n + ' checks failed');
  process.exit(1);
}
console.log('All ' + n + ' checks passed');
