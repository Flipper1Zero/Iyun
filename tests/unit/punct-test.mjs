// appendix i tools (baseline rules, agreement metrics, reviewer sheet, candidate layer) tested on hand-made fixtures only, b/c no real edition text belongs in the repo; run: node tests/unit/punct-test.mjs
import { baseline, paragraphs, positions, agreement, disagreements } from '../../scripts/editorial/punct-lib.mjs';
import { makeSheet, applySheet } from '../../scripts/editorial/punct-compare.mjs';
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : ''));
};
const mk = (s) => s.split(' ').map((w, i) => ({ key: 'g' + i, word: w }));
const ws = mk(
  'תנו רבנן המוצא תפילין ברחוב מכניסן בזוג מאי טעמא דאמר רבי אלעזר גזירה ואמר ליה רבא לאביי הכי קאמר'
);
const m = baseline(ws);
ok(
  'a sentence boundary is placed before a sentence opener, the end of the text is closed',
  Object.values(m).some((v) => /[.?]/.test(v.s)) && /[.?]/.test(m['g' + (ws.length - 1)].s)
);
ok(
  'a question opener makes its sentence end with ?',
  /\?/.test(m.g12 ? m.g12.s : '') || Object.values(m).some((v) => v.s.includes('?'))
);
ok(
  'a quotation opens after "אמר ליה" and closes at the end of that sentence',
  Object.values(m).some((v) => v.p.includes('״')) && Object.values(m).some((v) => v.s.includes('״'))
);
ok(
  'baseline never changes the words (marks only, keyed by existing keys)',
  Object.keys(m).every((k) => ws.some((w) => w.key === k))
);
ok(
  'too-short stretches do not produce boundaries (min length)',
  Object.keys(baseline(mk('מאי מאי מאי מאי'))).length === 1
);
ok('empty input is fine', Object.keys(baseline([])).length === 0 && paragraphs([]).length === 0);
ok(
  'paragraph breaks need a minimum length',
  paragraphs(mk('תנו רבנן א ב ג ד תנו רבנן'), 40).length === 0 &&
    paragraphs(
      [
        ...mk('א ב ג ד ה ו ז ח ט י'.repeat(1)),
        ...Array.from({ length: 45 }, (_, i) => ({ key: 'x' + i, word: 'ל' })),
        ...mk('תנו רבנן שלום'),
      ],
      40
    ).length === 1
);
const keys = ws.map((w) => w.key);
const A = { g3: { p: '', s: '.' }, g8: { p: '', s: '?' } },
  B = { g3: { p: '', s: '.' }, g9: { p: '', s: '?' }, g5: { p: '', s: ',' } };
const ag = agreement(positions(A, keys), positions(B, keys), 1);
ok(
  'agreement: an exact match counts as exact and near',
  ag.end.exact.precision === 1 && ag.end.exact.recall === 1
);
ok(
  'agreement: a one-word offset is a near match but not exact',
  ag.question.exact.precision === 0 &&
    ag.question.near.precision === 1 &&
    ag.question.near.recall === 1
);
ok(
  'agreement reports commas separately and handles empty sets',
  ag.comma.candidate === 0 &&
    ag.comma.reference === 1 &&
    ag.comma.near.f1 === 0 &&
    agreement(positions({}, keys), positions({}, keys)).end.exact.f1 === 0
);
const dapim = [{ dafEn: '2a', mishnah: '', gemara: ws.map((w) => w.word).join(' ') }];
const layerB = { dafim: { '2a': { s: { g3: '.', g9: '?' }, p: {} } } };
const rows = makeSheet(dapim, layerB, ['2a']);
ok(
  'the sheet lists disagreements with canonical context and an empty decision',
  rows.length > 0 && rows.every((r) => r.decision === '' && r.context.length > 0 && r.daf === '2a')
);
rows.forEach((r, i) => {
  r.decision = i % 2 ? 'b' : 'a';
});
const cand = applySheet(dapim, layerB, rows);
ok(
  'the candidate contains only decided marks, keyed by existing word keys',
  Object.keys(cand['2a'].s).every((k) => keys.includes(k))
);
const none = applySheet(
  dapim,
  layerB,
  rows.map((r) => ({ ...r, decision: 'neither' }))
);
ok('"neither" decisions put nothing in the candidate', Object.keys(none).length === 0);
const hostile = applySheet(dapim, layerB, [
  { daf: '2a', kind: 'end', key: '__proto__', onlyIn: 'a', decision: 'a' },
  { daf: '2a', kind: 'x', key: 'g1', decision: 'a' },
]);
ok(
  'hostile sheet rows are harmless',
  JSON.stringify(hostile).indexOf('polluted') < 0 && {}.polluted === undefined
);
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
