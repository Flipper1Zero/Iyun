// checks sw.js's precache list against the pages: every file in the list has to exist, and every css/js file a
// precached page loads w/ <script src>/<link href> has to be in the list too (else that page opens blank offline
// on a first visit). files that are loaded later by code, not by a tag, are fine and don't show up here
// run: node scripts/precache-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const block = /var PRECACHE = \[([\s\S]*?)\];/.exec(sw);
if (!block) {
  console.error('Could not find the PRECACHE list in sw.js');
  process.exit(1);
}
const list = [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const set = new Set(list);
let bad = 0;
const fail = (m) => {
  bad++;
  console.log('  ✗ ' + m);
};
for (const f of list) {
  // texts/names.json only exists after the build, the rest are in the repo
  if (f === './' || f.startsWith('texts/')) continue;
  if (!fs.existsSync(path.join(root, f))) fail('precache lists a file that does not exist: ' + f);
}
const dup = list.filter((x, i) => list.indexOf(x) !== i);
if (dup.length) fail('listed twice: ' + [...new Set(dup)].join(', '));
for (const page of list.filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  if (!/<link[^>]*rel="stylesheet"/.test(html))
    fail(page + ' links no stylesheet, it would render unstyled');
  for (const m of html.matchAll(
    /<(?:script|link)\b[^>]*?(?:src|href)="([^"?#]+\.(?:js|css))[^"]*"/g
  )) {
    const u = m[1];
    if (/^(https?:)?\/\//.test(u)) continue;
    if (!set.has(u.replace(/^\//, ''))) fail(page + ' loads ' + u + ' but it is not precached');
  }
}
// a page marked noindex does not belong in the sitemap
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
for (const m of sitemap.matchAll(/<loc>https:\/\/orbitdodge\.com\/([^<?]*)/g)) {
  const f = m[1] || 'index.html';
  const file = path.join(root, f);
  if (
    f.endsWith('.html') &&
    fs.existsSync(file) &&
    /name="robots" content="[^"]*noindex/.test(fs.readFileSync(file, 'utf8'))
  )
    fail('sitemap lists ' + f + ' but the page is noindex');
}
console.log(bad ? `\n${bad} problem(s)` : `precache list ok (${list.length} entries)`);
process.exit(bad ? 1 : 0);
