// reviewer tool: lists where two punctuation layers disagree (a = baseline or any layer, b = another layer) with canonical context, as a decision sheet, then builds a candidate layer from the reviewer's decisions. Nothing here publishes anything: the candidate is machine+human work in progress (reviewed:false) and must be signed with scripts/editorial/review-layer.mjs, usage: node scripts/editorial/punct-compare.mjs sheet --tractate Berakhot --b punctuation/berachot.json --dapim 2a,2b --out .cache/punct-sheet.json, the reviewer fills "decision": "a" | "b" | "neither" for each row, then node scripts/editorial/punct-compare.mjs apply --sheet .cache/punct-sheet.json --out .cache/punct-candidate.json
import fs from 'node:fs';
import path from 'node:path';
import { loadTractate, root } from './review-lib.mjs';
import { dafWords } from './nikud-layer-build.mjs';
import { baseline, disagreements } from './punct-lib.mjs';
const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : null;
};
const toLayer = (rd) => {
  const l = {};
  for (const [k, v] of Object.entries((rd && rd.s) || {})) (l[k] ||= { p: '', s: '' }).s = v;
  for (const [k, v] of Object.entries((rd && rd.p) || {})) (l[k] ||= { p: '', s: '' }).p = v;
  return l;
};
export function makeSheet(dapim, layerB, dafs) {
  const rows = [];
  for (const d of dapim) {
    if (dafs && !dafs.includes(d.dafEn)) continue;
    const ws = dafWords(d),
      a = baseline(ws),
      b = toLayer(layerB.dafim && layerB.dafim[d.dafEn]);
    for (const r of disagreements(ws, a, b)) rows.push({ daf: d.dafEn, ...r });
  }
  return rows;
}
// the mark a decision selects: "a" keeps the baseline's mark at that place, "b" the other layer's, "neither" leaves it out
export function applySheet(dapim, layerB, rows) {
  const out = {};
  for (const d of dapim) {
    const ws = dafWords(d),
      a = baseline(ws),
      b = toLayer(layerB.dafim && layerB.dafim[d.dafEn]);
    const mine = rows.filter((r) => r.daf === d.dafEn && /^(a|b)$/.test(r.decision));
    if (!mine.length) continue;
    const rec = { p: Object.create(null), s: Object.create(null) };
    for (const r of mine) {
      const src = r.decision === 'a' ? a : b;
      const v = Object.hasOwn(src, r.key) ? src[r.key] : null;
      if (!v || typeof v.s !== 'string' || !/^(end|question|open|close)$/.test(String(r.kind)))
        continue;
      const side = r.kind === 'open' ? 'p' : 's';
      const ch =
        r.kind === 'end' ? (v.s.match(/[.:!]/) || [''])[0] : r.kind === 'question' ? '?' : '״';
      if (ch) rec[side][r.key] = (Object.hasOwn(rec[side], r.key) ? rec[side][r.key] : '') + ch;
    }
    out[d.dafEn] = rec;
  }
  return out;
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const cmd = process.argv[2];
  if (cmd === 'sheet') {
    const lt = loadTractate(arg('--tractate') || 'Berakhot');
    const rows = makeSheet(
      lt.dapim,
      JSON.parse(fs.readFileSync(path.resolve(root, arg('--b')), 'utf8')),
      (arg('--dapim') || '').split(',').filter(Boolean)
    );
    const out = path.resolve(root, arg('--out') || '.cache/punct-sheet.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(
      out,
      JSON.stringify({ tractate: arg('--tractate') || 'Berakhot', b: arg('--b'), rows }, null, 1)
    );
    console.log(
      'sheet:',
      rows.length,
      'disagreements ->',
      path.relative(root, out),
      '(fill "decision": a | b | neither)'
    );
  } else if (cmd === 'apply') {
    const sheet = JSON.parse(fs.readFileSync(path.resolve(root, arg('--sheet')), 'utf8'));
    const lt = loadTractate(sheet.tractate);
    const layer = applySheet(
      lt.dapim,
      JSON.parse(fs.readFileSync(path.resolve(root, sheet.b), 'utf8')),
      sheet.rows
    );
    const out = path.resolve(root, arg('--out') || '.cache/punct-candidate.json');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(
      out,
      JSON.stringify({
        tractate: sheet.tractate,
        kind: 'punctuation',
        machine: true,
        reviewed: false,
        source: 'Reviewer decisions between the Iyun baseline and ' + sheet.b,
        dafim: layer,
      })
    );
    console.log(
      'candidate layer:',
      Object.keys(layer).length,
      'amudim ->',
      path.relative(root, out),
      '(unreviewed: sign with review-layer.mjs before it can ship)'
    );
  } else console.error('usage: punct-compare.mjs sheet|apply ...');
}
