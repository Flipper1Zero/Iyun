// appendix i evaluation: runs the baseline over bavli (berakhot, compared with the waxman-projected layer in punctuation/) and over yerushalmi (no reference layer exists: structural statistics only), always reported separately, run: node scripts/editorial/punct-eval.mjs [--json]
import fs from 'node:fs';
import path from 'node:path';
import { loadTractate, root } from './review-lib.mjs';
import { dafWords } from './nikud-layer-build.mjs';
import { baseline, paragraphs, positions, agreement } from './punct-lib.mjs';
export function evalBavliBerakhot() {
  const lt = loadTractate('Berakhot');
  const ref = JSON.parse(fs.readFileSync(path.join(root, 'punctuation', 'berachot.json'), 'utf8'));
  const total = { end: [0, 0], question: [0, 0], open: [0, 0], close: [0, 0] };
  const sums = {
    cand: { end: 0, question: 0, open: 0, close: 0 },
    ref: { end: 0, question: 0, open: 0, close: 0 },
    exactP: { end: 0, question: 0, open: 0, close: 0 },
    exactR: { end: 0, question: 0, open: 0, close: 0 },
    nearP: { end: 0, question: 0, open: 0, close: 0 },
    nearR: { end: 0, question: 0, open: 0, close: 0 },
  };
  let dafs = 0,
    words = 0,
    sentLens = [];
  for (const d of lt.dapim) {
    const rd = ref.dafim && ref.dafim[d.dafEn];
    if (!rd) continue;
    const ws = dafWords(d),
      keys = ws.map((w) => w.key);
    const cand = baseline(ws);
    const pc = positions(cand, keys),
      pr = positions(
        {
          ...Object.fromEntries(
            Object.keys(rd.s || {}).map((k) => [k, { s: rd.s[k], p: (rd.p || {})[k] || '' }])
          ),
          ...Object.fromEntries(
            Object.keys(rd.p || {})
              .filter((k) => !(rd.s || {})[k])
              .map((k) => [k, { s: '', p: rd.p[k] }])
          ),
        },
        keys
      );
    const ag = agreement(pc, pr, 1);
    for (const k of Object.keys(total)) {
      sums.cand[k] += ag[k].candidate;
      sums.ref[k] += ag[k].reference;
      sums.exactP[k] += Math.round(ag[k].exact.precision * ag[k].candidate);
      sums.exactR[k] += Math.round(ag[k].exact.recall * ag[k].reference);
      sums.nearP[k] += Math.round(ag[k].near.precision * ag[k].candidate);
      sums.nearR[k] += Math.round(ag[k].near.recall * ag[k].reference);
    }
    dafs++;
    words += ws.length;
    const ends = [...pc.end, ...pc.question].sort((a, b) => a - b);
    let prev = -1;
    for (const e of ends) {
      sentLens.push(e - prev);
      prev = e;
    }
  }
  const f1 = (p, r) => (p + r ? +((2 * p * r) / (p + r)).toFixed(3) : 0);
  const out = {
    corpus:
      'Bavli: Berakhot (reference = Waxman-projected layer in punctuation/berachot.json, itself machine-made)',
    amudim: dafs,
    words,
    kinds: {},
  };
  for (const k of ['end', 'question', 'open', 'close']) {
    const pe = sums.cand[k] ? sums.exactP[k] / sums.cand[k] : 0,
      re = sums.ref[k] ? sums.exactR[k] / sums.ref[k] : 0,
      pn = sums.cand[k] ? sums.nearP[k] / sums.cand[k] : 0,
      rn = sums.ref[k] ? sums.nearR[k] / sums.ref[k] : 0;
    out.kinds[k] = {
      candidate: sums.cand[k],
      reference: sums.ref[k],
      exactF1: f1(pe, re),
      nearF1: f1(pn, rn),
      exact: { precision: +pe.toFixed(3), recall: +re.toFixed(3) },
      near: { precision: +pn.toFixed(3), recall: +rn.toFixed(3) },
    };
  }
  sentLens.sort((a, b) => a - b);
  out.baselineSentenceWordsMedian = sentLens[Math.floor(sentLens.length / 2)] || 0;
  return out;
}
export function statsYerushalmi() {
  const names = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'names.json'), 'utf8'));
  const slug = Object.entries(names.books || {}).find(([t]) =>
    /^Jerusalem Talmud Berakhot$/.test(t)
  );
  if (!slug)
    return {
      corpus: 'Yerushalmi',
      note: 'no Yerushalmi book in the local library',
      evaluated: false,
    };
  const rec = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'b', slug[1] + '.json'), 'utf8'));
  const flat = [];
  const walk = (x) =>
    Array.isArray(x) ? x.forEach(walk) : typeof x === 'string' && x.trim() && flat.push(x);
  walk(rec.he);
  const ws = flat
    .join(' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => ({ key: 'y' + i, word: w }));
  const m = baseline(ws);
  const marked = Object.values(m).reduce((n, v) => n + (/[.?]/.test(v.s) ? 1 : 0), 0);
  return {
    corpus: 'Yerushalmi: Jerusalem Talmud Berakhot (' + (rec.heV && rec.heV.title) + ')',
    words: ws.length,
    evaluated: false,
    note: 'No reference punctuation exists for the Yerushalmi, so only structure is reported; the rules were written for Bavli Aramaic and Yerushalmi (Western Aramaic, different formulae) needs its own cue lists and a human-checked sample before any score means anything.',
    sentenceEndsSuggested: marked,
    meanWordsPerSentence: marked ? +(ws.length / marked).toFixed(1) : 0,
  };
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const r = { bavli: evalBavliBerakhot(), yerushalmi: statsYerushalmi() };
  if (process.argv.includes('--json')) console.log(JSON.stringify(r, null, 1));
  else {
    console.log(r.bavli.corpus + ': ' + r.bavli.amudim + ' amudim, ' + r.bavli.words + ' words');
    for (const [k, v] of Object.entries(r.bavli.kinds))
      console.log(
        '  ' +
          k.padEnd(9) +
          'candidate ' +
          String(v.candidate).padStart(5) +
          ' reference ' +
          String(v.reference).padStart(5) +
          '  F1 exact ' +
          v.exactF1 +
          '  within 1 word ' +
          v.nearF1 +
          '  (P ' +
          v.near.precision +
          ' R ' +
          v.near.recall +
          ')'
      );
    console.log(
      '  baseline median sentence length (words): ' + r.bavli.baselineSentenceWordsMedian
    );
    console.log(
      r.yerushalmi.corpus +
        ': ' +
        (r.yerushalmi.note || '') +
        (r.yerushalmi.words
          ? ' words ' +
            r.yerushalmi.words +
            ', suggested sentence ends ' +
            r.yerushalmi.sentenceEndsSuggested +
            ', mean words/sentence ' +
            r.yerushalmi.meanWordsPerSentence
          : '')
    );
  }
}
