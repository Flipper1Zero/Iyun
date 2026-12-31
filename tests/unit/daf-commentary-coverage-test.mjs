import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { commentaryCoverage, countComments, marginCoverage, summarizeDaf, summarizeTractate, sourceAmud, classifyGap, traceGaps } from '../../scripts/research/audit-daf-commentary-coverage.mjs';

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

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-margin-test-'));
try {
  const lower = path.join(temp, 'berakhot.json');
  const upper = path.join(temp, 'Berakhot.json');
  fs.writeFileSync(lower, JSON.stringify({ tractate: 'berakhot', dapim: { '2a': { refs: ['a'] } } }));
  fs.writeFileSync(upper, JSON.stringify({ tractate: 'Berakhot', dapim: { '2a': { refs: ['a', 'b'] }, '2b': { refs: ['c'] } } }));
  const canonical = marginCoverage([lower, upper], ['Berakhot'], {
    berakhot: 'Berakhot',
  });
  assert.equal(canonical.length, 1);
  assert.equal(canonical[0].tractate, 'Berakhot');
  assert.equal(canonical[0].status, 'imported');
  assert.equal(canonical[0].amudCount, 2);
  assert.equal(canonical[0].markerCount, 3);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}

console.log('daf commentary coverage helpers: 18 checks passed');

const fake={he:[[],[],[['test']],[],[['next']]]};
assert.deepEqual(sourceAmud(fake,'2a'),{state:'source-present',segments:1});
assert.deepEqual(sourceAmud(fake,'2b'),{state:'source-empty',segments:0});
assert.deepEqual(sourceAmud(fake,'3a'),{state:'source-present',segments:1});
assert.throws(()=>sourceAmud(fake,'0a'));
assert.equal(sourceAmud(null,'2a').state,'book-not-indexed');
assert.equal(sourceAmud({he:{}},'2a').state,'source-shape-review');
const row={tractate:'Example',daf:'2a',hasRashi:true,hasRashbamFallback:false,hasTosafot:false};
const present=traceGaps([row],()=>fake,()=>fake,()=>'ship');
assert.equal(present.length,1);
assert.equal(present[0].status,'reader-layer-gap-review');
assert.equal(traceGaps([row],()=>fake,()=>null,()=>'withhold')[0].status,'source-withheld-rights');
assert.equal(traceGaps([row],()=>null,()=>null,()=>null)[0].status,'acquire-or-reconcile-source');
assert.equal(traceGaps([{...row,daf:'2b'}],()=>fake,()=>fake,()=>'ship')[0].status,'source-empty-check-printed-edition');
