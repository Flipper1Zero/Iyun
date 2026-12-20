// the hebrew and english of a section are paired by slot, an empty slot on one side must not shift the other side
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../../src/js/library.js', import.meta.url), 'utf8');
const window = {};
vm.runInNewContext(source, { window, fetch: async () => ({ ok: false, status: 404 }) });
const lib = window.IYUN_LIB;
const P = (h, e) => JSON.parse(JSON.stringify(lib.pair(h, e)));
// the case that was wrong: hebrew slot 1 is empty, english has a line for it
assert.deepEqual(P(['a', '', 'c'], ['A', 'B', 'C']), [
  { he: 'a', en: 'A' },
  { he: '', en: 'B' },
  { he: 'c', en: 'C' },
]);
// english missing in the middle, hebrew kept
assert.deepEqual(P(['a', 'b', 'c'], ['A', '', 'C']), [
  { he: 'a', en: 'A' },
  { he: 'b', en: '' },
  { he: 'c', en: 'C' },
]);
// empty on both sides is dropped, nothing else moves
assert.deepEqual(P(['a', '', 'c'], ['A', '', 'C']), [
  { he: 'a', en: 'A' },
  { he: 'c', en: 'C' },
]);
// no english at all, and english that is shorter than the hebrew
assert.deepEqual(P(['a', 'b'], undefined), [{ he: 'a', en: '' }, { he: 'b', en: '' }]);
assert.deepEqual(P(['a', 'b'], ['A']), [{ he: 'a', en: 'A' }, { he: 'b', en: '' }]);
// nested verses pair by their own slot
assert.deepEqual(P([['a1', 'a2'], [], ['c']], [['A1', 'A2'], ['B'], ['C']]), [
  { he: 'a1', en: 'A1' },
  { he: 'a2', en: 'A2' },
  { he: '', en: 'B' },
  { he: 'c', en: 'C' },
]);
// text that was already aligned comes out as before
const he = ['x', 'y', 'z'], en = ['X', 'Y', 'Z'];
assert.deepEqual(P(he, en).map((p) => [p.he, p.en]), he.map((h, i) => [h, en[i]]));
console.log('section pairing ok');
