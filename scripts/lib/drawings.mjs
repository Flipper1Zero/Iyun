// the small drawings of an edition, "like this:" in Tosafot on an eruv or a sown field, are pictures inside its lines and the build takes every tag out of them
// they are kept beside the text and not in it, b/c marks and notes are stored by the number of the word
import { stripFootnotes } from './text-residue.mjs';
const INLINE = /^data:image\/(?:png|jpe?g|gif);base64,[A-Za-z0-9+/]+=*$/;
// -> [[the line as the build writes it, [picture, ...]], ...], '' for a picture that is only a link to another site or missing in the source
export function drawingsOf(raw, clean, out = []) {
  if (typeof raw === 'string') {
    // those inside a footnote go with the footnote
    const pics = [...stripFootnotes(raw).matchAll(/<img\b[^>]*>/gi)].map(([tag]) => {
      const src = (/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag) || []).slice(1).find(Boolean)?.replace(/\s+/g, '') || '';
      return INLINE.test(src) ? src : '';
    });
    const text = pics.length ? clean(raw) : '';
    if (text) out.push([text, pics]);
  } else if (raw && typeof raw === 'object') for (const v of Object.values(raw)) drawingsOf(v, clean, out);
  return out;
}
