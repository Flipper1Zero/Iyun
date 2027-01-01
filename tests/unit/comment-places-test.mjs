// a comment numbered through its section stands at its mark in the text and not on the line with its number
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { marksOf, commentPlaces, dafPlaces, placesThrough } from '../../scripts/lib/comment-places.mjs';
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
is('a number the marks skip does not move the comments after it', commentPlaces('Sma on ' + base, base, [['a', 'b', 'c']], marksOf([[mark('Sma', 1) + mark('Sma', 3), mark('Sma', 4)]])), [[0, 0, 1]]);
is('a number printed twice for two comments does not move those after it', commentPlaces('Sma on ' + base, base, [['a', 'b', 'c', 'd']], marksOf([[mark('Sma', 1) + mark('Sma', 2), mark('Sma', 2), mark('Sma', 3)]])), [[0, 0, 1, 2]]);
const said = (n, words) => mark('Sma', n) + words + ' ';
is('a comment marked twice beside one without a mark, the words decide', commentPlaces('Sma on ' + base, base, [['אלף ראשון. א', 'בית שני. ב', 'גימל שלישי. ג', 'דלת רביעי. ד']], marksOf([[said(1, 'אלף ראשון') + said(2, 'בית שני'), said(2, 'ועוד דבר'), said(3, 'גימל שלישי')]])), [[0, 0, 2, null]]);
is('two numbers printed twice, one of them for two comments', commentPlaces('Sma on ' + base, base, [['אלף ראשון. א', 'בית שני. ב', 'גימל שלישי. ג', 'דלת רביעי. ד']], marksOf([[said(1, 'אלף ראשון') + said(1, 'ועוד דבר'), said(2, 'בית שני') + said(2, 'גימל שלישי'), said(3, 'דלת רביעי')]])), [[0, 1, 1, 2]]);
is('a comment marked at two places stays at the first', commentPlaces('Sma on ' + base, base, [['a', 'b', 'c']], marksOf([[mark('Sma', 1) + mark('Sma', 2), mark('Sma', 2) + mark('Sma', 3)]])), [[0, 0, 1]]);
is('a book that keeps its chapters under an empty name', commentPlaces('Sma on ' + base, base, { '': [['a', 'b', 'c']], Preface: ['x'] }, marksOf({ '': text })), [[0, 0, 2]]);
is('more marks than comments count something else', commentPlaces('Sma on ' + base, base, [['a']], marksOf(text)), null);
is('entries that already follow the lines stay', commentPlaces('Sma on ' + base, base, [[['a', 'b'], [], ['c']]], marksOf(text)), null);
is('nor do those with several marks on a line, numbered anew on each', commentPlaces('Sma on ' + base, base, [[['a', 'b', 'c'], ['d'], ['e'], ['f']]], marksOf([[mark('Sma', 1) + mark('Sma', 2) + mark('Sma', 3), mark('Sma', 1), mark('Sma', 1), mark('Sma', 1)]])), null);
is('a number that is only in the label', commentPlaces('Sma on ' + base, base, [['a', 'b', 'c']], marksOf([['<i data-commentator="Sma" data-label="1"></i><i data-commentator="Sma" data-label="2"></i>', '<i data-commentator="Sma" data-label="3"></i>']])), [[0, 0, 1]]);
is('without marks a known one is shown by section', commentPlaces('Yachin on Mishnah Peah', 'Mishnah Peah', [['a']], undefined), 'section');
is('and an unknown one is left alone', commentPlaces('Bartenura on Mishnah Peah', 'Mishnah Peah', [['a']], undefined), null);

is('a commentary on the Taz stands where the Taz stands', placesThrough([['a', 'b', 'c'], ['d']], marksOf([['x ' + mark('Nek', 1), 'y', 'z ' + mark('Nek', 3)]]).get('Nek'), [[0, 0, 4]]), [[0, null, 4], [null]]);
is('without places of the Taz it is left to the other rules', placesThrough([['a']], marksOf([[mark('Nek', 1)]]).get('Nek'), 'section'), null);

const letters = (...x) => x.map((l) => '<i data-commentator="Mishnah Berurah" data-label="' + l + '"></i>').join(''), oc0 = 'Shulchan Arukh, Orach Chayim';
const lettered = marksOf([[letters('(א)'), letters('ב', 'ג')], [letters('א')]]);
is('a letter is read as a number', commentPlaces('Mishnah Berurah', oc0, [['a', 'b', 'c'], ['d']], lettered), [[0, 1, 1], [0]]);
is('letters are not used in a section with another count', commentPlaces('Mishnah Berurah', oc0, [['a', 'b', 'c'], ['d', 'e']], lettered), [[0, 1, 1], [null, null]]);
is('there a comment goes by the letter it opens with', commentPlaces('Mishnah Berurah', oc0, [['(א) a', 'more of a', '(ב) b', '(ג) c'], ['d']], lettered), [[0, null, 1, 1], [0]]);
is('a mark without its first quote is read', marksOf([['<i data-commentator=Mishnah Berurah" data-label="א">']]).get('Mishnah Berurah')[0].at, [0]);
is('letters above ten', marksOf([[letters('טו', 'קכ״ג')]]).get('Mishnah Berurah')[0].at.map((l, k) => k + 1).filter(Boolean), [15, 123]);

const daf = ['2a', '2b', '3a'];
is('a commentary with a list for each line of the daf follows the lines', dafPlaces('Rashi on Shabbat', daf, daf, [[], [], [['a'], []], [['b']]]), null);
is('one that counts through the daf is shown for the daf', dafPlaces('Ritva on Shabbat', daf, daf, [[], [], ['a', 'b'], ['c']]), 'section');
is('one by chapter or siman does not stand on a daf', [['1a', '1b', '2a'], ['1b', '2a'], ['Text, 1']].map((ids) => dafPlaces('Korban Netanel on Shabbat', daf, ids, [['a']])), ['apart', 'apart', 'apart']);
is('nor the Rosh where its first chapters are empty', dafPlaces('Rosh on Shevuot', daf, ['2a', '2b'], [[], [], ['a']]), 'apart');
is('a tractate that does not begin on 2a', dafPlaces('Petach Einayim on Tamid', ['25b', '26a'], ['25b'], [['a']]), 'section');
is('a book with an introduction, by the number of its main part', dafPlaces('Beur Reuven on Bava Kamma', daf, ['Introduction', 'Text, 3', 'Text, 4'], { Introduction: ['x'], '': [[], [], ['a'], ['b']] }), 'section');
is('a book that is not a tractate is left to the other rules', dafPlaces('Rashi on Genesis', ['1', '2'], ['1', '2'], [['a']]), null);

const file = path.join(root, 'texts/names.json');
if (fs.existsSync(file)) {
  const names = JSON.parse(fs.readFileSync(file, 'utf8'));
  const book = (t) => JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names.books[t] + '.json'), 'utf8'));
  const sections = (v) => (Array.isArray(v) ? v : v?.['']);
  const plain = (s) => String(s || '').replace(/[^א-ת ]/g, '').replace(/\s+/g, ' ').trim();
  // the Mishnah Berurah opens each comment with its number in brackets
  const lead = (c) => plain(String(Array.isArray(c) ? c.flat(3)[0] || '' : c).replace(/^\s*\([^\s)]+\)\s*/, '').split(/[.:–]| -/)[0]).split(' ').filter((w) => !/^(וכו|וגו|כו$)/.test(w)).slice(0, 2).join(' ');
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
  const measured = (name, r, least, size = 1500, times = 3) => ok(name + ': opening words at the mark ' + r.atMark + ' of ' + r.words + ', at the same number ' + r.atNumber, r.words > size && r.atMark / r.words > least && r.atMark > r.atNumber * times, JSON.stringify(r));
  for (const [t, b, least] of [["Me'irat Einayim", cm, 0.8], ['Turei Zahav', oc, 0.78], ['Pitchei Teshuva', yd, 0.85], ['Beur HaGra', cm, 0.65], ['Siftei Kohen', yd, 0.6]]) measured(t, compare(t + ' on ' + b, b), least);
  const eh = 'Shulchan Arukh, Even HaEzer';
  for (const t of ['Beit Shmuel', 'Chelkat Mechokek']) {
    ok(t + ' is offered on Even HaEzer', names.commentaries[eh].includes(t));
    measured(t, compare(t, eh), 0.7);
  }
  // in a short gloss, one or two comments to a siman, the number and the line are often the same
  for (const [t, size, least, times] of [['Chok Yaakov on ' + oc, 700, 0.6], ['Eshel Avraham on ' + oc, 250, 0.6, 2], ['Peleti on ' + yd, 450, 0.5], ['Torat HaShlamim on ' + yd, 200, 0.5]]) measured(t, compare(t, t.slice(t.indexOf(' on ') + 4)), least, size, times);
  measured('Urim VeTumim, Urim', compare('Urim VeTumim, Urim', cm), 0.5);
  ok('the Urim and the Yad Avraham are offered although their titles do not name the text', names.commentaries[cm].includes('Urim VeTumim, Urim') && names.commentaries[yd].includes('Yad Avraham on Shulchan Arukh, Yoreh Deah'));
  {
    const rec = book('Nekudot HaKesef on ' + yd), all = sections(rec.he).flatMap((c, i) => c.map((x, k) => [String(x).replace(/<[^>]*>/g, '').slice(0, 40), rec.at[i][k], i, k]));
    const taz = book('Turei Zahav on ' + yd).at;
    // most name the comment of the Taz they are on, which checks the mark
    const number = (x) => [...x.replace(/[^א-ת]/g, '')].reduce((sum, l) => { const k = 'אבגדהוזחטיכלמנסעפצק'.indexOf(l); return sum + (k < 9 ? k + 1 : k < 18 ? (k - 8) * 10 : 100); }, 0);
    const named = all.map(([head, line, i]) => [/^\s*\((?:שם )?ס"ק ([א-ק"']{1,5})\)/.exec(head)?.[1], line, i]).filter(([n, line]) => n && line !== null);
    const right = named.filter(([n, line, i]) => taz[i][number(n) - 1] === line);
    ok('the Nekudot HaKesef stands where the Taz it names stands', all.filter((x) => x[1] !== null).length >= 530 && named.length > 100 && right.length === named.length, right.length + ' of ' + named.length);
  }
  ok('those without marks are shown by section', ['Eliyah Rabbah on ' + oc, 'Levushei Serad on ' + oc, 'Dagul MeRevava on ' + oc, 'Netiv Chayim on ' + oc, 'Yad Ephraim on ' + oc, 'Yad Ephraim on ' + yd, 'Tiferet Yisrael on ' + yd, 'Beit Meir on ' + eh, 'Ezer MiKodesh on ' + eh, 'Yad Avraham on Shulchan Arukh, Yoreh Deah'].every((t) => book(t).at === 'section'));
  for (const [t, b, size] of [['Turei Zahav', eh, 1200], ['Turei Zahav', yd], ['Siftei Kohen', cm]]) measured(t + ' on ' + b, compare(t + ' on ' + b, b), 0.6, size); // the Taz on Even HaEzer has 1,359 comments
  ok('the last comments of Beit Shmuel 90 stand on their lines', book('Beit Shmuel').at[89].slice(40, 48).join() + ' ' + (book('Beit Shmuel').at[89][68] === 19) === '9,10,10,10,11,12,12,12 true', book('Beit Shmuel').at[89].join());
  ok('the Taz on Choshen Mishpat has no marks and is shown by section', book('Turei Zahav on ' + cm).at === 'section');
  for (const t of ['Mishnah Berurah', 'Magen Avraham']) {
    ok(t + ' is offered on Orach Chayim', names.commentaries[oc].includes(t));
    measured(t, compare(t, oc), 0.7);
  }
  // a good average hides a siman where every comment is one place off, so each siman is tried with its comments moved
  const moved = [];
  for (const [b, list] of Object.entries(names.commentaries)) for (const t of list) {
    const rec = b.startsWith('Shulchan Arukh, ') ? book(t) : {};
    if (!Array.isArray(rec.at)) continue;
    const lines = sections(book(b).he).map((s) => s.map(plain));
    sections(rec.he).forEach((s, i) => {
      const words = s.map(lead);
      const score = (by) => words.filter((q, k) => q.length >= 6 && lines[i]?.[rec.at[i][k + by]]?.includes(q)).length;
      const own = score(0), other = Math.max(...[-3, -2, -1, 1, 2, 3].map(score));
      if (other > own + 2 && other > own * 1.25) moved.push(t + ' ' + (i + 1));
    });
  }
  ok('in no siman do the comments fit better a place or more away', !moved.length, moved.join(', '));
  ok('the Yachin and the Kaf HaChayim are shown by section', ['Yachin on Mishnah Berakhot', 'Kaf HaChayim on ' + oc].every((t) => book(t).at === 'section'));
  ok('those that follow the lines are left as they were', ['Rashi on Genesis', 'Bartenura on Mishnah Berakhot', 'Metzudat David on Joshua', 'Mesorat HaShas on Tractate Avadim', 'Mesorat HaShas on Tractate Tzitzit', "Gra's Nuschah on Tractate Kallah", "Haggahot R' Yeshaya Berlin on Tractate Semachot"].every((t) => !('at' in book(t))));
  const at = (t) => book(t).at;
  is('on real tractates', ['Rashi on Yevamot', 'Tosafot on Yevamot', 'Rashbam on Bava Batra', 'Ritva on Yevamot', 'Rashba on Yevamot', 'Korban Netanel on Yevamot', 'Rosh on Yevamot', 'Rosh on Shevuot', 'Petach Einayim on Tamid', 'Beur Reuven on Bava Kamma', 'Korban Netanel on Yoma'].map((t) => at(t) ?? null), [null, null, null, 'section', 'section', 'apart', 'apart', 'apart', 'section', 'section', 'apart']);
  if (fs.existsSync(path.join(root, 'texts/commentary-index.json'))) {
    const listed = Object.values(JSON.parse(fs.readFileSync(path.join(root, 'texts/commentary-index.json'), 'utf8'))).flat().map((x) => x.t);
    ok('the daf reader lists none that does not follow the daf, of ' + listed.length, listed.length > 300 && listed.every((t) => at(t) !== 'apart'), listed.filter((t) => at(t) === 'apart').join(', '));
  }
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
