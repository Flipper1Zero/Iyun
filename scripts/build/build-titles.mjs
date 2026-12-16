// writes texts/titles.json: { "<menu name>": "<Hebrew title without vowels>" } so the home search can find books by hebrew name, only the title fields of each built book are read, run it after `npm run build:texts`: node scripts/build/build-titles.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'),
  texts = path.join(root, 'texts');
const names = JSON.parse(fs.readFileSync(path.join(texts, 'names.json'), 'utf8'));
const strip = (s) =>
  String(s || '')
    .replace(/[֑-ׇ]/g, '')
    .trim();
const out = {},
  cache = {};
let matched = 0;
for (const [menu, info] of Object.entries(names.names || {})) {
  const title = info && info.title;
  if (!title) continue;
  const slug = names.books && names.books[title];
  if (!slug) continue;
  if (!(slug in cache)) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(texts, 'b', slug + '.json'), 'utf8'));
      cache[slug] = strip(j.heTitle);
    } catch {
      cache[slug] = '';
    }
  }
  if (cache[slug]) {
    out[menu] = cache[slug];
    matched++;
  }
}
fs.writeFileSync(path.join(texts, 'titles.json'), JSON.stringify(out));
console.log(
  'titles.json:',
  matched,
  'Hebrew titles for',
  Object.keys(names.names || {}).length,
  'menu names'
);

// also writes texts/sections.json: { "<folder key>": { groups: [{ name, refs }], he: { "<ref>": "<hebrew title>" } } } for a folder book whose volumes belong to named parts of the work (the mishneh torah's fourteen books), so the folder lists them in those parts and not as one long run, part names are the category names of the built books, nothing is written for a folder whose volumes share one part
const { clientPath } = createRequire(import.meta.url)('../lib/client-paths.cjs');
const win = {};
vm.runInNewContext(fs.readFileSync(clientPath(root, 'catalog-directories.js'), 'utf8'), { window: win });
const sections = {};
for (const [key, children] of Object.entries(win.IYUN_DIRECTORIES || {})) {
  if (key.startsWith('Commentaries|') || children.length < 12) continue;
  const parent = key.split('|')[2];
  const groups = [],
    he = {};
  let complete = true;
  for (const ref of children) {
    const slug = names.books && names.books[ref];
    let rec = null;
    try {
      rec = slug && JSON.parse(fs.readFileSync(path.join(texts, 'b', slug + '.json'), 'utf8'));
    } catch {}
    const cats = (rec && rec.categories) || [];
    const at = cats.indexOf(parent);
    // a volume filed straight under the work (its introduction and lists of mitzvot) goes in a part of its own at the top
    const part = at >= 0 ? cats[at + 1] || 'Introduction' : null;
    if (!part) {
      complete = false;
      break;
    }
    let g = groups.find((x) => x.name === part);
    if (!g) groups.push((g = { name: part, refs: [] }));
    g.refs.push(ref);
    const h = strip(rec.heTitle);
    if (h) he[ref] = h;
  }
  if (complete && groups.length > 1) sections[key] = { groups, he };
}
fs.writeFileSync(path.join(texts, 'sections.json'), JSON.stringify(sections));
console.log('sections.json:', Object.keys(sections).length, 'folders split into parts');
