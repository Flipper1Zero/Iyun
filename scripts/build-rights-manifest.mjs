// FND-03: writes texts/rights-manifest.json, the per-edition rights decision for every built book (Hebrew and English edition, license, class, mixed parts, what the public build will do). Also used by build-site.mjs through rights-lib. run: node scripts/build-rights-manifest.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decideBook, loadOverrides } from './rights-lib.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function buildManifest(textsDir, policy = process.env.IYUN_RIGHTS_POLICY || 'transition', overrides = loadOverrides(root)) {
  const dir = path.join(textsDir, 'b'),
    books = {},
    counts = { ship: 0, 'strip-en': 0, withhold: 0 };
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    let rec;
    try {
      rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    } catch {
      continue;
    }
    const slug = f.replace(/\.json$/, ''),
      d = decideBook(rec, slug, policy, overrides);
    counts[d.action]++;
    books[slug] = { title: d.title, action: d.action, he: d.he, en: d.en };
  }
  return { policy, counts, books };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const texts = path.join(root, 'texts');
  if (!fs.existsSync(path.join(texts, 'b'))) {
    console.error('texts/b is missing. Run: npm run build:texts');
    process.exit(1);
  }
  const m = buildManifest(texts);
  fs.writeFileSync(path.join(texts, 'rights-manifest.json'), JSON.stringify({ generated: new Date().toISOString(), ...m }, null, 0) + '\n');
  console.log('rights manifest (' + m.policy + '): ship ' + m.counts.ship + ', English stripped ' + m.counts['strip-en'] + ', withheld ' + m.counts.withhold);
}
