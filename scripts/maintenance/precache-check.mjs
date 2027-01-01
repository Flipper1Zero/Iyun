// checks sw.js's precache list against the pages: every file in the list has to exist, and every css/js file a precached page loads w/ <script src>/<link href> has to be in the list too (else that page opens blank offline on a first visit), files that are loaded later by code, not by a tag, are fine and don't show up here run: node scripts/maintenance/precache-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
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
  // texts/names.json and annotations/published.json and annotations/unreviewed/published.json only exist after the build, the rest are in the repo
  if (f === './' || f.startsWith('texts/') || f === 'annotations/published.json' || f === 'annotations/unreviewed/published.json') continue;
  if (!fs.existsSync(clientPath(root, f))) fail('precache lists a file that does not exist: ' + f);
}
const dup = list.filter((x, i) => list.indexOf(x) !== i);
if (dup.length) fail('listed twice: ' + [...new Set(dup)].join(', '));
for (const page of list.filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(clientPath(root, page), 'utf8');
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
// keep a fingerprint of each precached file so a failed version check names the changed files, these are cache change checks and not rights or security signatures
{
  const files = {};
  for (const f of [...list].sort()) {
    if (f === './' || f.startsWith('texts/') || f === 'sw.js') continue;
    const file = clientPath(root, f);
    if (!fs.existsSync(file)) continue;
    const bytes = fs.readFileSync(file);
    files[f] = crypto.createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
  }
  const version = /var VERSION = '([^']+)'/.exec(sw)[1];
  const recordFile = path.join(root, 'scripts/sw-version.json');
  const rec = fs.existsSync(recordFile) ? JSON.parse(fs.readFileSync(recordFile, 'utf8')) : null;
  const previous = rec && rec.files && typeof rec.files === 'object' ? rec.files : {};
  const changed = [...new Set([...Object.keys(files), ...Object.keys(previous)])]
    .filter((f) => files[f] !== previous[f]);
  if (process.argv.includes('--write')) {
    if (bad || (rec && rec.version === version && (rec.schema !== 2 || changed.length))) {
      console.error('Fix precache errors and bump VERSION in sw.js before running --write.');
      process.exit(1);
    }
    fs.writeFileSync(recordFile, JSON.stringify({ schema: 2, version, files }, null, 2) + '\n');
    console.log('wrote scripts/sw-version.json for ' + version);
    process.exit(0);
  }
  if (!rec || rec.schema !== 2) fail('scripts/sw-version.json needs a version 2 record: bump VERSION and run --write');
  else if (changed.length) fail('precached files changed: ' + changed.join(', ') + '; bump VERSION and run --write');
  else if (rec.version !== version) fail('sw.js and scripts/sw-version.json versions differ: run --write');
}
// a page marked noindex does not belong in the sitemap
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
for (const m of sitemap.matchAll(/<loc>https:\/\/orbitdodge\.com\/([^<?]*)/g)) {
  const f = (m[1] || 'index') + '.html';
  const file = clientPath(root, f);
  if (
    f.endsWith('.html') &&
    fs.existsSync(file) &&
    /name="robots" content="[^"]*noindex/.test(fs.readFileSync(file, 'utf8'))
  )
    fail('sitemap lists ' + f + ' but the page is noindex');
}
// the other way round: every indexable page is listed, or named here as a page of personal state that is left out on purpose (IY-T083)
const LEFT_OUT = new Set(['journal.html', 'board.html', 'sets.html', 'present.html']);
const listed = new Set([...sitemap.matchAll(/<loc>https:\/\/orbitdodge\.com\/([^<?]*)/g)].map((m) => (m[1] || 'index') + '.html'));
for (const f of fs.readdirSync(path.join(root, 'src', 'pages')).filter((n) => n.endsWith('.html'))) {
  const noindex = /name="robots" content="[^"]*noindex/.test(fs.readFileSync(path.join(root, 'src', 'pages', f), 'utf8'));
  if (!noindex && !LEFT_OUT.has(f) && !listed.has(f)) fail('sitemap.xml does not list ' + f + ' (list it, or mark the page noindex, or add it to LEFT_OUT with a reason)');
}
console.log(bad ? `\n${bad} problem(s)` : `precache list ok (${list.length} entries)`);
process.exit(bad ? 1 : 0);
