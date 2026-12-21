// some sources carry html as escaped text (&lt;p&gt;), which only turns into a real tag after the entities are decoded, so the usual tag strip never sees it. this removes the few tags that appear that way: <p> and </p> and <br> become a space, a closed <sup>n</sup> note marker is dropped, and an unclosed <sup> takes its footnote text to the end of the line with it (the build already drops footnote text everywhere else). angle brackets that are part of the text, like <aḥa> or <Torah> in an emendation, are not touched.
export function stripHtmlResidue(s) {
  if (typeof s !== 'string' || !s.includes('<')) return s;
  return s
    .replace(/<\/?p\s*\/?>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<sup(\s[^>]*)?>\s*\d*\s*<\/sup>/gi, '')
    .replace(/<sup(\s[^>]*)?>(?![\s\S]*<\/sup>)[\s\S]*$/i, '');
}
