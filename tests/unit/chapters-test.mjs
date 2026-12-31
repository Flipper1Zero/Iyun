// learned chapters: marking, damaged values, counting, and joining what two devices marked
import assert from 'assert/strict';
import { createRequire } from 'module';
const require = createRequire(import.meta.url), C = require('../../src/js/chapters.js'), M = require('../../src/js/item-merge.js');
let n = 0;
const test = (name, fn) => (fn(), n++, console.log('  ✓ ' + name));
function make(value) {
  const m = value === undefined ? {} : { [C.KEY]: typeof value === 'string' ? value : JSON.stringify(value) };
  const s = { getItem: (k) => m[k] ?? null };
  return Object.assign(C.create(s, (k, v) => { if (s.full) throw new Error('full'); m[k] = v; }), { raw: () => JSON.parse(m[C.KEY]), s });
}
test('marking and unmarking', () => {
  const c = make();
  assert.equal(c.toggle('Genesis', '1'), true);
  assert.equal(c.isLearned('Genesis', '1'), true);
  assert.equal(c.toggle('Genesis', '1'), false);
  assert.deepEqual(c.raw(), {});
});
test('Mishnah Berakhot is not the tractate', () => {
  const c = make();
  c.toggle('Mishnah Berakhot', '2');
  assert.equal(c.isLearned('Berakhot', '2'), false);
  assert.ok(!C.KEY.startsWith('iyun.progress.'));
});
test('damaged values do not break it', () => {
  for (const v of ['{bad', '[1]', 'null', '{"Genesis":[1],"Exodus":3}']) {
    const c = make(v);
    assert.equal(c.isLearned('Genesis', '0'), false);
    assert.equal(c.toggle('Genesis', '4'), true);
  }
});
test('names from the object prototype are only names', () => {
  const c = make();
  assert.equal(c.isLearned('constructor', 'name'), false);
  assert.equal(c.isLearned('Genesis', 'toString'), false);
});
test('a chapter in two portions counts once, and only chapters of the book count', () => {
  const c = make({ Genesis: { 6: 'x', 99: 'x' } });
  assert.deepEqual(c.summary('Genesis', ['5', '6', '6', '7']), { learned: 1, total: 3, percent: 33 });
  assert.deepEqual(c.summary('Genesis', []), { learned: 0, total: 0, percent: 0 });
});
test('a refused save tells the truth', () => {
  const c = make();
  c.s.full = true;
  assert.equal(c.toggle('Genesis', '1'), false);
});
test('two devices: both marks stay, and a cleared one stays cleared', () => {
  const base = { Genesis: { 1: 'a', 2: 'b' } }, one = { Genesis: { 2: 'b', 3: 'c' } }, two = { Genesis: { 1: 'a', 2: 'b' }, 'Mishnah Peah': { 1: 'd' } };
  const d = M.delta(C.KEY, two, M.slim(C.KEY, base)), got = M.mergeSave(C.KEY, one, two, d);
  assert.deepEqual(JSON.parse(JSON.stringify(got.value)), { Genesis: { 2: 'b', 3: 'c' }, 'Mishnah Peah': { 1: 'd' } });
});
console.log(`chapters: ${n} checks passed`);
