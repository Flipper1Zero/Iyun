// a comment numbered through its section stands at its mark in the text and not on the line with its number
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { marksOf, commentPlaces } from '../../scripts/lib/comment-places.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let n = 0;
const ok = (name, value, detail = '') => { assert.ok(value, name + ': ' + detail); n++; console.log('  ✓ ' + name); };
const is = (name, a, b) => { assert.deepEqual(a, b, name); n++; console.log('  ✓ ' + name); };
const mark = (who, k) => '<i data-commentator="' + who + '" data-label="א" data-order="' + k + '"></i>';
const base = 'Shulchan Arukh, X';
const text = [['אחת ' + mark('Sma', 1) + mark('Sma', 2) + ' שתים', 'שלש', 'ארבע ' + mark('Sma', 3) + mark('Pithei Teshuva', 1)]];
is('comments go to their marks', commentPlaces('Sma on ' + base, base, [['a', 'b', 'c']], marksOf(text)), [[0, 0, 2]]);
is('the other spelling of a name is known', commentPlaces('Pitchei Teshuva on ' + base, base, [['a']], marksOf(text)), [[2]]);
is('a comment without a mark is not placed', commentPlaces('Sma on ' + base, base, [['a', 'b', 'c', 'd']], marksOf(text)), [[0, 0, 2, null]]);
is('a book that keeps its chapters under an empty name', commentPlaces('Sma on ' + base, base, { '': [['a', 'b', 'c']], Preface: ['x'] }, marksOf({ '': text })), [[0, 0, 2]]);
is('more marks than comments count something else', commentPlaces('Sma on ' + base, base, [['a']], marksOf(text)), null);
is('entries that already follow the lines stay', commentPlaces('Sma on ' + base, base, [[['a', 'b'], [], ['c']]], marksOf(text)), null);
is('without marks a known one is shown by section', commentPlaces('Yachin on Mishnah Peah', 'Mishnah Peah', [['a']], undefined), 'section');
is('and an unknown one is left alone', commentPlaces('Bartenura on Mishnah Peah', 'Mishnah Peah', [['a']], undefined), null);

const file = path.join(root, 'texts/names.json');
if (fs.existsSync(file)) {
  const names = JSON.parse(fs.readFileSync(file, 'utf8'));
  const book = (t) => JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names.books[t] + '.json'), 'utf8'));
  const sections = (v) => (Array.isArray(v) ? v : v?.['']);
  const plain = (s) => String(s || '').replace(/[^א-ת ]/g, '').replace(/\s+/g, ' ').trim();
  const lead = (c) => plain(String(Array.isArray(c) ? c.flat(3)[0] || '' : c).split(/[.:]/)[0]).split(' ').filter((w) => !/^(וכו|וגו|כו$)/.test(w)).slice(0, 2).join(' ');
  const cm = 'Shulchan Arukh, Choshen Mishpat', yd = "Shulchan Arukh, Yoreh De'ah", oc = 'Shulchan Arukh, Orach Chayim';
  const compare = (t, b) => {
    const rec = book(t), lines = sections(book(b).he).map((s) => s.map(plain));
    let words = 0, atMark = 0, atNumber = 0;
    assert.ok(Array.isArray(rec.at), t + ' has no places');
    sections(rec.he).forEach((s, i) => s.forEach((c, k) => {
      const q = lead(c), at = rec.at[i]?.[k];
      if (q.length < 6 || at == null) return;
      assert.ok(at < lines[i].length, t + ' ' + (i + 1) + ':' + (k + 1) + ' is on a line that is not there');
      words++;
      if (lines[i][at].includes(q)) atMark++;
      if (lines[i][k]?.includes(q)) atNumber++;
    }));
    return { words, atMark, atNumber };
  };
  for (const [t, b, least] of [["Me'irat Einayim", cm, 0.8], ['Turei Zahav', oc, 0.78], ['Pitchei Teshuva', yd, 0.85], ['Beur HaGra', cm, 0.65], ['Siftei Kohen', yd, 0.6]]) {
    const r = compare(t + ' on ' + b, b);
    ok(t + ': opening words at the mark ' + r.atMark + ' of ' + r.words + ', at the same number ' + r.atNumber, r.words > 1500 && r.atMark / r.words > least && r.atMark > r.atNumber * 3, JSON.stringify(r));
  }
  ok('the Yachin and the Kaf HaChayim are shown by section', ['Yachin on Mishnah Berakhot', 'Kaf HaChayim on ' + oc].every((t) => book(t).at === 'section'));
  ok('verse commentaries are left as they were', ['Rashi on Genesis', 'Bartenura on Mishnah Berakhot', 'Metzudat David on Joshua'].every((t) => !('at' in book(t))));
  // one that is numbered through the section and is not known here would be put on wrong lines
  const unknown = [];
  for (const [b, list] of Object.entries(names.commentaries)) {
    // a daf is read on its own page, by the page
    if (names.dafs?.[b] || b === 'Berakhot' || !names.books[b]) continue;
    const lines = sections(book(b).he);
    if (!Array.isArray(lines)) continue;
    for (const t of list) {
      const rec = book(t), own = sections(rec.he);
      if (rec.at || !Array.isArray(own)) continue;
      const filled = own.map((s, i) => [s, lines[i]]).filter(([s, l]) => Array.isArray(s) && s.length && Array.isArray(l));
      const longer = filled.filter(([s, l]) => s.length > l.length).length;
      if (longer > 2 && longer >= filled.length / 2) unknown.push(t + ' ' + longer + '/' + filled.length);
    }
  }
  ok('no other commentary has more entries than its text has lines', !unknown.length, unknown.join(', '));
} else console.log('  (the library is not built, only the rules were checked)');
console.log('\nall ' + n + ' passed');
