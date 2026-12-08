// Assembles dist/ with only the files the browser needs, picked from an explicit list so nothing private ships by accident.
// Files are hard-linked when possible, so it's fast and uses no extra disk. Run: node scripts/build-site.mjs
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'),
  dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
const CLIENT_ROOT = /^(?!server\.js$).+\.(html|css|js|svg|png|ico|webp|webmanifest|txt|xml)$/;
function put(rel) {
  const from = path.join(root, rel),
    to = path.join(dist, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.linkSync(from, to);
  } catch {
    fs.copyFileSync(from, to);
  }
}
function putDir(rel) {
  if (!fs.existsSync(path.join(root, rel))) return 0;
  let n = 0;
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) n += putDir(r);
    else {
      put(r);
      n++;
    }
  }
  return n;
}
let files = 0;
for (const f of fs.readdirSync(root))
  if (fs.statSync(path.join(root, f)).isFile() && CLIENT_ROOT.test(f)) {
    put(f);
    files++;
  }
// Public build policy: draft (not yet human-reviewed) annotations are not shipped. Per-daf records whose status is
// 'draft' are dropped from each tractate file, and files with nothing left are skipped. The small metadata files
// (index, review-state, review-priority) carry counts only and stay. Set IYUN_INCLUDE_DRAFTS=1 to ship drafts (preview builds).
const includeDrafts = process.env.IYUN_INCLUDE_DRAFTS === '1';
let withheld = 0;
function putAnnotations() {
  const dir = path.join(root, 'annotations');
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const rel = path.join('annotations', f);
    const data = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
    if (includeDrafts || !data.dapim || typeof data.dapim !== 'object') {
      put(rel);
      n++;
      continue;
    }
    const kept = {};
    for (const [daf, rec] of Object.entries(data.dapim))
      if (rec && rec.status !== 'draft') kept[daf] = rec;
      else withheld++;
    if (!Object.keys(kept).length) continue;
    const to = path.join(dist, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, JSON.stringify({ ...data, dapim: kept }));
    n++;
  }
  return n;
}
const fonts = putDir('fonts') + putDir('icons') + putDir('vendor'),
  texts = putDir('texts'),
  annotations = putAnnotations();
if (!texts) console.warn('WARNING: texts/ is missing. Run: npm run build');
console.log(
  'dist ready:',
  files,
  'site files,',
  fonts,
  'font files,',
  texts,
  'text files,',
  annotations,
  'annotation files' + (withheld ? ' (' + withheld + ' draft dapim withheld)' : '')
);
