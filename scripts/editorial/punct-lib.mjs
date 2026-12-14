// appendix i: a transparent rule-based baseline for sentence boundaries, question marks, quotation spans and paragraph breaks over unpunctuated talmudic words, plus the metrics used to compare any two punctuation layers. Output is a suggestion layer in the same shape as punctuation/<slug>.json ({ p: {key: pre}, s: {key: post} } per daf): machine-made, unreviewed, a display layer only, it does not predict commas, rules are cue-word lists written for this project (not copied from any model); see docs/implementation/PUNCTUATION-EVAL.md
const L = (w) => String(w || '').replace(/[^א-ת]/g, '');
const set = (a) => new Set(a.map((x) => x.split(' ').map(L).join(' ')));
// sentence openers (one or two words); a boundary is placed before them when enough words have passed since the last one
const STARTS1 = set([
  'תניא',
  'תנן',
  'מתניתין',
  'ותניא',
  'דתניא',
  'והתניא',
  'איתמר',
  'אמר',
  'אמרו',
  'אלא',
  'והא',
  'ואמאי',
  'מאי',
  'מנא',
  'מנלן',
  'היכי',
  'כיצד',
  'מיתיבי',
  'תא',
  'ת"ש',
  'ותו',
  'רמי',
  'איבעיא',
  'בעו',
  'פשיטא',
  'לימא',
  'אמאי',
  'מנין',
  'והאמר',
  'אי',
  'האי',
  'הני',
]);
const STARTS2 = set([
  'תנו רבנן',
  'תא שמע',
  'מאי טעמא',
  'מאי שנא',
  'איבעיא להו',
  'מנא הני',
  'מנלן דכתיב',
  'תנא היכא',
  'אמר ליה',
  'אמר רבי',
  'אמר רב',
  'אמר רבא',
  'אמר אביי',
  'אמר שמואל',
  'אמר ר',
  'אמרי ליה',
]);
const QUESTION = set([
  'מאי',
  'מנא',
  'מנלן',
  'היכי',
  'אמאי',
  'מנין',
  'למה',
  'מאן',
  'לימא',
  'וכי',
  'האם',
  'ואמאי',
  'מאי טעמא',
]);
const SPEAKERS = set([
  'רבי',
  'ר',
  'רב',
  'רבא',
  'אביי',
  'שמואל',
  'רבה',
  'ריש',
  'רבן',
  'עולא',
  'אמימר',
  'רבינא',
  'רב פפא',
]);
const MINLEN = 4;
export function baseline(words) {
  // words: [{ key, word }] in reading order; returns { key: { p, s } } for the keys that get a mark
  const n = words.map((x) => L(x.word));
  const marks = {};
  const put = (i, side, ch) => {
    const k = words[i].key;
    (marks[k] ||= { p: '', s: '' })[side] += ch;
  };
  let last = -1; // index of the last word of the previous sentence
  const bounds = [];
  for (let i = 0; i < words.length; i++) {
    const two = i + 1 < n.length ? n[i] + ' ' + n[i + 1] : '';
    const start = STARTS2.has(two) || STARTS1.has(n[i]);
    // "אמר" right after a speaker clause is the verb of an ongoing quote frame, not a new sentence by itself
    if (start && i - last - 1 >= MINLEN) {
      bounds.push(i - 1);
      last = i - 1;
    }
  }
  bounds.push(words.length - 1);
  let begin = 0;
  for (const end of bounds) {
    if (end < begin) continue;
    const seg = n.slice(begin, end + 1);
    const q =
      QUESTION.has(seg[0]) ||
      (seg.length > 1 && QUESTION.has(seg[0] + ' ' + seg[1])) ||
      seg.slice(0, 4).some((w) => w === L('מאי') || w === L('אמאי'));
    put(end, 's', q ? '?' : '.');
    // quotation span: "אמר ליה|לי|להו|לה X" or "אמר <speaker> [name]" opens a quote at the next word and closes at the end of the sentence
    for (let i = begin; i < end; i++) {
      const verb = n[i].replace(/^[וד]/, '');
      if (verb !== L('אמר') && verb !== L('אמרי') && verb !== L('קאמר')) continue;
      let j = i + 1;
      if (['ליה', 'לי', 'להו', 'לה', 'לך'].includes(n[j])) j += 1;
      else if (SPEAKERS.has(n[j]))
        j += 2; // title + name
      else continue;
      if (j <= end - 1) {
        put(j, 'p', '״');
        put(end, 's', '״');
      }
      break;
    }
    begin = end + 1;
  }
  return marks;
}
// paragraph breaks: before a strong sugya opener once a paragraph has at least `min` words (a suggestion for reviewers, no reference exists)
const PARA = set([
  'תנו רבנן',
  'מתניתין',
  'איבעיא להו',
  'תא שמע',
  'מיתיבי',
  'תניא',
  'מנלן',
  'מנא הני',
]);
export function paragraphs(words, min = 40) {
  const n = words.map((x) => L(x.word)),
    out = [];
  let since = 0;
  for (let i = 0; i < words.length; i++, since++) {
    const two = i + 1 < n.length ? n[i] + ' ' + n[i + 1] : '';
    if (since >= min && (PARA.has(two) || PARA.has(n[i]))) {
      out.push(words[i].key);
      since = 0;
    }
  }
  return out;
}
const KIND = { end: /[.:]/, question: /[?]/, comma: /[,;]/, quoteOpen: null, quoteClose: null };
// the marks of one layer as sets of positions: { end:Set, question:Set, comma:Set, open:Set, close:Set } over word indexes (the index of the word the mark is attached to)
export function positions(layer, keys) {
  const idx = new Map(keys.map((k, i) => [k, i]));
  const out = {
    end: new Set(),
    question: new Set(),
    comma: new Set(),
    open: new Set(),
    close: new Set(),
  };
  for (const [k, v] of Object.entries(layer || {})) {
    if (!idx.has(k)) continue;
    const i = idx.get(k),
      s = v.s || '',
      p = v.p || '';
    if (/[.:!]/.test(s)) out.end.add(i);
    if (/\?/.test(s)) out.question.add(i);
    if (/[,;]/.test(s)) out.comma.add(i);
    if (p.includes('״')) out.open.add(i);
    if (s.includes('״')) out.close.add(i);
  }
  return out;
}
// agreement between a candidate and a reference: exact and within +-tol words, precision / recall / f1 per mark kind, the reference is only another layer (often machine-made), so this is agreement, not accuracy
export function agreement(cand, ref, tol = 1) {
  const res = {};
  for (const kind of ['end', 'question', 'comma', 'open', 'close']) {
    const a = [...cand[kind]],
      b = [...ref[kind]];
    const near = (x, set) => {
      for (let d = -tol; d <= tol; d++) if (set.has(x + d)) return true;
      return false;
    };
    const exactP = a.filter((x) => ref[kind].has(x)).length,
      exactR = b.filter((x) => cand[kind].has(x)).length;
    const nearP = a.filter((x) => near(x, ref[kind])).length,
      nearR = b.filter((x) => near(x, cand[kind])).length;
    const f = (p, r) => (p + r ? (2 * p * r) / (p + r) : 0);
    const pe = a.length ? exactP / a.length : 0,
      re = b.length ? exactR / b.length : 0,
      pn = a.length ? nearP / a.length : 0,
      rn = b.length ? nearR / b.length : 0;
    res[kind] = {
      candidate: a.length,
      reference: b.length,
      exact: { precision: +pe.toFixed(4), recall: +re.toFixed(4), f1: +f(pe, re).toFixed(4) },
      near: { precision: +pn.toFixed(4), recall: +rn.toFixed(4), f1: +f(pn, rn).toFixed(4) },
    };
  }
  return res;
}
// disagreements for a reviewer: places where A and B differ, with our own canonical words around them
export function disagreements(wordsList, a, b, ctx = 5) {
  const keys = wordsList.map((w) => w.key),
    pa = positions(a, keys),
    pb = positions(b, keys),
    out = [];
  for (const kind of ['end', 'question', 'open', 'close']) {
    const all = new Set([...pa[kind], ...pb[kind]]);
    for (const i of [...all].sort((x, y) => x - y)) {
      const inA = pa[kind].has(i),
        inB = pb[kind].has(i);
      if (inA === inB) continue;
      out.push({
        kind,
        key: keys[i],
        onlyIn: inA ? 'a' : 'b',
        context: wordsList
          .slice(Math.max(0, i - ctx), i + ctx + 1)
          .map((w) => w.word)
          .join(' '),
        decision: '',
      });
    }
  }
  return out;
}
