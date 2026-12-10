// checks sw.js's precache list against the pages: every file in the list has to exist, and every css/js file a
// precached page loads w/ <script src>/<link href> has to be in the list too (else that page opens blank offline
// on a first visit). files that are loaded later by code, not by a tag, are fine and don't show up here
// run: node scripts/precache-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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
// sw.js has to be bumped (VERSION) whenever a precached file changes, or returning visitors keep the old copy and can end up with old and new files mixed
// (it was forgotten once, for six changes in a row). scripts/sw-version.json holds the version and a hash of every precached file it was written for:
// a changed file without a new VERSION fails here. after bumping VERSION run: node scripts/precache-check.mjs --write
{
  const h = crypto.createHash('sha256');
  for (const f of [...list].sort()) {
    if (f === './' || f.startsWith('texts/') || f === 'sw.js') continue;
    const file = path.join(root, f);
    if (fs.existsSync(file)) h.update(f + '\n').update(fs.readFileSync(file));
  }
  const hash = h.digest('hex');
  const version = /var VERSION = '([^']+)'/.exec(sw)[1];
  const recordFile = path.join(root, 'scripts/sw-version.json');
  const rec = fs.existsSync(recordFile) ? JSON.parse(fs.readFileSync(recordFile, 'utf8')) : null;
  if (process.argv.includes('--write')) {
    if (rec && rec.hash !== hash && rec.version === version) {
      console.error(
        'Bump VERSION in sw.js first (it is still ' + version + '), then run --write again.'
      );
      process.exit(1);
    }
    fs.writeFileSync(recordFile, JSON.stringify({ version, hash }, null, 2) + '\n');
    console.log('wrote scripts/sw-version.json for ' + version);
    process.exit(0);
  }
  if (!rec) fail('scripts/sw-version.json is missing: run node scripts/precache-check.mjs --write');
  else if (rec.hash !== hash)
    fail(
      'a precached file changed since sw.js ' +
        rec.version +
        ': bump VERSION in sw.js, then run node scripts/precache-check.mjs --write'
    );
  else if (rec.version !== version)
    fail(
      'sw.js says ' + version + ' but scripts/sw-version.json says ' + rec.version + ': run --write'
    );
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
