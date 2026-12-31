// which Ein Mishpat note belongs to which small letter in the gemara, a note names its letters itself ({{ד"מ|ב}} {{ד"מ|ג}} is one note for two letters), so the notes are linked by what they say and not by counting them
const ABC = 'אבגדהוזחטיכלמנסעפצקרשת';
const UNITS = 'אבגדהוזחט';
// the place of a letter on the page, in print they run through the alphabet so כ is the eleventh, a pair like יא is read as a number, 0 for anything else
export function place(s) {
  const l = String(s).replace(/[^\u05D0-\u05EA]/g, '');
  if (l.length === 1) return ABC.indexOf(l) + 1;
  if (l === 'טו' || l === 'טז') return l === 'טו' ? 15 : 16;
  if (l.length === 2 && 'יכ'.includes(l[0]) && UNITS.includes(l[1])) return 'יכ'.indexOf(l[0]) * 10 + 11 + UNITS.indexOf(l[1]);
  return 0;
}

// the letters one note says it belongs to, as numbers
export const noteLetters = (para) => [...para.matchAll(/\{\{ד"מ\|([^}|]*)[^}]*\}\}/g)].map((m) => place(m[1]));

// markers: the letters on the page in order, notes: [{ letters, text }] with text null when it was withheld, returns { notes: Map(number -> text) } or { why }, a page goes in whole or not at all
export function linkNotes(markers, notes) {
  if (!markers.length) return { why: 'noMarkers' };
  if (!markers.every((m, i) => place(m) === i + 1)) return { why: 'irregular' };
  if (!notes || !notes.length) return { why: 'noNotes' };
  const named = notes.filter((n) => n.letters.length).length;
  // a page where no note names its letter can only be counted, one note for one letter
  if (!named) {
    if (notes.length !== markers.length) return { why: 'countMismatch' };
    return { notes: new Map(notes.map((n, i) => [i + 1, n.text])) };
  }
  if (named !== notes.length) return { why: 'letterMissing' };
  const out = new Map();
  for (const n of notes)
    for (const l of n.letters) {
      if (!l || l > markers.length) return { why: 'letterNotOnPage' };
      if (out.has(l)) return { why: 'letterTwice' };
      out.set(l, n.text);
    }
  return out.size === markers.length ? { notes: out } : { why: 'letterWithoutNote' };
}
