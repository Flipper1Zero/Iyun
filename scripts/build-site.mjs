// assembles dist/ with only the files the browser needs, picked from an explicit list so nothing private ships by accident, files are hard-linked when possible, so it's fast and uses no extra disk, run: node scripts/build-site.mjs
import fs from 'node:fs';
import path from 'node:path';
import { annotationPublishable, punctuationPublishable } from './publish-policy.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'),
  dist = process.env.IYUN_DIST_DIR ? path.resolve(process.env.IYUN_DIST_DIR) : path.join(root, 'dist');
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
// public build policy (scripts/publish-policy.mjs, a positive allowlist): only per-daf records that are 'reviewed' with a named reviewer ship, every other record is dropped from each tractate file, and files with nothing left are skipped, the small metadata files (index, review-state, review-priority) carry counts only and stay, set IYUN_INCLUDE_DRAFTS=1 to ship drafts (preview builds)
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
      if (annotationPublishable(rec)) kept[daf] = rec;
      else withheld++;
    if (!Object.keys(kept).length) continue;
    const to = path.join(dist, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, JSON.stringify({ ...data, dapim: kept }));
    n++;
  }
  return n;
}
// suggested punctuation is machine made, so like the draft annotations a tractate file only ships once it says reviewed, the index lists what shipped and the reader hides the switch when the list is empty
function putPunctuation() {
  const dir = path.join(root, 'punctuation');
  if (!fs.existsSync(dir)) return 0;
  const shipped = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    const rel = path.join('punctuation', f);
    const data = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
    if (!includeDrafts && !punctuationPublishable(data)) continue;
    put(rel);
    shipped.push(f.replace(/\.json$/, ''));
  }
  const to = path.join(dist, 'punctuation', 'index.json');
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, JSON.stringify({ tractates: shipped.sort() }) + '\n');
  return shipped.length;
}
const fonts = putDir('fonts') + putDir('icons') + putDir('vendor'),
  texts = putDir('texts'),
  annotations = putAnnotations(),
  punctuation = putPunctuation();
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
  'annotation files' + (withheld ? ' (' + withheld + ' draft dapim withheld)' : ''),
  punctuation,
  'punctuation files'
);
