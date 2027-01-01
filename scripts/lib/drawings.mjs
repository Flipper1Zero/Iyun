// the small drawings of an edition, "like this:" in Tosafot on an eruv or a sown field, are pictures inside its lines and the build takes every tag out of them
// they are kept beside the text and not in it, b/c marks and notes are stored by the number of the word
import { stripFootnotes } from './text-residue.mjs';
const INLINE = /^data:image\/(?:png|jpe?g|gif);base64,[A-Za-z0-9+/]+=*$/;
// those inside a footnote go with the footnote. '' for a picture that is only a link to another site or missing in the source
export const picturesIn = (raw) =>
  [...stripFootnotes(String(raw || '')).matchAll(/<img\b[^>]*>/gi)].map(([tag]) => {
    const src = (/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag) || []).slice(1).find(Boolean)?.replace(/\s+/g, '') || '';
    return INLINE.test(src) ? src : '';
  });
// -> [[the line as the build writes it, [picture, ...]], ...]
// a picture on a line of its own goes with the line before it, "in this shape:", b/c an empty line is not shown
export function drawingsOf(raw, clean) {
  const out = [];
  let last = '', waiting = [];
  const add = (text, pics) => {
    const same = out.length && out[out.length - 1][0] === text ? out[out.length - 1] : null;
    if (same) same[1].push(...pics);
    else out.push([text, pics]);
  };
  const walk = (v) => {
    if (typeof v === 'string') {
      const pics = picturesIn(v), text = clean(v);
      if (!text) {
        if (pics.length && last) add(last, pics);
        else waiting.push(...pics);
        return;
      }
      last = text;
      if (pics.length || waiting.length) add(text, [...waiting.splice(0), ...pics]);
    } else if (v && typeof v === 'object') {
      last = ''; // never the end of another chapter
      for (const x of Object.values(v)) walk(x);
    }
  };
  walk(raw);
  return out;
}
