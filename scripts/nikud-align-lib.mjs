// rdr-03 alignment (pure), matches the words of a canonical amud with the words of a vocalized edition, word for word, without ever changing the canonical text, a canonical word is covered only when the vocalized word with the same consonants sits in a matching run, b/c everything else stays unvocalized (original shown)
export const NIKUD = /[֑-ֽֿ-ׇ]/g; // cantillation, vowel points, dagesh, shin/sin dots; keeps maqaf (U+05BE) for the caller to split on
export function plain(w) {
  return String(w || '')
    .normalize('NFC')
    .replace(NIKUD, '')
    .replace(/[־]/g, '')
    .replace(/[^א-ת]/g, ''); // letters only: quotes, geresh, punctuation and digits drop out
}
export function tokens(text) {
  return String(text || '')
    .replace(/[־‐-―—-]/g, ' ')
    .split(/\s+/)
    .map((raw) => ({ raw, key: plain(raw) }))
    .filter((t) => t.key);
}
// spelling differences between the full (maleh) and defective (haser) vocalized editions and the printed text are not errors, so yod and vav matres are ignored for matching only
export function loose(k) {
  return k.replace(/[וי]/g, '');
}
// longest common subsequence of two key lists, returns pairs [i, j] of equal keys, the full table is fine b/c one amud is small
export function lcs(a, b, eq = (x, y) => x === y) {
  const n = a.length,
    m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = eq(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let i = 0,
    j = 0;
  while (i < n && j < m) {
    if (eq(a[i], b[j])) {
      out.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return out;
}
// canonical is a string, vocalized is a string, returns { words, matched, exact, loose, ratio, spans, map } where map[i] is the vocalized form of canonical word i or null
export function align(canonical, vocalized) {
  const A = tokens(canonical),
    B = tokens(vocalized);
  const pairs = lcs(
    A.map((t) => loose(t.key)),
    B.map((t) => loose(t.key))
  );
  const map = new Array(A.length).fill(null);
  let exact = 0;
  for (const [i, j] of pairs) {
    map[i] = B[j].raw;
    if (A[i].key === B[j].key) exact++;
  }
  return {
    words: A.length,
    vocalizedWords: B.length,
    matched: pairs.length,
    exact,
    loose: pairs.length - exact,
    ratio: A.length ? pairs.length / A.length : 0,
    map,
    canonical: A.map((t) => t.raw),
  };
}
// a run of canonical words with no match, at least min long, is where the editions really differ (a human looks at these)
export function gaps(res, min = 3) {
  const out = [];
  let s = -1;
  for (let i = 0; i <= res.map.length; i++) {
    const miss = i < res.map.length && res.map[i] === null;
    if (miss && s < 0) s = i;
    if (!miss && s >= 0) {
      if (i - s >= min)
        out.push({ from: s, to: i - 1, words: res.canonical.slice(s, i).join(' ') });
      s = -1;
    }
  }
  return out;
}
// dicta text file -> { '2a': text, '2b': text }, header lines look like '*** דף ב. ***' (a) and '*** דף ב: ***' (b)
const HEB_NUM = {
  א: 1,
  ב: 2,
  ג: 3,
  ד: 4,
  ה: 5,
  ו: 6,
  ז: 7,
  ח: 8,
  ט: 9,
  י: 10,
  כ: 20,
  ל: 30,
  מ: 40,
  נ: 50,
  ס: 60,
  ע: 70,
  פ: 80,
  צ: 90,
  ק: 100,
  ר: 200,
  ש: 300,
  ת: 400,
};
export function hebNum(s) {
  let n = 0;
  for (const c of s.replace(/[^א-ת]/g, '')) n += HEB_NUM[c] || 0;
  return n;
}
export function splitDicta(text) {
  const out = {};
  let cur = null;
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*\*\*\*\s*דף\s+([^\s.:*]+)\s*([.:])\s*\*\*\*\s*$/.exec(line);
    if (m) {
      cur = hebNum(m[1]) + (m[2] === '.' ? 'a' : 'b');
      out[cur] = '';
      continue;
    }
    if (cur) out[cur] += ' ' + line;
  }
  return out;
}
