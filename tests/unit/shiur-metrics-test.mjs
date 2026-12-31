// no microphone, file input or provider, the only source is the already bundled tractate
import { createRequire } from 'node:module';
import { transcriptScores, locationScores } from '../../scripts/research/shiur-metrics.mjs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const matcher = require('../../src/js/shiur-match.js');
globalThis.window = {};
require('../../src/js/daf-data.js');
const fixtures = ['15a', '15b'].map((id) => {
  const daf = window.IYUN_DAFS.find((page) => page.dafEn === id);
  return (daf.mishnah + ' ' + daf.gemara).trim().split(/\s+/);
});
const split = fixtures[0].length;
const source = fixtures.flat();
const heard = [], truth = [];
function point(time, index) {
  return {
    time,
    page: index < split ? '15a' : '15b',
    segment: index < split ? index : index - split,
  };
}
function say(word) {
  const start = heard.length * 0.5;
  heard.push({ word, start, end: start + 0.4 });
  return start;
}
for (const start of [10, split + 10]) {
  for (let index = start; index < start + 36; index++) {
    truth.push(point(say(source[index]), index));
  }
  'now we go back to the text'.split(' ').forEach(say);
}
const before = JSON.stringify(heard);
const result = matcher.align(heard, source);
const byStart = new Map(result.words.map((word) => [word.start, word]));
const measured = locationScores(truth.map((expected) => {
  const hit = byStart.get(expected.time);
  return { expected, actual: hit ? point(hit.start, hit.w) : null };
}));
console.log('Synthetic direct word locations', measured);
assert.equal(JSON.stringify(heard), before);
assert.equal(measured.wrongPage, 0);
assert.equal(measured.wrongSegment, 0);
assert.ok(measured.coverage > 0.75);
assert.ok(result.words.some((word) => word.w < split));
assert.ok(result.words.some((word) => word.w >= split));

const gold = { page: 'fixture-a', segment: 2, time: 1 };
const cases = locationScores([
  { expected: gold, actual: { ...gold, time: 1.25 } },
  { expected: gold, actual: null },
  { expected: gold, actual: { ...gold, page: 'fixture-b' } },
  { expected: gold, actual: { ...gold, segment: 3 } },
]);
assert.equal(cases.coverage, 0.75);
assert.equal(cases.wrongPageRate, 1 / 3);
assert.equal(cases.wrongSegmentRate, 0.5);
assert.equal(cases.missed, 1);
assert.equal(cases.meanSeconds, 0.25);
assert.equal(cases.p95Seconds, 0.25);
assert.equal(cases.timed, 1);
assert.equal(locationScores([{ expected: gold }]).wrongPageRate, null);
assert.equal(locationScores([]).p95Seconds, null);
assert.throws(() => locationScores([{ expected: gold, actual: { ...gold, time: -1 } }]));

const scores = transcriptScores([
  { language: 'en', speaker: 1, reference: 'red blue', hypothesis: 'red' },
  { language: 'en', speaker: 1, reference: 'green', hypothesis: 'green' },
  { language: 'en', speaker: 2, reference: '', hypothesis: 'noise' },
  { language: 'he', speaker: 2, reference: source[0], hypothesis: source[0] },
  { language: 'arc', speaker: 2, reference: '', hypothesis: '' },
]);
assert.equal(scores.length, 4);
assert.equal(scores[0].wer, 1 / 3);
assert.equal(scores[0].cer, 4 / 12);
assert.equal(scores[1].wer, null);
assert.equal(scores[1].wordErrors, 1);
assert.equal(scores[2].cer, 0);
assert.equal(scores[3].cer, null);
assert.throws(() => transcriptScores([{ language: 'en', speaker: 'private' }]));
assert.ok(!JSON.stringify(scores).includes('green'));
console.log('Synthetic evaluation passed.');
