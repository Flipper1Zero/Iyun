import { classify } from './rights-lib.mjs';

export function isClearedHebrewLicense(license) {
  const kind = classify(license);
  return kind === 'open' || kind === 'nc';
}

export function mergedHebrewEditionIsCleared(parts, mergedLicense = '') {
  if (Array.isArray(parts) && parts.length) {
    return parts.every((part) => part && isClearedHebrewLicense(part.license));
  }
  return isClearedHebrewLicense(mergedLicense);
}

// Candidates retain source-index order except that fully open licenses win over
// non-commercial licenses, then primary versions win within the same class.
export function chooseClearedHebrewVersion(candidates, metadataByUrl) {
  return candidates
    .map((entry, index) => ({
      entry,
      index,
      metadata: metadataByUrl.get(entry.json_url) || {},
      kind: classify((metadataByUrl.get(entry.json_url) || {}).license || ''),
    }))
    .filter((item) => item.kind === 'open' || item.kind === 'nc')
    .sort((a, b) =>
      (a.kind === 'open' ? 0 : 1) - (b.kind === 'open' ? 0 : 1) ||
      Number(!!b.metadata.isPrimary) - Number(!!a.metadata.isPrimary) ||
      a.index - b.index
    )[0] || null;
}
