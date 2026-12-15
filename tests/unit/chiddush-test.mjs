// chiddush builder: cleaning, saving, limits, text output, run: node tests/unit/chiddush-test.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const K = require('../../src/js/chiddush.js');
let failed = 0;
const ok = (name, cond, detail) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
  if (!cond) failed++;
};
const mem = () => {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => (m[k] = String(v)), m };
};
const st = mem();
const e = {
  id: 'a',
  title: 'Why two verses',
  place: 'Berakhot 2a',
  url: 'gemara.html?tractate=Berakhot&daf=2a',
  question: 'Why does it ask twice?',
  answers: [{ text: 'It is a different case', source: 'Rashi' }],
  idea: 'Maybe the second is about time.',
  objection: 'It does not explain the first.',
};
ok('an entry is saved', K.save(st, e, 5).at === 5 && K.load(st).length === 1);
ok(
  'it reads back the same',
  K.load(st)[0].answers[0].source === 'Rashi' && K.load(st)[0].status === 'draft'
);
ok(
  'saving again replaces and moves to the front',
  (K.save(st, { id: 'b', title: 'Second' }, 6),
  K.save(st, { ...e, title: 'Changed' }, 7),
  K.load(st)[0].title === 'Changed' && K.load(st).length === 2)
);
ok(
  'an empty entry is not saved',
  K.save(st, { id: 'c', title: ' ', question: '', idea: '' }) === null
);
ok(
  'a missing id is refused',
  K.clean({ title: 'x' }) === null && K.clean(null) === null && K.clean([]) === null
);
ok('long text is cut', K.clean({ id: 'x', idea: 'y'.repeat(99999) }).idea.length === K.LIMITS.idea);
ok(
  'at most eight answers',
  K.clean({ id: 'x', answers: Array(30).fill({ text: 't' }) }).answers.length === 8
);
ok(
  'bad answers are dropped',
  K.clean({ id: 'x', answers: [null, 5, 'a', { text: 'ok' }] }).answers.length === 1
);
ok(
  'a link to another site is dropped',
  K.clean({ id: 'x', url: 'https://example.test/x' }).url === '' &&
    K.clean({ id: 'x', url: 'javascript:alert(1)' }).url === ''
);
ok('a reader link is kept', K.clean({ id: 'x', url: 'book.html?name=Bereishit' }).url !== '');
ok(
  'status is draft unless ready',
  K.clean({ id: 'x', status: 'published' }).status === 'draft' &&
    K.clean({ id: 'x', status: 'ready' }).status === 'ready'
);
const t = K.toText(e);
ok(
  'text output has the parts',
  /Where: Berakhot 2a/.test(t) &&
    /The question/.test(t) &&
    /1\. It is a different case \(Rashi\)/.test(t) &&
    /My own idea/.test(t)
);
ok('text output says it is not checked', /Not checked by a teacher/.test(t));
ok(
  'empty parts are left out',
  !/Answers considered/.test(K.toText({ id: 'z', title: 'Only a title' }))
);
for (let i = 0; i < 250; i++) K.save(st, { id: 'n' + i, title: 't' + i }, i);
ok('at most 200 entries', K.load(st).length === 200);
K.remove(st, 'n249');
ok('an entry is removed', !K.load(st).some((x) => x.id === 'n249'));
st.m[K.KEY] = '{"a":1}';
ok('a broken value reads as nothing', K.load(st).length === 0);
const long = {...e,idea:'א'.repeat(3999)+'ב',answers:Array(8).fill({text:'😀'.repeat(1000),source:'Rashi'})};
const blocks = K.toSheetNotes(long);
ok('source sheet export preserves every character in bounded note blocks', blocks.length>1 && blocks.every(x=>x.length<=4000) && blocks.join('')===K.toText(long));
ok('empty Chiddush cannot become a source sheet note', K.toSheetNotes({id:'x'}).length===0);
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
