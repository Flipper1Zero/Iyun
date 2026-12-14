// fnd-03: writes texts/rights-manifest.json, the per-edition rights decision for every built book (hebrew and english edition, license, class, mixed parts, what the public build will do), also used by build-site.mjs through rights-lib, run: node scripts/build-rights-manifest.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decideBook, decideDaf, loadOverrides } from './rights-lib.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function buildManifest(
  textsDir,
  policy = process.env.IYUN_RIGHTS_POLICY || 'transition',
  overrides = loadOverrides(root)
) {
  const dir = path.join(textsDir, 'b');
  const books = Object.create(null), dafs = Object.create(null);
  const counts = { ship: 0, 'strip-en': 0, withhold: 0 };
  const read = (file) => {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw Error('Invalid rights record: ' + file);
    return data;
  };
  const records = new Map();
  const readBook = (slug) => read(path.join(dir, slug + '.json'));
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const slug = f.slice(0, -5), rec = readBook(slug);
    // Ordinary books can be classified on the first read. Keep only the
    // decision and split metadata, not thousands of parsed text records.
    records.set(slug, {
      title: rec.title,
      parts: rec.parts,
      decision: typeof rec.title === 'string' && rec.title && !rec.parts
        ? decideBook(rec, slug, policy, overrides) : null,
    });
  }
  const names = read(path.join(textsDir, 'names.json'));
  const bookIndex = names.books;
  if (!bookIndex || typeof bookIndex !== 'object' || Array.isArray(bookIndex))
    throw Error('Invalid books index');
  for (const slug of Object.values(bookIndex))
    if (typeof slug !== 'string' || !records.has(slug))
      throw Error('Missing indexed book: ' + slug);

  // Split records contain text, but their edition metadata belongs to the parent.
  // Reconstruct the original edition for digest checks and inherit the decision
  // for every part. Never treat a standalone part as an unlicensed outline.
  const owners = new Map();
  for (const [slug, rec] of records) {
    if (!rec.parts) continue;
    if (!rec.title || typeof rec.parts !== 'object' || Array.isArray(rec.parts))
      throw Error('Invalid split book: ' + slug);
    for (const part of new Set(Object.values(rec.parts))) {
      if (typeof part !== 'string' || !records.has(part) || part === slug ||
          records.get(part).parts || records.get(part).title ||
          (owners.has(part) && owners.get(part) !== slug))
        throw Error('Invalid or shared book part: ' + part);
      owners.set(part, slug);
    }
  }
  for (const [slug, meta] of records) {
    if (owners.has(slug)) continue;
    if (!meta.title || typeof meta.title !== 'string')
      throw Error('Orphan or malformed book record: ' + slug);
    let d = meta.decision;
    if (meta.parts) {
      const rec = readBook(slug);
      const he = Object.create(null), en = Object.create(null);
      const keys = Array.isArray(rec.keys) ? rec.keys : Object.keys(rec.parts);
      if (keys.length !== Object.keys(rec.parts).length ||
          new Set(keys).size !== keys.length)
        throw Error('Invalid split book keys: ' + slug);
      const parts = new Map();
      for (const partSlug of new Set(Object.values(rec.parts))) {
        const part = readBook(partSlug);
        // Extra keys are not covered by the parent's edition digest.
        const expected = new Set(keys.filter((key) => rec.parts[key] === partSlug));
        for (const side of ['he', 'en']) {
          if (part[side] && (typeof part[side] !== 'object' || Array.isArray(part[side]) ||
              Object.keys(part[side]).some((key) => !expected.has(key))))
            throw Error('Unexpected split text: ' + partSlug);
        }
        if (!rec.hasEn && part.en && Object.keys(part.en).length)
          throw Error('Unrecorded split translation: ' + partSlug);
        parts.set(partSlug, part);
      }
      for (const key of keys) {
        const part = parts.get(rec.parts[key]);
        if (!part || !part.he || !Object.hasOwn(part.he, key))
          throw Error('Missing split text: ' + slug + ' / ' + key);
        he[key] = part.he[key];
        if (part.en && Object.hasOwn(part.en, key)) en[key] = part.en[key];
      }
      const edition = { ...rec, he, en: rec.hasEn ? en : null };
      d = decideBook(edition, slug, policy, overrides);
    }
    books[slug] = { title: d.title, action: d.action, he: d.he, en: d.en };
    counts[d.action]++;
  }
  for (const [part, parent] of owners) {
    const d = books[parent];
    books[part] = { ...d, parent };
    counts[d.action]++;
  }
  const dafIndex = names.dafs ?? {};
  if (typeof dafIndex !== 'object' || Array.isArray(dafIndex))
    throw Error('Invalid daf index');
  const dafDir = path.join(textsDir, 'daf');
  const indexed = new Set();
  for (const [title, file] of Object.entries(dafIndex)) {
    if (typeof file !== 'string' || !/^[a-z0-9-]+$/i.test(file) || indexed.has(file))
      throw Error('Invalid daf filename: ' + file);
    indexed.add(file);
    const rec = read(path.join(dafDir, file + '.json'));
    if (!Array.isArray(rec.dapim) || rec.tractate !== title)
      throw Error('Invalid daf record: ' + title);
    const d = decideDaf(rec, policy, overrides['daf:' + title] || {});
    counts[d.action]++;
    dafs[title] = { file, action: d.action, layers: d.layers };
  }
  if (fs.existsSync(dafDir)) {
    for (const f of fs.readdirSync(dafDir))
      if (f.endsWith('.json') && !indexed.has(f.slice(0, -5)))
        throw Error('Unindexed daf record: ' + f);
  }
  return { policy, counts, books, dafs };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const texts = path.join(root, 'texts');
  if (!fs.existsSync(path.join(texts, 'b'))) {
    console.error('texts/b is missing. Run: npm run build:texts');
    process.exit(1);
  }
  const m = buildManifest(texts);
  fs.writeFileSync(
    path.join(texts, 'rights-manifest.json'),
    JSON.stringify({ generated: new Date().toISOString(), ...m }, null, 0) + '\n'
  );
  console.log(
    'rights manifest (' +
      m.policy +
      '): ship ' +
      m.counts.ship +
      ', English stripped ' +
      m.counts['strip-en'] +
      ', withheld ' +
      m.counts.withhold
  );
}
