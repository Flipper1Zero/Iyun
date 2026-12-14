// lines up a punctuated plain-text edition (one unit per line, marks as separate tokens) with the words of the daf reader and writes the marks it can place, usage: node scripts/editorial/punctuation-align.mjs <punctuated.txt> <daf-data.js> <out.json>
import fs from 'fs';
import vm from 'vm';

const [textPath, dafPath, outPath] = process.argv.slice(2);
if (!textPath || !dafPath || !outPath) {
  console.error('usage: node scripts/editorial/punctuation-align.mjs <punctuated.txt> <daf-data.js> <out.json>');
  process.exit(2);
}

const letters = (s) => s.replace(/[^א-ת]/g, '');

// the daf words, cut the same way gemara.js cuts them so the keys match what the reader draws
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(dafPath, 'utf8'), sandbox);
const dafs = sandbox.window.IYUN_DAFS;
const mine = [];
for (const d of dafs) {
  let m = (d.mishnah || '').trim() ? d.mishnah.trim().split(/\s+/) : [];
  const fw = d.perekFirstWord ? letters(d.perekFirstWord) : null;
  if (fw && m.length && letters(m[0]) === fw) m = m.slice(1);
  m.forEach((w, i) => mine.push({ daf: d.dafEn, key: 'm' + i, raw: w, n: letters(w) }));
  d.gemara
    .trim()
    .split(/\s+/)
    .forEach((w, i) => mine.push({ daf: d.dafEn, key: 'g' + i, raw: w, n: letters(w) }));
}

// the punctuated text, marks hang on the word before them, a quote opens the word after it
const theirs = [];
const MARKS = new Set([',', '.', ':', ';', '?', '!', '?!', '"', '—']);
for (const line of fs.readFileSync(textPath, 'utf8').split('\n')) {
  let quoteOpen = false;
  let pre = '';
  for (const t of line.trim().split(/\s+/)) {
    if (!t) continue;
    if (!MARKS.has(t)) {
      theirs.push({ n: letters(t), pre, post: '' });
      pre = '';
      continue;
    }
    if (t === '—') continue;
    const last = theirs[theirs.length - 1];
    if (t === '"') {
      if (quoteOpen && last) {
        last.post += '״';
        quoteOpen = false;
      } else {
        pre += '״';
        quoteOpen = true;
      }
    } else if (last) last.post += t;
  }
}

const A = mine.filter((x) => x.n);
const B = theirs.filter((x) => x.n);

// anchors: runs of six words that occur once on each side, kept in order by a longest increasing run
const N = 6;
const gram = (arr, i) => arr.slice(i, i + N).map((x) => x.n).join(' ');
const count = (arr) => {
  const c = new Map();
  for (let i = 0; i + N <= arr.length; i++) {
    const g = gram(arr, i);
    c.set(g, c.has(g) ? -1 : i);
  }
  return c;
};
const ca = count(A);
const cb = count(B);
const pairs = [];
for (const [g, i] of ca) if (i >= 0 && cb.get(g) >= 0) pairs.push([i, cb.get(g)]);
pairs.sort((x, y) => x[0] - y[0]);
const tails = [];
const prev = new Array(pairs.length).fill(-1);
const at = [];
for (let k = 0; k < pairs.length; k++) {
  let lo = 0;
  let hi = tails.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pairs[tails[mid]][1] < pairs[k][1]) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0) prev[k] = tails[lo - 1];
  tails[lo] = k;
  at[lo] = k;
}
const chain = [];
for (let k = tails.length ? tails[tails.length - 1] : -1; k >= 0; k = prev[k]) chain.push(pairs[k]);
chain.reverse();

const matched = new Map();
// inside and between anchors a small table finds the common words
function fill(a0, a1, b0, b1) {
  if (a1 - a0 > 4000 || b1 - b0 > 4000) return;
  const w = b1 - b0 + 1;
  const T = new Uint16Array((a1 - a0 + 1) * w);
  for (let i = a1 - a0 - 1; i >= 0; i--)
    for (let j = b1 - b0 - 1; j >= 0; j--)
      T[i * w + j] = A[a0 + i].n === B[b0 + j].n ? T[(i + 1) * w + j + 1] + 1 : Math.max(T[(i + 1) * w + j], T[i * w + j + 1]);
  let i = 0;
  let j = 0;
  while (i < a1 - a0 && j < b1 - b0) {
    if (A[a0 + i].n === B[b0 + j].n) {
      matched.set(a0 + i, b0 + j);
      i++;
      j++;
    } else if (T[(i + 1) * w + j] >= T[i * w + j + 1]) i++;
    else j++;
  }
}
let ai = 0;
let bi = 0;
for (const [pa, pb] of chain) {
  if (pa < ai || pb < bi) continue;
  fill(ai, pa, bi, pb);
  for (let k = 0; k < N; k++) matched.set(pa + k, pb + k);
  ai = pa + N;
  bi = pb + N;
}
fill(ai, A.length, bi, B.length);

// marks go on only where the daf word has none yet, the printed text already carries some periods and colons
const out = {};
const stats = {};
const END = /[.:,;?!״"]$/;
A.forEach((x, i) => {
  const s = (stats[x.daf] = stats[x.daf] || { words: 0, matched: 0, marks: 0 });
  s.words++;
  if (!matched.has(i)) return;
  s.matched++;
  const t = B[matched.get(i)];
  const d = (out[x.daf] = out[x.daf] || { s: {}, p: {} });
  if (t.post && !END.test(x.raw)) {
    d.s[x.key] = t.post;
    s.marks++;
  }
  if (t.pre) d.p[x.key] = t.pre;
});
for (const k of Object.keys(out)) if (!Object.keys(out[k].s).length && !Object.keys(out[k].p).length) delete out[k];

// the file says where the marks came from and that nobody has checked them, the reader shows that next to the switch
const slug = String(sandbox.window.IYUN_DAFS[0].masechetEn).toLowerCase().replace(/\s+/g, '-');
fs.writeFileSync(
  outPath,
  JSON.stringify({
    tractate: sandbox.window.IYUN_DAFS[0].masechetEn,
    source: 'Punctuation projected onto the text by Joshua Waxman (Punctuated, github.com/joshwaxman/Punctuated), lined up with this edition by Iyun',
    machine: true,
    reviewed: false,
    dafim: out,
  })
);
const indexPath = outPath.replace(/[^/]*$/, 'index.json');
const index = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : { tractates: [] };
if (!index.tractates.includes(slug)) index.tractates.push(slug);
index.tractates.sort();
fs.writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n');
const low = Object.entries(stats).filter(([, s]) => s.matched / s.words < 0.9).map(([d, s]) => d + ' ' + Math.round((100 * s.matched) / s.words) + '%');
const total = Object.values(stats).reduce((a, s) => ({ w: a.w + s.words, m: a.m + s.matched, k: a.k + s.marks }), { w: 0, m: 0, k: 0 });
console.log('daf words', total.w, 'matched', total.m, '(' + Math.round((100 * total.m) / total.w) + '%)', 'marks placed', total.k);
console.log('dapim under 90% matched:', low.length ? low.join(', ') : 'none');
