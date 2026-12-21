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
export function stripFootnotes(s) {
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
    open.lastIndex = pos;
  }
  return (out + s.slice(pos)).replace(/<sup class="footnote-marker">[\s\S]*?<\/sup>/g, '');
}
