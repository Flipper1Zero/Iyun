// x12/cx-08: the boundary report flags a range that ends mid-clause, leaves ranges that end on a break, a section end or the amud end alone, and never edits the files it reads, run: node tests/unit/range-boundaries-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { suspectBoundaries, reportTractate, isBreak } from '../../scripts/editorial/range-boundaries.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let total = 0,
  failed = 0;
const ok = (name, cond, detail = '') => {
  total++;
  if (!cond) failed++;
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? ' :: ' + detail : ''));
};

const keys = ['m0', 'm1', 'm2', 'm3', 'g0', 'g1', 'g2', 'g3', 'g4'];
const marks = { m1: '.', g2: '״?' };
const ranges = [
  { cat: 'statement', start: 'm0', end: 'm0' }, // mid-clause
  { cat: 'statement', start: 'm1', end: 'm1' }, // ends on a full stop
  { cat: 'question', start: 'm2', end: 'm3' }, // ends the mishnah section
  { cat: 'answer', start: 'g0', end: 'g2' }, // ends on a quoted question mark
  { cat: 'attack', start: 'g3', end: 'g4' }, // ends the amud
];
const out = suspectBoundaries(keys, ranges, marks);
ok('a range that ends mid-clause is listed', out.length === 1 && out[0].range === 0 && out[0].end === 'm0', JSON.stringify(out));
ok('the report gives the nearest breaks around it', out[0]?.nearestBreakBefore === null && out[0]?.nearestBreakAfter === 'm1', JSON.stringify(out[0]));
ok('a quote mark around the break still counts', isBreak('״?') && isBreak(':') && !isBreak('״') && !isBreak(''));
ok('a range end that is not in the text is skipped, not guessed', suspectBoundaries(keys, [{ cat: 'statement', start: 'm0', end: 'x9' }], marks).length === 0);

const before = fs.readFileSync(path.join(root, 'annotations/berakhot.json'), 'utf8');
const report = reportTractate(root, 'Berakhot');
ok('berakhot is checked against its punctuation file', report && report.checked > 100, JSON.stringify(report && { checked: report.checked }));
ok('the 2a split inside the opening mishnah is listed', !!report?.suspects.some((s) => s.daf === '2a' && s.end === 'm15'));
ok('the punctuation is named as machine output', report?.machine === true);
ok('the annotation file is unchanged', fs.readFileSync(path.join(root, 'annotations/berakhot.json'), 'utf8') === before);
ok('a tractate with no punctuation file gives no report', reportTractate(root, 'Nazir') === null);

console.log((failed ? '✗ ' : '✓ ') + (total - failed) + '/' + total + ' passed');
process.exit(failed ? 1 : 0);
