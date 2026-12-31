// a merged text that mixes in an edition with no stated license is held whole, though a printed edition with a license often has all of it but a line or two, these books are built from the exact editions listed in scripts/library-edition-repairs.json
import { createHash } from 'node:crypto';
import { policyAllows, classify } from './rights-lib.mjs';

const filled = (v) => typeof v === 'string' && v.replace(/<[^>]+>/g, '').trim() !== '';
export const count = (v) => (filled(v) ? 1 : v && typeof v === 'object' ? Object.values(v).reduce((n, x) => n + count(x), 0) : 0);

// puts a second volume into the places the first leaves empty, a place both have keeps the first
export function fillGaps(a, b) {
  if (!count(b)) return a;
  if (!count(a)) return b;
  if (typeof a === 'string' || typeof b === 'string') return a;
  if (Array.isArray(a) !== Array.isArray(b)) throw Error('The editions are divided differently');
  if (Array.isArray(a)) return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => fillGaps(a[i] ?? (Array.isArray(b[i]) ? [] : ''), b[i] ?? (Array.isArray(a[i]) ? [] : '')));
  const out = { ...a };
  for (const k of Object.keys(b)) out[k] = k in a ? fillGaps(a[k], b[k]) : b[k];
  return out;
}

export function repairEntries(title, repair, entries) {
  return repair.editions.map((want) => {
    const found = entries.filter((e) => e.json_url === want.url);
    if (found.length !== 1) throw Error('Listed Hebrew edition missing or ambiguous: ' + title + ', ' + want.versionTitle);
    return found[0];
  });
}

export function buildRepair(title, repair, files) {
  if (!repair.editions.length || files.length !== repair.editions.length) throw Error('Listed Hebrew edition missing: ' + title);
  repair.editions.forEach((want, i) => {
    const got = files[i] || {};
    const same = got.title === title && got.language === 'he' && got.actualLanguage === 'he' && ['versionTitle', 'license', 'versionSource'].every((k) => got[k] === want[k]);
    if (!same || !policyAllows(classify(want.license), 'allow-nc')) throw Error('Listed Hebrew edition changed: ' + title + ', ' + want.versionTitle);
    // a correction may join two lines, a lost chapter may not pass
    if (count(got.text) < want.segments * 0.99) throw Error('Listed Hebrew edition lost text: ' + title + ', ' + want.versionTitle);
  });
  const parts = repair.editions.map((e) => ({ title: e.versionTitle, source: e.versionSource, license: e.license }));
  return {
    text: files.map((f) => f.text).reduce(fillGaps),
    heV: {
      ...parts[0],
      license: [...new Set(parts.map((p) => p.license))].join('; '),
      ...(parts.length > 1 ? { mixed: true, parts } : {}),
      ...(repair.leavesOut ? { leavesOut: repair.leavesOut } : {}),
      sourceTextSha256: createHash('sha256').update(JSON.stringify(files.map((f) => f.text))).digest('hex'),
    },
  };
}
