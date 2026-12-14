// rdr-03: builds a nikud layer (nikud/<slug>.json) from a vocalized edition lined up with the canonical words, the layer holds only the vocalized form of words that matched, keyed by the reader's word keys (m#/g#) with a hash of each canonical word, plus the edition's name/license/attribution, it never carries the canonical text and is unreviewed (reviewed:false) until signed with scripts/editorial/review-layer.mjs
//   node scripts/editorial/nikud-layer-build.mjs --tractate Berakhot --vocalized <json { "2a": "vocalized text", ... }> --edition-name "..." --license "..." [--attribution "..."] [--url ...] [--out nikud/berakhot.json]
// the vocalized input is not shipped or committed unless its license allows (see docs/implementation/NIKUD-PILOT.md), b/c the editions carry their own terms, so tests use hand-made fixtures only
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { plain, loose, lcs, tokens } from './nikud-align-lib.mjs';
import { loadTractate, root } from './review-lib.mjs';
const L = createRequire(import.meta.url)('../../src/js/text-layers.js');
// the words of a daf cut exactly like gemara.js cuts them (mishnah first, minus the paragraph's printed first word, then the gemara) so the keys match what the reader draws
export function dafWords(d) {
  const letters = (s) => String(s || '').replace(/[^א-ת]/g, '');
  let m = (d.mishnah || '').trim() ? d.mishnah.trim().split(/\s+/) : [];
  const fw = d.perekFirstWord ? letters(d.perekFirstWord) : null;
  if (fw && m.length && letters(m[0]) === fw) m = m.slice(1);
  const out = m.map((w, i) => ({ key: 'm' + i, word: w }));
  (d.gemara || '')
    .trim()
    .split(/\s+/)
    .forEach((w, i) => out.push({ key: 'g' + i, word: w }));
  return out;
}
export function buildLayer(dapim, vocalized) {
  const dafim = {};
  const stats = { amudim: 0, words: 0, covered: 0 };
  for (const d of dapim) {
    const text = vocalized[d.dafEn];
    if (typeof text !== 'string') continue;
    const cw = dafWords(d).filter((x) => plain(x.word));
    const vt = tokens(text);
    const pairs = lcs(
      cw.map((x) => loose(plain(x.word))),
      vt.map((t) => loose(t.key))
    );
    const rec = {};
    for (const [i, j] of pairs) {
      const v = vt[j].raw.replace(/[^א-תֽ-ׇֿ־֑-ׇ'"׳״]/g, '').replace(/["׳״']/g, (c) => c);
      if (L.compatible(cw[i].word, vt[j].raw))
        rec[cw[i].key] = {
          v: vt[j].raw.replace(/[,.:;?!]+$/g, ''),
          h: L.hash4(L.letters(cw[i].word)),
        };
    }
    dafim[d.dafEn] = rec;
    stats.amudim++;
    stats.words += cw.length;
    stats.covered += Object.keys(rec).length;
  }
  return { dafim, stats };
}
const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : null;
};
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const tractate = arg('--tractate'),
    src = arg('--vocalized');
  if (!tractate || !src || !arg('--edition-name') || !arg('--license')) {
    console.error(
      'usage: node scripts/editorial/nikud-layer-build.mjs --tractate T --vocalized file.json --edition-name N --license L [--attribution A] [--url U] [--out path]'
    );
    process.exit(2);
  }
  const lt = loadTractate(tractate);
  const { dafim, stats } = buildLayer(lt.dapim, JSON.parse(fs.readFileSync(src, 'utf8')));
  const out = path.resolve(
    root,
    arg('--out') ||
      'nikud/' +
        String(lt.dapim[0].masechetEn || lt.slug)
          .toLowerCase()
          .replace(/\s+/g, '-') +
        '.json'
  );
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(
    out,
    JSON.stringify({
      tractate,
      kind: 'nikud',
      machine: true,
      reviewed: false,
      edition: {
        name: arg('--edition-name'),
        license: arg('--license'),
        attribution: arg('--attribution') || '',
        url: arg('--url') || '',
      },
      dafim,
    })
  );
  console.log(
    'nikud layer:',
    stats.amudim,
    'amudim,',
    stats.covered,
    'of',
    stats.words,
    'words covered ->',
    path.relative(root, out),
    '(unreviewed, not shipped)'
  );
}
