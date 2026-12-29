export function decodeXml(value) {
  return String(value || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

export function stripXmlText(value) {
  return decodeXml(String(value || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ').trim();
}

function tagValues(xml, tag) {
  const out = [];
  const re = new RegExp('<tei:' + tag + '\\b([^>]*)>([\\s\\S]*?)<\\/tei:' + tag + '>', 'gi');
  for (const match of String(xml || '').matchAll(re)) out.push({ attrs: match[1], text: stripXmlText(match[2]) });
  return out;
}

function attr(attrs, name) {
  const re = new RegExp("(?:^|\\s)" + name + "=[\\x22']([^\\x22']*)[\\x22']", "i");
  return re.exec(attrs || '')?.[1] || '';
}

export function classifyTeiLicense(name, url = '') {
  const value = (String(name || '') + ' ' + String(url || '')).toLowerCase();
  if (/all rights reserved|copyright|proprietary|fair use|permission required/.test(value)) return 'restricted';
  if (/cc0|public domain|public-domain|pd0|united states government work/.test(value)) return 'public-domain-or-cc0';
  if (/by[-\s]?nc|attribution[-\s]*non.?commercial|non.?commercial/.test(value)) return 'non-commercial';
  if (/by[-\s]?sa|attribution[-\s]*share.?alike|share.?alike/.test(value)) return 'cc-by-sa';
  if (/creativecommons\.org\/licenses\/by\//.test(value) || /cc[-\s]?by\b|creative commons attribution/.test(value)) return 'cc-by';
  if (!value.trim()) return 'unknown';
  return 'other';
}

export function normalizeTeiTitle(value) {
  return String(value || '').normalize('NFKD').toLowerCase()
    .replace(/[\u0591-\u05c7]/g, '')
    .replace(/[^a-z0-9\u05d0-\u05ea]+/g, '');
}

export function projectKind(slug, title = '') {
  const value = (String(slug || '') + ' ' + String(title || '')).toLowerCase().replace(/opensiddur/g, '');
  if (/siddur|prayer.?book|tefill/.test(value)) return 'siddur';
  if (/machzor|mahzor/.test(value)) return 'machzor';
  if (/haggad/.test(value)) return 'haggadah';
  if (/selich|seliḥ/.test(value)) return 'selichot';
  if (/tehill|psalm/.test(value)) return 'psalms';
  if (/piyyut|piyut/.test(value)) return 'piyyut';
  if (/chumash|humash|tanakh|bible|torah/.test(value)) return 'tanakh-or-chumash';
  if (/birkat.?hamazon|grace.after.meals/.test(value)) return 'birkat-hamazon';
  if (/kaddish|minhag|shabbat|holiday|fast/.test(value)) return 'liturgy-other';
  return 'other';
}

export function parseTeiProject(indexXml, slug) {
  const xml = String(indexXml || '');
  const titles = [];
  const titleRe = /<tei:title\b([^>]*)>([\s\S]*?)<\/tei:title>/gi;
  for (const m of xml.matchAll(titleRe)) {
    const title = stripXmlText(m[2]);
    if (!title) continue;
    titles.push({ type: attr(m[1], 'type'), lang: attr(m[1], 'xml:lang'), title });
  }
  const main = titles.find((x) => x.type === 'main') || titles[0] || {};
  const alternates = titles.filter((x) => x !== main).map((x) => x.title);
  const licenseMatch = /<tei:licence\b([^>]*)>([\s\S]*?)<\/tei:licence>/i.exec(xml);
  const licenseName = licenseMatch ? stripXmlText(licenseMatch[2]) : '';
  const licenseUrl = licenseMatch ? attr(licenseMatch[1], 'target') : '';
  const urn = tagValues(xml, 'idno').find((x) => /type=["']urn["']/i.test(x.attrs))?.text || '';
  const authors = tagValues(xml, 'author').map((x) => x.text).filter(Boolean);
  const contributors = tagValues(xml, 'name').map((x) => x.text).filter(Boolean);
  const dateTags = [...xml.matchAll(/<tei:date\b([^>]*)>/gi)].map((m) => ({
    year: Number(/\bwhen=["'](\d{4})[^"']*["']/i.exec(m[1])?.[1] || 0),
    type: attr(m[1], 'type').toLowerCase(),
  }));
  const sourceDate = dateTags.find((x) => x.year && !/accessed|modified|updated|created|retrieved/.test(x.type));
  const year = sourceDate?.year || dateTags.find((x) => x.year)?.year || '';
  const language = attr(/<tei:TEI\b([^>]*)>/i.exec(xml)?.[1] || '', 'xml:lang');
  const canonicalWorkId = urn.includes('@') ? urn.split('@')[0] : urn;
  const transclusionCount = (xml.match(/<j:transclude\b/g) || []).length;
  const projectLicenseClass = classifyTeiLicense(licenseName, licenseUrl);
  const kind = projectKind(slug, main.title);
  return {
    slug, title: main.title || slug, title_language: main.lang || language,
    alternate_titles: [...new Set(alternates)].join('; '),
    language, author: [...new Set(authors)].join('; '),
    contributors: [...new Set(contributors)].join('; '),
    publication_year: year, urn, canonical_work_id: canonicalWorkId,
    license: licenseName, license_url: licenseUrl, license_class: projectLicenseClass,
    project_kind: kind, transclusion_count: transclusionCount,
    exact_title_keys: [main.title, ...alternates, slug].map(normalizeTeiTitle).filter(Boolean),
  };
}

export function classifyTeiReadiness(project) {
  if (project.license_class === 'unknown' || project.license_class === 'restricted' || project.license_class === 'other')
    return 'rights-review-hold';
  if (!project.content_files || project.text_chars < 200 || !project.text_elements)
    return project.transclusion_count ? 'composite-or-structure-review' : 'metadata-or-scan-only';
  if (project.publication_year && project.publication_year > 1928)
    return 'text-present-source-rights-review';
  if (project.transclusion_count) return 'composite-text-review';
  return 'human-text-review';
}
