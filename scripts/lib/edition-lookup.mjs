// the export writes file names and its index without some characters of an edition's name (a colon, a slash, a quote), b/c they cannot go in a path, but a merged text lists its parts by their full names, so an exact match finds nothing and a printed edition with a stated license was recorded as having none
const bare = (s) => String(s ?? '').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();

// the index entry for a part of a merged text, or null, two entries that differ only in punctuation are never guessed between
export function findEdition(entries, title) {
  const exact = entries.find((e) => e.versionTitle === title);
  if (exact) return exact;
  const key = bare(title);
  if (!key) return null;
  const near = entries.filter((e) => bare(e.versionTitle) === key);
  return near.length === 1 ? near[0] : null;
}

// the license the edition's own file states, an entry found by its letters alone also has to carry the full name inside the file, or it counts as having no license
export function statedLicense(title, entry, meta) {
  if (!entry || !meta) return '';
  if (entry.versionTitle !== title && String(meta.versionTitle ?? '').trim() !== String(title).trim()) return '';
  return String(meta.license ?? '').trim();
}
