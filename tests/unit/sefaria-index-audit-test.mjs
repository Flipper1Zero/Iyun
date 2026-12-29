import assert from 'node:assert/strict';
import { csvEscape, normalizeTitle, parseCsv } from '../../scripts/research/audit-sefaria-index.mjs';

assert.equal(normalizeTitle('Chayyei Adam'), 'chayyeiadam');
assert.equal(normalizeTitle('חיי אדם'), 'חייאדם');
assert.equal(normalizeTitle('Rashi on Berakhot 2a'), 'rashionberakhot2a');
assert.deepEqual(parseCsv('a,b\n1,"two, too"\n3,"say ""hi"""\n'), [
  ['a', 'b'], ['1', 'two, too'], ['3', 'say "hi"'],
]);
assert.equal(csvEscape('plain'), 'plain');
assert.equal(csvEscape('a,b'), '"a,b"');
assert.equal(csvEscape('say "hi"'), '"say ""hi"""');

console.log('Sefaria index audit helpers: 7 checks passed');
