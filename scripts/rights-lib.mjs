// FND-03: per-edition rights decisions for the public build. Every book record says which Hebrew and English edition it carries and under what license; this file turns that into ship / strip-English / withhold. Unknown or missing rights never ship. Pure functions, no file access except loadOverrides().
import fs from 'node:fs';
import path from 'node:path';
const OPEN = /^(public domain|pd|cc0|cc-by|cc-by-sa)$/i;
const NC = /(^|[-\s])nc([-\s]|$)/i;
// 'open' | 'nc' | 'unknown' for one license string; a mixed text ("A; B") is as restricted as its most restricted part
export function classify(license) {
  const parts = String(license ?? '')
    .split(';')
    .map((x) => x.trim());
  const rank = { open: 0, nc: 1, unknown: 2 };
  let worst = 'open';
  for (const p of parts) {
    const c = OPEN.test(p) ? 'open' : NC.test(p) && !/^cc-by-sa$/i.test(p) ? 'nc' : 'unknown';
    if (rank[c] > rank[worst]) worst = c;
  }
  return worst;
}
// policy 'transition' = the build default until the owner clears or removes the editions whose license is unstated: everything that shipped before keeps shipping, but each such edition is flagged in the manifest (no new unreviewed text may be added silently). 'allow-nc' (default, the owner's existing position for this non-commercial site, see docs/LICENSES.md) or 'open' (only open licenses; the recommended setting if the site ever becomes commercial or redistributes data, see docs/implementation/LICENSING-RESEARCH.md)
export function policyAllows(cls, policy) {
  return cls === 'open' || (cls === 'nc' && policy !== 'open') || (cls === 'unknown' && policy === 'transition');
}
// an override is the owner's (or a named reviewer's) written clearance of one edition: { "<slug>": { he?: "open", en?: "open", reason, approvedBy, date } }, it only counts with a reason and a name
export function loadOverrides(root) {
  const f = path.join(root, 'scripts', 'rights-overrides.json');
  if (!fs.existsSync(f)) return {};
  const all = JSON.parse(fs.readFileSync(f, 'utf8'));
  const ok = {};
  for (const [k, v] of Object.entries(all))
    if (v && typeof v.reason === 'string' && v.reason.trim() && typeof v.approvedBy === 'string' && v.approvedBy.trim()) ok[k] = v;
  return ok;
}
function side(v, hasText, policy, override) {
  if (!hasText) return { present: false };
  const cls = classify(v?.license);
  const cleared = override && /^(open|nc)$/.test(override) ? override : null;
  const effective = cleared || cls;
  return {
    present: true,
    edition: v?.title || '',
    license: v?.license || '',
    source: v?.source || '',
    class: cls,
    mixed: !!v?.mixed,
    parts: v?.parts,
    override: cleared ? 'cleared by override' : undefined,
    allowed: policyAllows(effective, policy),
    unreviewed: effective === 'unknown' ? true : undefined,
  };
}
// rec: a built texts/b/<slug>.json record. action: 'ship' | 'strip-en' (English not allowed, Hebrew is) | 'withhold' (Hebrew not allowed). Records with no text at all (pure outlines) ship.
export function decideBook(rec, slug, policy = 'allow-nc', overrides = {}) {
  const o = overrides[slug] || {};
  const he = side(rec.heV, !!rec.he, policy, o.he),
    en = side(rec.enV, !!rec.en, policy, o.en);
  let action = 'ship';
  if (he.present && !he.allowed) action = 'withhold';
  else if (en.present && !en.allowed) action = 'strip-en';
  return { slug, title: rec.title || slug, action, he, en };
}

// the Gemara daf files (texts/daf/<file>.json) carry their editions as one sentence per layer in `sources` ("Vilna Talmud (public domain), digitized on Hebrew Wikisource (CC-BY-SA), ..."). The class of a layer is that of its most restricted named license; a layer that names none is unknown.
const TOKEN = /public domain|\bCC0\b|\bCC-BY-NC(?:-SA|-ND)?\b|\bCC-BY-SA\b|\bCC-BY\b/gi;
export function classifySentence(text) {
  const found = String(text || '').match(TOKEN) || [];
  if (!found.length) return 'unknown';
  return classify(found.map((t) => (/public domain/i.test(t) ? 'Public Domain' : t)).join('; '));
}
// -> { action: 'ship' | 'strip-en' | 'withhold', layers: { gemara: {class, allowed, text}, ... } }; the Hebrew layers decide withholding, the English layer only strips the translation
export function decideDaf(rec, policy = 'allow-nc', override = {}) {
  const layers = {};
  let action = 'ship';
  for (const [name, text] of Object.entries(rec.sources || {})) {
    const cls = override[name] && /^(open|nc)$/.test(override[name]) ? override[name] : classifySentence(text);
    const allowed = policyAllows(cls, policy);
    layers[name] = { class: cls, allowed, text: String(text) };
    if (!allowed && name !== 'english' && action !== 'withhold') action = 'withhold';
    if (!allowed && name === 'english' && action === 'ship') action = 'strip-en';
  }
  for (const need of ['gemara']) if (!layers[need]) action = 'withhold'; // a daf file that does not say where its text comes from is not shipped
  return { action, layers };
}
