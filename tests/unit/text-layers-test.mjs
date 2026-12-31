// the display-layer module: nothing mutates the canonical text, anchors are stable, toggles are independent, mismatches are shown, run: node tests/unit/text-layers-test.mjs
import { createRequire } from 'node:module';
const L = createRequire(import.meta.url)('../../src/js/text-layers.js');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : ''));
};
// hand-made fixture (not from any edition): a canonical word list and a vocalized layer for it
const words = ['אמר', 'רבי', 'יהושע', 'בן', 'לוי'];
const voc = ['אָמַר', 'רַבִּי', 'יְהוֹשֻׁעַ', 'בֶּן', 'לֵוִי'];
const layer = {};
words.forEach((w, i) => {
  layer['g' + i] = { v: voc[i], h: L.hash4(L.letters(w)) };
});
const frozen = JSON.stringify(words);
const draw = (st) => words.map((w, i) => L.renderWord(w, 'g' + i, st));
ok(
  'letters ignore vowels and marks',
  L.letters('אָמַר,') === 'אמר' && L.letters('יְהוֹשֻׁעַ') === 'יהושע'
);
ok(
  'nikud off: the canonical word is drawn',
  draw({ nikud: false, nikudDaf: layer }).every((r, i) => r.text === words[i] && r.nikud === 'none')
);
ok(
  'nikud on: the vocalized word is drawn where it fits',
  draw({ nikud: true, nikudDaf: layer }).every((r, i) => r.text === voc[i] && r.nikud === 'applied')
);
ok('the canonical words were never modified', JSON.stringify(words) === frozen);
ok(
  'spelling variants (full vs defective) still fit',
  L.compatible('יהושע', 'יְהוֹשֻׁעַ') &&
    L.compatible('כותבין', 'כּוֹתְבִין') &&
    L.compatible('כתבין', 'כּוֹתְבִין')
);
ok(
  'a vocalized word with different letters is shown as a mismatch, the original is drawn',
  (() => {
    const bad = { g0: { v: 'שָׁלוֹם', h: L.hash4('אמר') } };
    const r = L.renderWord('אמר', 'g0', { nikud: true, nikudDaf: bad });
    return r.text === 'אמר' && r.nikud === 'mismatch';
  })()
);
ok(
  'a layer made for another word (hash differs) never attaches',
  (() => {
    const r = L.renderWord('אמרו', 'g0', { nikud: true, nikudDaf: layer });
    return r.text === 'אמרו' && r.nikud === 'mismatch';
  })()
);
ok(
  'a word with no layer entry is drawn as is and reported missing',
  L.renderWord('אמר', 'g9', { nikud: true, nikudDaf: layer }).nikud === 'missing'
);
ok(
  'hostile layer entries are ignored',
  ['x', 5, null, { v: 7 }, { v: 'אמר', h: 1 }].every((e) => L.nikudFor(e, 'אמר') === null) &&
    L.renderWord('אמר', '__proto__', { nikud: true, nikudDaf: Object.create(null) }).text === 'אמר'
);
// punctuation toggles are independent of each other and of nikud
const pl = {
  g0: { h: L.hash4('אמר'), p: '״', s: ',' },
  g1: { h: L.hash4('רבי'), p: '', s: '.' },
  g4: { h: L.hash4('לוי'), p: '', s: '״:' },
};
const all = { commas: true, ends: true, quotes: true };
const txt = (st) =>
  draw(st)
    .map((r) => r.text)
    .join(' ');
ok(
  'all punctuation on',
  txt({ nikud: false, punctDaf: pl, toggles: all }) === '״אמר, רבי. יהושע בן לוי״:'
);
ok(
  'commas off leaves sentence ends and quotes',
  txt({ punctDaf: pl, toggles: { ...all, commas: false } }) === '״אמר רבי. יהושע בן לוי״:'
);
ok(
  'sentence ends off leaves commas and quotes',
  txt({ punctDaf: pl, toggles: { ...all, ends: false } }) === '״אמר, רבי יהושע בן לוי״'
);
ok(
  'quotes off leaves commas and ends',
  txt({ punctDaf: pl, toggles: { ...all, quotes: false } }) === 'אמר, רבי. יהושע בן לוי:'
);
ok(
  'nikud and punctuation combine, and each can be switched off alone',
  (() => {
    const both = txt({ nikud: true, nikudDaf: layer, punctDaf: pl, toggles: all });
    const onlyP = txt({ nikud: false, nikudDaf: layer, punctDaf: pl, toggles: all });
    const onlyN = txt({
      nikud: true,
      nikudDaf: layer,
      punctDaf: pl,
      toggles: { commas: false, ends: false, quotes: false },
    });
    return both.includes('אָמַר,') && !onlyP.includes('אָ') && onlyN === voc.join(' ');
  })()
);
ok(
  'a punctuation entry for another word does not attach',
  L.punctFor({ h: L.hash4('אחר'), s: '.' }, 'אמר', all).post === ''
);
// stable anchors survive text drift
ok('an anchor carries key and hash', L.anchorOf('g3', 'בן') === 'g3~' + L.hash4('בן'));
const r1 = L.reanchor(words, ['חדש', ...words]);
ok(
  'a word inserted at the start: every old word is found again (moved by one)',
  r1.every((x) => x.status === 'moved' && x.to === x.from + 1)
);
const r2 = L.reanchor(words, words.slice());
ok(
  'unchanged text: every word is "same"',
  r2.every((x) => x.status === 'same')
);
const r3 = L.reanchor(words, ['אמר', 'משהו', 'אחר', 'בן', 'לוי']);
ok(
  'changed words are reported lost, never guessed',
  r3[1].status === 'lost' &&
    r3[2].status === 'lost' &&
    r3[0].status === 'same' &&
    r3[4].status === 'same'
);
ok(
  'reanchor never maps two old words to one new word',
  (() => {
    const r = L.reanchor(['בן', 'בן'], ['בן']);
    return r.filter((x) => x.to === 0).length === 1;
  })()
);
// notes, dictionary selections and markup are keyed by the word key and so survive any toggle
const notes = { g2: 'note on Yehoshua', g4: 'note on Levi' };
const keysBefore = JSON.stringify(Object.keys(notes));
for (const st of [{ nikud: true, nikudDaf: layer, punctDaf: pl, toggles: all }, { nikud: false }])
  draw(st);
ok(
  'annotations keyed by word key are untouched and every drawn word keeps its anchor',
  JSON.stringify(Object.keys(notes)) === keysBefore &&
    draw({ nikud: true, nikudDaf: layer }).every(
      (r, i) => r.anchor === 'g' + i + '~' + L.hash4(L.letters(words[i]))
    )
);
ok(
  'the anchor is the same whether or not a layer is on (selection stays on the same word)',
  draw({ nikud: true, nikudDaf: layer })
    .map((r) => r.anchor)
    .join() ===
    draw({ nikud: false })
      .map((r) => r.anchor)
      .join()
);
// attribution and abbreviations
ok(
  'attribution text names the edition and license',
  L.attribution({ name: 'Test edition', license: 'CC BY-SA', url: 'https://example.org' }).includes(
    'Test edition'
  ) && L.attribution(null) === ''
);
ok(
  'abbreviations expand on request only for exact known forms',
  L.expandAbbreviation('א"ל') === 'אמר ליה' &&
    L.expandAbbreviation('הקב"ה,') === 'הקדוש ברוך הוא' &&
    L.expandAbbreviation('בן') === null &&
    L.expandAbbreviation('constructor') === null &&
    L.expandAbbreviation('__proto__') === null
);
// V4-061: the common forms of the Gemara, also in brackets; a form with more than one reading is left alone
ok(
  'more of the common abbreviations expand',
  L.expandAbbreviation('וא"ר') === 'ואמר רבי' && L.expandAbbreviation("אפי׳") === 'אפילו' && L.expandAbbreviation("(שנא')") === 'שנאמר' && L.expandAbbreviation('דריב״ל:') === 'דרבי יהושע בן לוי'
);
ok('an abbreviation that can be read in two ways is not explained', ['ר"א', 'ר"ש', 'ר"י', 'ש"מ', 'ע"ג', 'ראב"י', "ה'"].every((x) => L.expandAbbreviation(x) === null));
{
  const rows = (values) => values.map((w, i) => ({ key: 'g' + i, word: L.letters(w) }));
  const n = { start: 'g0', end: 'g1', quote: words.slice(0, 2).join(' ') };
  const shifted = rows(['בן', ...words]);
  ok('old keys pointing at another phrase follow the one complete quote',
    String(L.locateNote(n, shifted)) === '1,2');
  ok('old keys without a matching quote remain detached',
    L.locateNote(n, rows(words.slice(1))) === null);
  ok('word boundaries are preserved and vowels do not change them',
    !L.locateNote(n, rows([words[0] + words[1]])) && String(L.locateNote(n, rows(voc))) === '0,1');
  ok('an ambiguous move never picks the first occurrence',
    !L.locateNote(n, shifted.concat(shifted)) && String(L.locateNote(n, rows(words.concat(words)))) === '0,1');
  ok('a moved note cannot cross from Mishnah to Gemara',
    !L.locateNote({ ...n, start: 'm0', end: 'm1' }, rows(words)));
  ok('an empty quotation cannot attach by key', !L.locateNote({ ...n, quote: '' }, rows(words)));
}
// prefs
const mem = {};
const store = {
  getItem: (k) => (k in mem ? mem[k] : null),
  setItem: (k, v) => {
    mem[k] = v;
  },
};
ok(
  'prefs default to nikud off, punctuation parts on',
  (() => {
    const p = L.loadPrefs(store);
    return p.nikud === false && p.commas && p.ends && p.quotes && !p.abbreviations;
  })()
);
L.savePrefs({ nikud: true, commas: false, ends: true, quotes: true, abbreviations: true }, store);
ok(
  'prefs round-trip and junk is ignored',
  L.loadPrefs(store).commas === false &&
    L.loadPrefs(store).nikud === true &&
    (() => {
      mem['iyun.layers.v1'] = '{"nikud":"yes","commas":5}';
      const p = L.loadPrefs(store);
      return p.nikud === false && p.commas === true;
    })()
);
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
