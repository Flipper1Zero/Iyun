// some sources carry html as escaped text (&lt;p&gt;), which only turns into a real tag after the entities are decoded, so the usual tag strip never sees it. this removes the few tags that appear that way: <p> and </p> and <br> become a space, a closed <sup>n</sup> note marker is dropped, and an unclosed <sup> takes its footnote text to the end of the line with it (the build already drops footnote text everywhere else). angle brackets that are part of the text, like <aḥa> or <Torah> in an emendation, are not touched.
export function stripHtmlResidue(s) {
  if (typeof s !== 'string' || !s.includes('<')) return s;
  return s
    .replace(/<\/?p\s*\/?>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<sup(\s[^>]*)?>\s*\d*\s*<\/sup>/gi, '')
    .replace(/<sup(\s[^>]*)?>(?![\s\S]*<\/sup>)[\s\S]*$/i, '');
}

// a footnote is <i class="footnote">...</i> and may hold more <i>...</i> (a Latin or Greek term in italics), so matching up to the first </i> left the rest of the note in the line (Yerushalmi, 1,600+ strings, IY-T029). this walks the nesting and drops the whole note, with the <sup class="footnote-marker"> before it
// the notes of the Yerushalmi translation are dropped above, but some of their numbers are typed into the line with no tag ("the first of Sivan4, and"), where they read as part of the sentence. a number stuck to the end of a word is one of those. verse numbers (Num.19:19), "up to25 years", "every24hours", a "Mishnah12" that may be a reference, and the misprint "Eterna1" are not
export function stripStuckNoteNumbers(s) {
  if (typeof s !== 'string' || !/\d/.test(s)) return s;
  return s
    .replace(/(?<=[\p{Ll}\p{Script=Hebrew}]{2})(?<!(?:\bto|\bevery|Mishnah|Halakhah|Eterna))\d{1,3}(?![\d’'\p{L}]|[:–-]\d)/gu, '')
    .replace(/(?<=\p{Ll}{3}(?:\.|\]))\d{1,3}(?=”|$)|(?<=\p{Ll}{2}\])\d{1,3}(?=[ .,;])/gu, '');
}
// the notes of the Ohr Sameach are his own glosses, printed under his text, not those of an editor, so they stay, in brackets where their star stands
export const OWN_NOTES = /^Ohr Sameach on /;
export const notesInLine = (s) => walkNotes(s, (note) => ' [' + note.trim() + '] ');
export const stripFootnotes = (s) => walkNotes(s, () => '');
function walkNotes(s, keep) {
  if (typeof s !== 'string' || s.indexOf('footnote') < 0) return s;
  const open = /<i class="footnote[^"]*">/g;
  const tag = /<(\/?)i(\s[^>]*)?>/gi;
  let out = '',
    pos = 0,
    m;
  while ((m = open.exec(s))) {
    if (m.index < pos) continue;
    out += s.slice(pos, m.index);
    tag.lastIndex = m.index + m[0].length;
    let depth = 1,
      t;
    while (depth && (t = tag.exec(s))) depth += t[1] ? -1 : 1;
    pos = depth ? s.length : tag.lastIndex; // an unclosed note takes the rest of the line
    out += keep(s.slice(m.index + m[0].length, depth ? pos : pos - 4));
    open.lastIndex = pos;
  }
  return (out + s.slice(pos)).replace(/<sup class="footnote-marker">[\s\S]*?<\/sup>/g, '');
}
