const OPEN = /^(Public Domain|PD|CC0|CC-BY|CC-BY-SA)$/i;
const NC = /^(CC-BY-NC|CC-BY-NC-SA)$/i;

export function licenseClass(license) {
  const value = String(license || '').trim();
  if (OPEN.test(value)) return 'open';
  if (NC.test(value)) return 'nc';
  return 'unknown';
}

export function isReusableLicense(license) {
  return licenseClass(license) !== 'unknown';
}

export function chooseHebrewCandidate(candidates, metadataByUrl) {
  return [...(candidates || [])]
    .map((entry, index) => {
      const metadata = metadataByUrl instanceof Map
        ? metadataByUrl.get(entry.json_url)
        : metadataByUrl?.[entry.json_url];
      const kind = licenseClass(metadata?.license);
      return { entry, metadata: metadata || {}, kind, index };
    })
    .filter((item) => item.kind !== 'unknown')
    .sort((a, b) => {
      const primary = Number(b.metadata.isPrimary === true) - Number(a.metadata.isPrimary === true);
      if (primary) return primary;
      const open = Number(b.kind === 'open') - Number(a.kind === 'open');
      if (open) return open;
      const ap = Number(a.metadata.priority);
      const bp = Number(b.metadata.priority);
      if (Number.isFinite(ap) && Number.isFinite(bp) && ap !== bp) return ap - bp;
      return a.index - b.index;
    })[0]?.entry || null;
}

export function mergedSourcesReusable(pairs) {
  return Array.isArray(pairs) && pairs.length > 0 &&
    pairs.every((pair) => isReusableLicense(pair.license));
}
