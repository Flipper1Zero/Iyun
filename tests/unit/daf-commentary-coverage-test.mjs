import assert from 'node:assert/strict';
import { commentaryCoverage, countComments, marginCoverage, summarizeDaf, summarizeTractate } from '../../scripts/research/audit-daf-commentary-coverage.mjs';

const d = { dafEn: '2a', gemara: 'גמרא', rashi: [{ dh: 'א', text: ' פירוש' }, { text: 'עוד' }], tosafot: [], rashiName: '' };
assert.equal(countComments(d.rashi), 2);
assert.equal(countComments([]), 0);
assert.deepEqual(summarizeDaf(d), {
  daf: '2a', rashiCount: 2, tosafotCount: 0, hasRashi: true, hasRashbamFallback: false,
  hasTosafot: false, rashiEnglishCount: 0, tosafotEnglishCount: 0, hasGemara: true,
});
const tractate = summarizeTractate('Berakhot', [
  d, { dafEn: '2b', rashi: [{ text: 'Rashbam' }], rashiName: 'RASHBAM', tosafot: [{ text: 'Tosafot' }] },
]);
assert.equal(tractate.dapim, 2);
assert.equal(tractate.withRashi, 1);
assert.equal(tractate.withRashbamFallback, 1);
assert.equal(tractate.withTosafot, 1);
assert.equal(tractate.withRashiOrRashbam, 2);
assert.equal(tractate.withBothRashiOrRashbam, 1);
assert.equal(tractate.missingRashiOrRashbam, 0);
assert.equal(tractate.missingEither, 1);
assert.deepEqual(commentaryCoverage({
  Berakhot: [{ t: 'Gilyon HaShas on Berakhot', h: 'גליון הש״ס', a: '2a,2b' }],
}), [{
  tractate: 'Berakhot', title: 'Gilyon HaShas on Berakhot', hebrewTitle: 'גליון הש״ס',
  amudCount: 2, amudim: '2a;2b',
}]);
const margins = marginCoverage([], ['Berakhot']);
assert.equal(margins.length, 1);
assert.equal(margins[0].status, 'no imported margin file');

console.log('daf commentary coverage helpers: 12 checks passed');
