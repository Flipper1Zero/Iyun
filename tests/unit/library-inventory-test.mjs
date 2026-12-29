import assert from 'node:assert/strict';
import { countSegments, csvEscape } from '../../scripts/research/build-library-inventory.mjs';

assert.equal(countSegments('text'), 1);
assert.equal(countSegments('   '), 0);
assert.equal(countSegments(['one', '', null, ['two', 'three']]), 3);
assert.equal(countSegments({ a: 'one', b: { c: 'two' }, d: [] }), 2);
assert.equal(csvEscape('plain'), 'plain');
assert.equal(csvEscape('with,comma'), '"with,comma"');
assert.equal(csvEscape('say "hello"'), '"say ""hello"""');
assert.equal(csvEscape('line 1\nline 2'), '"line 1\nline 2"');

console.log('library inventory helpers: 8 checks passed');
