// the collections list: grouping, removing, putting back and renaming across the daf and the books
import assert from 'assert/strict';
import { createRequire } from 'module';
const C = createRequire(import.meta.url)('../../src/js/collections.js');
let n = 0;
const test = (name, fn) => (fn(), n++, console.log('  ✓ ' + name));
function shelf(values) {
  const m = new Map(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, JSON.stringify(v)), at: (k) => JSON.parse(m.get(k)) };
}
const BOOK = 'iyun.book.Rashi on Genesis.1.collections';
const fresh = () => shelf({
  [C.DAF]: [{ name: 'Shabbos', daf: '2a', segment: 3 }, { name: 'Pesach', daf: '5b', segment: 0, text: 'x' }, { name: 'Shabbos', daf: '2a', segment: 3 }],
  [BOOK]: [{ segment: 4, he: 'y' }, { name: 'Shabbos', segment: 1, he: 'z' }],
  'iyun.book.Rashi on Genesis.1.media': [{ segment: 1 }],
});
const names = (s) => C.list(s).map((g) => g.name + ':' + g.items.length);
test('one list from the daf and the books, unnamed lines under Study list', () => assert.deepEqual(names(fresh()), ['Pesach:1', 'Shabbos:3', 'Study list:1']));
test('a book entry knows its title and section', () => {
  const e = C.list(fresh())[2].items[0];
  assert.deepEqual([e.title, e.section, e.segment, e.text], ['Rashi on Genesis', '1', 4, 'y']);
});
test('damaged values are passed over', () => assert.deepEqual(names(shelf({ [C.DAF]: [null, 3, { daf: '2a' }, { segment: 1 }, { name: {}, daf: '2a', segment: 1 }], [BOOK]: '{bad' })), ['Study list:1']));
test('a name like __proto__ is only a name', () => assert.deepEqual(names(shelf({ [C.DAF]: [{ name: '__proto__', daf: '2a', segment: 1 }] })), ['__proto__:1']));
test('removing takes one copy, putting back restores the place', () => {
  const s = fresh(), was = s.at(C.DAF), e = C.list(s)[1].items[0], at = C.remove(s, s.set, e);
  assert.equal(s.at(C.DAF).length, 2);
  C.putBack(s, s.set, e, at);
  assert.deepEqual(s.at(C.DAF), was);
});
test('an entry another tab removed is not removed twice', () => {
  const s = fresh(), e = C.list(s)[0].items[0];
  C.remove(s, s.set, e);
  assert.equal(C.remove(s, s.set, e), -1);
});
test('an entry another tab added stays through a removal', () => {
  const s = fresh(), e = C.list(s)[0].items[0];
  s.set(C.DAF, [...s.at(C.DAF), { name: 'New', daf: '9a', segment: 1 }]);
  C.remove(s, s.set, e);
  assert.ok(names(s).includes('New:1'));
});
test('renaming reaches the daf and the books and can be turned around', () => {
  const s = fresh(), a = s.at(C.DAF), b = s.at(BOOK), ch = C.rename(s, s.set, 'Shabbos', '  Shabbat   notes ');
  assert.deepEqual(names(s), ['Pesach:1', 'Shabbat notes:3', 'Study list:1']);
  C.swap(s, s.set, C.back(ch));
  assert.deepEqual([s.at(C.DAF), s.at(BOOK)], [a, b]);
});
test('undoing a rename onto a name in use leaves the others alone', () => {
  const s = fresh(), ch = C.rename(s, s.set, 'Shabbos', 'Pesach');
  assert.deepEqual(names(s), ['Pesach:4', 'Study list:1']);
  C.swap(s, s.set, C.back(ch));
  assert.deepEqual(names(s), ['Pesach:1', 'Shabbos:3', 'Study list:1']);
});
test('an empty or same name changes nothing', () => {
  const s = fresh();
  assert.deepEqual([C.rename(s, s.set, 'Shabbos', ' '), C.rename(s, s.set, 'Shabbos', 'Shabbos')], [[], []]);
});
test('a rename that cannot be stored fully is not stored in part', () => {
  const s = fresh(), a = s.at(C.DAF), b = s.at(BOOK);
  let calls = 0;
  assert.throws(() => C.rename(s, (k, v) => { if (++calls === 2) throw new Error('full'); s.set(k, v); }, 'Shabbos', 'Longer'));
  assert.deepEqual([s.at(C.DAF), s.at(BOOK)], [a, b]);
});
console.log(`collections: ${n} checks passed`);
