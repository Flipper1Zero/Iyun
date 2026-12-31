// the books in scripts/library-edition-repairs.json are in the public build, from the editions listed there, run: node scripts/research/verify-repaired-editions.mjs dist
import fs from 'node:fs';
import path from 'node:path';
const dir = path.join(process.argv[2] || 'dist', 'texts');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const { titles } = read(new URL('../library-edition-repairs.json', import.meta.url));
const names = read(path.join(dir, 'names.json')).books, rights = read(path.join(dir, 'rights-manifest.json')).books;
const bad = [];
for (const [title, want] of Object.entries(titles)) {
  const slug = names[title], v = slug && read(path.join(dir, 'b', slug + '.json')).heV;
  if (!v || !['ship', 'strip-en'].includes(rights[slug]?.action)) bad.push(title + ': not in the build');
  else if (JSON.stringify((v.parts || [v]).map((x) => [x.title, x.license, x.source])) !== JSON.stringify(want.editions.map((e) => [e.versionTitle, e.license, e.versionSource]))) bad.push(title + ': another edition');
}
if (bad.length) {
  console.error(bad.join('\n'));
  process.exit(1);
}
console.log('Repaired editions: ' + Object.keys(titles).length + ' books in the build');
