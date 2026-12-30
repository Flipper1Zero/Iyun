// study sets: the pure logic (import, test, learn, match, storage) with a fake storage, run: node tests/unit/study-sets-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const S = createRequire(import.meta.url)(clientPaths.clientPath(root, 'study-sets.js'));
let failed = 0, total = 0;
const ok = (n, c, d = '') => { total++; if (!c) failed++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : '')); };
// a repeatable "random"
const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

const tab = S.parseTerms('shabbos\tthe sabbath\nbracha\tblessing\n');
ok('tab separated lines import', tab.cards.length === 2 && tab.cards[0].t === 'shabbos' && tab.cards[1].d === 'blessing' && tab.delimiter === '\t');
const csv = S.parseTerms('"emes, truth",true\nsheker,"a ""lie"""\n');
ok('csv with quotes and commas inside', csv.cards[0].t === 'emes, truth' && csv.cards[1].d === 'a "lie"', JSON.stringify(csv.cards));
ok('pipe separated', S.parseTerms('a | b\nc | d').cards.length === 2);
const bad = S.parseTerms('one\ttwo\nlonely\n');
ok('a line without a meaning is skipped and counted', bad.cards.length === 1 && bad.skipped === 1);
ok('empty text imports nothing', S.parseTerms('').cards.length === 0 && S.parseTerms('  \n ').cards.length === 0);
ok('hebrew terms are kept', S.parseTerms('שבת\tsabbath').cards[0].t === 'שבת');
ok('import stops at the card limit', S.parseTerms(Array.from({ length: 600 }, (_, i) => 'a' + i + '\tb').join('\n')).cards.length === S.MAX_CARDS);
ok('csv export round trips', S.parseTerms(S.toCsv({ cards: csv.cards })).cards[0].t === 'emes, truth');
ok('tsv export round trips', S.parseTerms(S.toTsv({ cards: tab.cards })).cards.length === 2);

ok('written answers ignore case, points and punctuation', S.checkWritten('  Shabbos. ', 'shabbos') && S.checkWritten('שַׁבָּת', 'שבת'));
ok('either side of a slash is accepted', S.checkWritten('truth', 'emes / truth') && !S.checkWritten('lie', 'emes / truth'));
ok('a blank answer is wrong', !S.checkWritten('', 'x') && !S.checkWritten('   ', ''));
ok('text in brackets is optional', S.checkWritten('blessing', 'blessing (bracha)'));

const cards = Array.from({ length: 8 }, (_, i) => ({ id: 'c' + i, t: 'term' + i, d: 'meaning' + i }));
const opts = S.choices(cards, cards[0], 'd', 4, seeded());
ok('multiple choice has 4 distinct options with the right one', opts.length === 4 && new Set(opts).size === 4 && opts.includes('meaning0'));
ok('two cards give two options', S.choices(cards.slice(0, 2), cards[0], 'd', 4, seeded()).length === 2);
const test = S.buildTest(cards, {}, seeded());
ok('a test asks every card once', test.length === 8 && new Set(test.map((q) => q.card)).size === 8);
ok('a test has all three kinds', ['mc', 'tf', 'written'].every((k) => test.some((q) => q.kind === k)));
ok('count limits the test', S.buildTest(cards, { count: 3 }, seeded()).length === 3);
const rev = S.buildTest(cards, { kinds: ['written'], reverse: true }, seeded());
ok('reverse asks the meaning', rev.every((q) => /^meaning/.test(q.prompt) && /^term/.test(q.answer)));
const one = S.buildTest([cards[0]], {}, seeded());
ok('one card can only be typed', one.length === 1 && one[0].kind === 'written');
const answers = test.map((q) => (q.kind === 'mc' ? q.answer : q.kind === 'tf' ? q.answer : q.answer));
ok('a perfect test scores full', S.scoreTest(test, answers).right === 8);
ok('wrong answers score zero', S.scoreTest(test, test.map((q) => (q.kind === 'written' ? 'zzz' : q.kind === 'tf' ? !q.answer : 'zzz'))).right === 0);

{
  const senses = [{ id: 'a', t: 'one', d: 'first' }, { id: 'b', t: 'one', d: 'second' },
    { id: 'c', t: 'two', d: 'first' }, { id: 'd', t: 'other', d: 'third' }];
  const original = JSON.stringify(senses);
  const ask = (kind, reverse = false) => S.buildTest(senses, { kinds: [kind], reverse }, seeded());
  const forward = ask('written').find((q) => q.card === 'a');
  const backward = ask('written', true).find((q) => q.card === 'a');
  ok('written answers accept every saved meaning of an identical prompt in either direction',
    S.scoreTest([forward, backward], ['second', 'two']).right === 2);
  ok('another valid meaning is not offered as a wrong choice',
    !ask('mc').find((q) => q.card === 'a').options.includes('second'));
  ok('a false pairing never shows a different valid meaning',
    ask('tf').every((q) => q.answer || !q.accepted.includes(q.shown)));
  const mixed = ask('tf', true);
  const retry = S.retry(mixed, mixed.map((q, i) => i ? q.answer : undefined));
  ok('a missed reverse question requests the original term and keeps its saved answers',
    retry.length === 1 && retry[0].prompt === mixed[0].prompt && retry[0].kind === 'written' &&
    S.scoreTest(retry, [mixed[0].expected]).right === 1 && !S.retry(retry, [mixed[0].expected]).length);
  ok('scoring leaves the original deck untouched', JSON.stringify(senses) === original);
}
const st = S.learnStart(cards.slice(0, 3), seeded());
let steps = 0;
while (S.learnNext(st) && steps < 50) {
  const id = S.learnNext(st);
  S.learnAnswer(st, id, steps !== 0);
  steps++;
}
ok('learn ends once every card was right twice in a row', st.done === 3 && !S.learnNext(st), JSON.stringify(st));
ok('a miss costs extra rounds', steps > 6, String(steps));
const st2 = S.learnStart(cards.slice(0, 2), seeded());
const first = S.learnNext(st2);
ok('learn starts by picking, then typing', S.learnMode(st2, first) === 'mc' && (S.learnAnswer(st2, first, true), S.learnMode(st2, first) === 'written'));
const board = S.matchBoard(cards, seeded());
ok('match board has 6 pairs, 12 tiles', board.length === 12 && board.filter((t) => t.side === 't').length === 6);

const m = {};
const store = { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } };
const lib = S.create({ storage: store });
const set = lib.create('Berachos words', tab.cards);
ok('a set is saved and listed', lib.list().length === 1 && lib.get(set.id).cards.length === 2);
lib.update(set.id, { title: 'Renamed', cards: [...set.cards, { t: 'x', d: 'y' }] });
ok('a set can be edited', lib.get(set.id).title === 'Renamed' && lib.get(set.id).cards.length === 3);
let threw = false;
try { lib.create('empty', []); } catch (e) { threw = true; }
ok('an empty set is refused', threw);
lib.remove(set.id);
ok('a set can be deleted', lib.list().length === 0);
m[S.KEY] = '{broken';
ok('damaged storage reads as empty', lib.list().length === 0);
console.log(failed ? failed + ' of ' + total + ' failed' : 'all ' + total + ' passed');
process.exit(failed ? 1 : 0);
