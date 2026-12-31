// checks words.js (the 'my words' list): adding, duplicates, removing, the cap, junk in storage, and a csv that is safe to open
import { createRequire } from 'module';
const W = createRequire(import.meta.url)('../../src/js/words.js');
let n = 0,
  bad = 0;
function ok(name, cond, detail = '') {
  n++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
}
const mem = (init) => {
  const m = init ? { ...init } : {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => void (m[k] = String(v)), m };
};
const s = mem(),
  st = W.store(s);
ok('the list starts empty', st.list().length === 0);
ok(
  'a word is added and listed',
  st.add({ form: 'ויאמרו', head: 'אמר', def: 'to say  \n  speak' }, 1000) === true &&
    st.list().length === 1
);
const w = st.list()[0];
ok(
  'the saved word keeps what was tapped, the headword, a tidy meaning and the time',
  w.form === 'ויאמרו' &&
    w.head === 'אמר' &&
    w.def === 'to say speak' &&
    w.at === 1000 &&
    typeof w.id === 'string'
);
ok(
  'the same headword and form is not added twice',
  st.add({ form: 'ויאמרו', head: 'אמר', def: 'x' }) === false && st.list().length === 1
);
ok(
  'the same headword seen in another form is a new entry',
  st.add({ form: 'יאמר', head: 'אמר', def: 'x' }) === true && st.list().length === 2
);
ok(
  'has() tells whether it is saved',
  st.has('אמר', 'יאמר') === true && st.has('אמר', 'אמרו') === false
);
ok(
  'nothing without a headword is saved',
  st.add({ form: 'x', head: '   ' }) === false && st.add(null) === false && st.list().length === 2
);
ok(
  'long text is cut: headword and form to 80, meaning to 300',
  (() => {
    const t = W.store(mem());
    t.add({ form: 'א'.repeat(200), head: 'ב'.repeat(200), def: 'ג'.repeat(900) });
    const x = t.list()[0];
    return x.form.length === 80 && x.head.length === 80 && x.def.length === 300;
  })()
);
ok(
  'a word is removed by its id, an unknown id changes nothing',
  st.remove('nope') === false &&
    st.list().length === 2 &&
    st.remove(w.id) === true &&
    st.list().length === 1
);
const big = W.store(mem());
for (let i = 0; i < 520; i++) big.add({ form: 'f' + i, head: 'h' + i, def: '' }, i + 1);
ok(
  'only the newest 500 are kept',
  big.list().length === 500 && big.list()[0].head === 'h20' && big.list()[499].head === 'h519'
);
ok(
  'junk in storage is ignored, not trusted',
  W.store(mem({ [W.KEY]: '{"not":"a list"}' })).list().length === 0 &&
    W.store(mem({ [W.KEY]: 'not json' })).list().length === 0 &&
    W.store(
      mem({ [W.KEY]: JSON.stringify([{ id: 1 }, null, 'x', { id: 'a', head: 'ok', form: '' }]) })
    ).list().length === 1
);
ok(
  'a full or blocked storage does not throw and says it could not save',
  (() => {
    const blocked = W.store({
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    });
    return blocked.add({ form: 'a', head: 'b' }) === false;
  })()
);
const out = W.csv([
  { form: '=SUM(A1)', head: '+cmd', def: 'say "hi", ok', at: Date.UTC(2026, 11, 9) },
  { form: 'א', head: 'ב', def: '@x', at: Date.UTC(2026, 0, 2) },
]);
ok(
  'the CSV has a header, quotes every cell and doubles quotes',
  out.split('\r\n')[0] === '"Word as seen","Headword","Dictionary meaning","My meaning","Note","Where I met it","Exact entry","Saved"' &&
    out.includes('"say ""hi"", ok"')
);
ok(
  'cells that start with = + - @ get a leading quote so a spreadsheet never runs them',
  out.includes('"\'=SUM(A1)"') && out.includes('"\'+cmd"') && out.includes('"\'@x"')
);
ok('the saved date is the day', out.includes('"2026-12-09"') && out.includes('"2026-01-02"'));
{
  const st2 = W.store(mem());
  ok('two meanings of the same spelling are two words', st2.add({ form: 'דין', head: 'דין', def: 'judgment', sense: W.senseId('judgment') }, 1) && st2.add({ form: 'דין', head: 'דין', def: 'a law case', sense: W.senseId('a law case') }, 2) && st2.list().length === 2);
  ok('the same meaning saved twice is one word (repeat save)', st2.add({ form: 'דין', head: 'דין', def: 'judgment', sense: W.senseId('judgment') }, 3) === false && st2.list().length === 2);
  ok('has() can ask about one meaning', st2.has('דין', 'דין', W.senseId('judgment')) && !st2.has('דין', 'דין', 'nope'));
  ok('older words saved without a sense are still read and not duplicated', (() => { const m = mem({ [W.KEY]: JSON.stringify([{ id: 'a', form: 'x', head: 'y', def: 'z', at: 1 }]) }); const s3 = W.store(m); return s3.list().length === 1 && s3.add({ form: 'x', head: 'y', def: 'z' }, 2) === false; })());
  const id = st2.list()[0].id;
  ok('the source keeps only a page of this site and a short label', st2.add({ form: 'a', head: 'b', def: 'c', source: { url: 'gemara.html?tractate=Berakhot&daf=2a', label: 'Berakhot 2a' } }, 4) && st2.list().pop().source.url === 'gemara.html?tractate=Berakhot&daf=2a');
  ok('an outside address in the source is dropped', st2.add({ form: 'a2', head: 'b2', def: 'c', source: { url: 'https://evil.example/x.html', label: 'L' } }, 5) && st2.list().pop().source.url === '');
  ok('javascript: addresses are dropped too', st2.add({ form: 'a3', head: 'b3', def: 'c', source: { url: 'javascript:alert(1)', label: '' } }, 6) && st2.list().pop().source === null);
  ok('the learner can add a note and their own wording', st2.update(id, { note: 'see Bava Kamma', gloss: 'a court case' }) && st2.list()[0].note === 'see Bava Kamma' && st2.list()[0].gloss === 'a court case');
  ok('editing never changes the dictionary text', st2.list()[0].def === 'judgment' || st2.list()[0].def === 'a law case');
  ok('updating a word that is gone says no', st2.update('missing', { note: 'x' }) === false);
  ok('closest-match words are marked and can be filtered', st2.add({ form: 'ובדין', head: 'דין', def: 'maybe', sense: 'm', exact: false }, 7) && W.search(st2.list(), { exact: false }).length === 1);
  ok('search finds by form, headword, either meaning and note', W.search(st2.list(), { q: 'court' }).length === 1 && W.search(st2.list(), { q: 'JUDGMENT' }).length === 1 && W.search(st2.list(), { q: 'bava' }).length === 1 && W.search(st2.list(), { q: 'דין' }).length >= 3);
  ok('filter to words that have a note', W.search(st2.list(), { note: true }).length === 1);
}
{
  const st3 = W.store(mem());
  ok('a word can be saved with the learner’s own meaning', st3.add({ head: 'סוגיא', form: 'סוגיא', gloss: ' a  topic ', sense: 'own-1', source: { label: 'Berachos 2a' } }, 9) && st3.list()[0].gloss === 'a topic' && st3.list()[0].def === '' && st3.list()[0].source.label === 'Berachos 2a');
  ok('it is not called a dictionary entry', W.search(st3.list(), { exact: true }).length === 0 && !/"exact"/.test(W.csv(st3.list())));
}
{
  // a word picked from a page (IY-T194)
  ok('a picked word loses the marks around it, and cantillation, and keeps its vowels', W.picked('שֶׁכָּֽל־') === 'שֶׁכָּל' && W.picked('(בראשית)') === 'בראשית' && W.picked('הָאָֽרֶץ׃') === 'הָאָרֶץ');
  ok('initials keep their marks', W.picked('רש"י,') === 'רש"י' && W.picked("ר' יוחנן") === "ר' יוחנן");
  ok('a phrase of four words is taken, five words and english are not', W.picked('א ב ג ד') === 'א ב ג ד' && W.picked('א ב ג ד ה') === null && W.picked('hello') === null && W.picked('') === null);
  const st4 = W.store(mem()),
    src = { url: 'gemara.html?tractate=Shabbat&daf=31a', label: 'Shabbos 31a' };
  ok('it is saved with where it was met and no meaning made up', /^Saved/.test(W.savePicked(st4, 'קב חומטון:', src)) && st4.list().length === 1 && st4.list()[0].head === 'קב חומטון' && st4.list()[0].def === '' && !st4.list()[0].gloss && st4.list()[0].source.url === src.url);
  ok('saving it again says so and keeps one', /^Already/.test(W.savePicked(st4, 'קב חומטון', src)) && st4.list().length === 1);
  ok('it is not called a dictionary entry', W.search(st4.list(), { exact: true }).length === 0 && !/"exact"/.test(W.csv(st4.list())));
  const st5 = W.store(mem());
  for (let i = 0; i < W.MAX; i++) st5.add({ head: 'א' + i, form: 'א' + i, gloss: 'x' }, i + 1);
  ok('a full list drops nothing', /full/.test(W.savePicked(st5, 'חדש', src)) && st5.list().length === W.MAX && st5.list()[0].head === 'א0');
}
{
  const require = createRequire(import.meta.url);
  const normalize = require('../../src/js/daf-search.js').normalize;
  const roots = require('../../src/js/lexicon-roots.js');
  const form = 'דינא';
  const entries = [{ head: form, form, id: 'a' }, { head: form, form, id: 'b' }];
  const original = JSON.stringify(entries);
  const phrase = 'קב חומטון';
  const text = '📚 ' + form + '־' + form + ' רש״י ' + phrase;
  const found = W.passage(text, entries.concat({ head: phrase, form: phrase }), normalize);
  const first = found[0];
  ok('all saved senses are retained once per normalized spelling',
    first.direct.length === 2 && first.locations.length === 2);
  ok('the source range survives a surrogate pair and maqaf',
    first.locations.every(([start, end]) => text.slice(start, end) === form));
  ok('abbreviation markers are flagged without inventing an expansion',
    found.some((row) => row.marked && !row.direct.length && !row.guesses.length));
  ok('saved phrases are found but cannot span unrelated text',
    found.some((row) => row.form === phrase) &&
    !W.passage(phrase.replace(' ', ' other '), [{ head: phrase }], normalize)
      .some((row) => row.form === phrase));
  const inflected = 'ויאמרו';
  const saved = [{ head: 'אמר' }];
  ok('related forms are opt-in and stay separate from word matches',
    !W.passage(inflected, saved, normalize)[0].guesses.length &&
    W.passage(inflected, saved, normalize, roots)[0].guesses.length === 1 &&
    !W.passage(inflected, saved, normalize, roots)[0].direct.length);
  ok('passage lookup leaves words alone and limits input',
    original === JSON.stringify(entries) && W.passage('x'.repeat(6001), [], normalize) === null);
}
if (bad) {
  console.log(bad + ' of ' + n + ' checks failed');
  process.exit(1);
}
console.log('All ' + n + ' checks passed');
