// x12/cx-08: lists argument ranges whose last word is not followed by a clause break in the machine punctuation, so a reviewer can look at a split that lands mid-clause, it only reports and never changes or approves a range, run: node scripts/editorial/range-boundaries.mjs [--tractate=Berakhot] [--json]
import clientPaths from '../lib/client-paths.cjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const { clientPath } = clientPaths;
// a mark counts as a clause break when it holds one of these, quote marks around it do not matter
const BREAK = /[.:?!;,]/;

export function isBreak(mark) {
  return typeof mark === 'string' && BREAK.test(mark);
}

// keys is the reader's word order for the amud, marks maps a word key to the punctuation after it, returns one entry per suspect range end, the amud's last word and the last word of a section (mishnah then gemara) count as breaks b/c the text itself ends there
export function suspectBoundaries(keys, ranges, marks) {
  const out = [];
  const lastKey = keys[keys.length - 1];
  (ranges || []).forEach((range, i) => {
    const at = keys.indexOf(range.end);
    if (at < 0) return;
    const end = range.end,
      next = keys[at + 1];
    if (end === lastKey) return;
    if (next && next.replace(/\d+$/, '') !== end.replace(/\d+$/, '')) return;
    if (isBreak(marks[end])) return;
    const prev = keys.slice(0, at + 1).reverse().find((k) => isBreak(marks[k]));
    const after = keys.slice(at + 1).find((k) => isBreak(marks[k]));
    out.push({ range: i, cat: range.cat, end, nearestBreakBefore: prev || null, nearestBreakAfter: after || null });
  });
  return out;
}

function loadApi(root) {
  const api = {};
  vm.runInNewContext(fs.readFileSync(clientPath(root, 'annotation-data.js'), 'utf8'), api);
  return api.IYUN_ANNOTATION;
}

// reads the annotation and punctuation files under root for one tractate and returns { checked, suspects }, tractates without a punctuation file give null
export function reportTractate(root, tractate) {
  const pIndex = JSON.parse(fs.readFileSync(path.join(root, 'punctuation/index.json'), 'utf8'));
  // the punctuation files use the source's own spelling of the name, so the match ignores a th or kh difference
  const norm = (s) => s.toLowerCase().replace(/kh/g, 'ch').replace(/[^a-z]/g, '');
  const pName = pIndex.tractates.find((t) => norm(t) === norm(tractate));
  if (!pName) return null;
  const punct = JSON.parse(fs.readFileSync(path.join(root, 'punctuation', pName + '.json'), 'utf8'));
  const annFile = fs
    .readdirSync(path.join(root, 'annotations'))
    .find((f) => f.endsWith('.json') && (f === norm(tractate) + '.json' || f.startsWith(tractate.toLowerCase().replace(/ /g, '-') + '-') || f === tractate.toLowerCase() + '.json'));
  if (!annFile) return null;
  const doc = JSON.parse(fs.readFileSync(path.join(root, 'annotations', annFile), 'utf8'));
  let source;
  if (doc.tractate === 'Berakhot') {
    const sandbox = { window: {} };
    vm.runInNewContext(fs.readFileSync(clientPath(root, 'daf-data.js'), 'utf8'), sandbox);
    source = sandbox.window.IYUN_DAFS;
  } else {
    const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
    source = JSON.parse(fs.readFileSync(path.join(root, 'texts/daf', names.dafs[doc.tractate] + '.json'), 'utf8')).dapim;
  }
  const api = loadApi(root);
  const suspects = [];
  let checked = 0;
  for (const [daf, annotation] of Object.entries(doc.dapim)) {
    const text = source.find((d) => d.dafEn === daf),
      marks = punct.dafim?.[daf]?.s;
    if (!text || !marks) continue;
    checked++;
    for (const s of suspectBoundaries(api.tokenKeys(text), annotation.ranges, marks))
      suspects.push({ daf, status: annotation.status, ...s });
  }
  return { tractate: doc.tractate, punctuation: punct.source, machine: !!punct.machine, checked, suspects };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const arg = (n) => process.argv.find((a) => a.startsWith('--' + n + '='))?.split('=')[1];
  const tractate = arg('tractate') || 'Berakhot';
  const report = reportTractate(root, tractate);
  if (!report) {
    console.log('No punctuation or annotation file for ' + tractate + ', nothing to check');
    process.exit(0);
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(
      report.tractate + ': ' + report.checked + ' amudim checked against ' + (report.machine ? 'machine ' : '') + 'punctuation, ' + report.suspects.length + ' range ends to look at'
    );
    for (const s of report.suspects)
      console.log('  ' + s.daf + ' range ' + (s.range + 1) + ' (' + s.cat + ', ' + s.status + ') ends at ' + s.end + ', nearest breaks ' + (s.nearestBreakBefore || '-') + ' / ' + (s.nearestBreakAfter || '-'));
    console.log('Report only: nothing was changed or approved.');
  }
}
