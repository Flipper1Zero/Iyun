// rdr-03 pilot: align a locally cloned dicta vocalized tractate with our canonical text and write a report, b/c the vocalized edition is cc by-sa with the version unstated so nothing from it is copied into the repository or the site, only counts and short gap excerpts of our text go in the report (see docs/implementation/LICENSING-RESEARCH.md); usage: node scripts/editorial/nikud-pilot.mjs Berakhot <path to dicta .txt> [--out .cache/nikud-berakhot.json]
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { align, gaps, splitDicta } from './nikud-align-lib.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const [tractate, file] = process.argv.slice(2);
if (!tractate || !file) {
  console.error('usage: node scripts/editorial/nikud-pilot.mjs <Tractate> <dicta.txt>');
  process.exit(2);
}
const oi = process.argv.indexOf('--out');
const out = path.resolve(
  root,
  oi > 0 ? process.argv[oi + 1] : '.cache/nikud-' + tractate.toLowerCase() + '.json'
);
function ours() {
  if (tractate === 'Berakhot') {
    const w = {};
    vm.runInNewContext(fs.readFileSync(clientPath(root, 'daf-data.js'), 'utf8'), { window: w });
    return w.IYUN_DAFS;
  }
  const n = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'names.json'), 'utf8'));
  return JSON.parse(
    fs.readFileSync(path.join(root, 'texts', 'daf', n.dafs[tractate] + '.json'), 'utf8')
  ).dapim;
}
const theirs = splitDicta(fs.readFileSync(file, 'utf8'));
const rows = [];
let W = 0,
  M = 0,
  E = 0,
  C = 0,
  A = 0,
  O = 0;
for (const d of ours()) {
  const id = d.dafEn || d.id;
  const v = theirs[id];
  // verse citations in parentheses are the edition's own additions (dicta omits them) so they come out of the comparison and are counted separately
  const whole = [d.mishnah, d.gemara].filter(Boolean).join(' ');
  const cites = (whole.match(/\([^)]*\)/g) || []).join(' ').split(/\s+/).filter(Boolean).length;
  const text = whole.replace(/\([^)]*\)/g, ' ');
  C += cites;
  if (v === undefined) {
    rows.push({ id, status: 'no vocalized text', words: text.split(/\s+/).length });
    continue;
  }
  const r = align(text, v);
  r.map.forEach((m, i) => {
    if (m === null) /['"׳״’\u05F3\u05F4]/.test(r.canonical[i]) ? (A += 1) : (O += 1);
  });
  W += r.words;
  M += r.matched;
  E += r.exact;
  rows.push({
    id,
    words: r.words,
    matched: r.matched,
    ratio: +r.ratio.toFixed(4),
    exact: r.exact,
    loose: r.loose,
    gaps: gaps(r, 4).slice(0, 5),
  });
}
const missing = Object.keys(theirs).filter((k) => !rows.some((r) => r.id === k));
const rep = {
  tractate,
  generated: new Date().toISOString(),
  source: 'Dicta vocalized Bavli (local clone, not redistributed)',
  words: W,
  citationWordsExcluded: C,
  matched: M,
  unmatchedAbbreviations: A,
  unmatchedOther: O,
  ratio: +(M / W).toFixed(4),
  exact: E,
  amudim: rows.length,
  vocalizedOnly: missing,
  low: rows.filter((r) => r.ratio < 0.9).map((r) => r.id),
  rows,
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(rep, null, 1));
console.log(
  tractate +
    ': ' +
    M +
    ' of ' +
    W +
    ' words matched (' +
    ((100 * M) / W).toFixed(2) +
    '%), unmatched ' +
    A +
    ' with abbreviation marks and ' +
    O +
    ' other, exact spelling ' +
    E +
    ', amudim ' +
    rows.length +
    ', below 90%: ' +
    rep.low.length +
    ', vocalized-only amudim: ' +
    missing.length
);
