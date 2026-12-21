// collapsing an identical Hebrew mark repeated directly after itself, nothing else (IY-T031), run: node tests/unit/hebrew-marks-test.mjs
import assert from 'node:assert/strict';
import { collapseRepeatedMarks } from '../../scripts/lib/hebrew-marks.mjs';
const words = (s) => s.split(/\s+/);
// two hiriqs on one letter become one
assert.equal(collapseRepeatedMarks('לְעִִבֶד'), 'לְעִבֶד');
assert.equal(collapseRepeatedMarks('יוֹחָָנָן'), 'יוֹחָנָן');
assert.equal(collapseRepeatedMarks('וַַיִּתְי'), 'וַיִּתְי');
// three in a row too
assert.equal(collapseRepeatedMarks('חַיְָָיב'), 'חַיְָיב');
// different marks on one letter are kept, in order
assert.equal(collapseRepeatedMarks('בִּ'), 'בִּ');
assert.equal(collapseRepeatedMarks('שֶׁלֹֹּא'), 'שֶׁלֹּא');
// a letter repeated is not a mark, text with no marks and English are untouched, a non-string passes through
for (const s of ['אבגד', 'aa bb', 'ככ', '']) assert.equal(collapseRepeatedMarks(s), s);
assert.equal(collapseRepeatedMarks(undefined), undefined);
// word splits do not move, so word keys cannot change
const before = 'וְדִכְְוָותָה בִּי אֱֱלִיעֶז',
  after = collapseRepeatedMarks(before);
assert.equal(words(before).length, words(after).length);
// letters stay exactly the same
const letters = (s) => s.replace(/[\u0591-\u05C7]/g, '');
assert.equal(letters(before), letters(after));
console.log('hebrew marks test ok');
