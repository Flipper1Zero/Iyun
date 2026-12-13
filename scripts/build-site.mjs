// assembles dist/ with only the files the browser needs, picked from an explicit list so nothing private ships by accident, files are hard-linked when possible, so it's fast and uses no extra disk, run: node scripts/build-site.mjs
import fs from 'node:fs';
import path from 'node:path';
import { annotationPublishable, punctuationPublishable } from './publish-policy.mjs';
import { approval as relatedApproval } from './build-related.mjs';
import { buildManifest } from './build-rights-manifest.mjs';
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
if (includeDrafts && process.env.IYUN_PRODUCTION === '1') {
  console.error('IYUN_INCLUDE_DRAFTS=1 is a preview setting and is refused in a production build.');
  process.exit(1);
}
// the annotation files that are metadata, not per-daf records; anything else in annotations/ must hold a `dapim` object or the build stops (a renamed key must not ship unfiltered). The review ledger names reviewers and is never shipped.
const ANNOTATION_META = new Set(['index.json', 'review-priority.json', 'review-state.json']);
let withheld = 0;
const ledgerFile = path.join(root, 'annotations', 'review-ledger.json'),
  ledger = fs.existsSync(ledgerFile) ? JSON.parse(fs.readFileSync(ledgerFile, 'utf8')) : { events: [] };
function putAnnotations() {
  const dir = path.join(root, 'annotations');
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    if (f === 'review-ledger.json') continue;
    const rel = path.join('annotations', f);
    const data = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
    if (ANNOTATION_META.has(f)) {
      put(rel);
      n++;
      continue;
    }
    if (!data || !data.dapim || typeof data.dapim !== 'object' || Array.isArray(data.dapim)) {
      console.error('annotations/' + f + ' has no `dapim` object and is not a known metadata file; the build stops rather than ship it unfiltered.');
      process.exit(1);
    }
    if (includeDrafts) {
      put(rel);
      n++;
      continue;
    }
    const kept = {};
    for (const [daf, rec] of Object.entries(data.dapim))
      if (annotationPublishable(rec, { tractate: data.tractate, daf, ledger })) kept[daf] = rec;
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
// FND-03: the public build only ships editions whose rights are known and allowed (scripts/rights-lib.mjs). A book whose Hebrew is not cleared is removed from dist together with every pointer to it, a book whose English is not cleared loses only the English. IYUN_RIGHTS_POLICY=open also drops non-commercial editions.
let rights = null;
function applyRights() {
  const tdir = path.join(dist, 'texts');
  if (!fs.existsSync(path.join(tdir, 'b'))) return null;
  const m = buildManifest(path.join(root, 'texts'));
  const gone = new Set();
  for (const [slug, d] of Object.entries(m.books)) {
    const f = path.join(tdir, 'b', slug + '.json');
    if (d.action === 'withhold') {
      fs.rmSync(f, { force: true });
      gone.add(slug);
    } else if (d.action === 'strip-en') {
      const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
      delete rec.en;
      delete rec.enV;
      rec.enWithheld = true;
      fs.writeFileSync(f, JSON.stringify(rec));
    }
  }
  // Gemara daf files: a withheld tractate is removed from the site, a stripped one loses its translation layer
  const dafGone = new Set();
  for (const [title, d] of Object.entries(m.dafs || {})) {
    const f = path.join(tdir, 'daf', d.file + '.json');
    if (d.action === 'withhold') {
      fs.rmSync(f, { force: true });
      dafGone.add(title);
    } else if (d.action === 'strip-en' && fs.existsSync(f)) {
      const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
      for (const dp of rec.dapim || []) delete dp.translations;
      rec.enWithheld = true;
      fs.writeFileSync(f, JSON.stringify(rec));
    }
  }
  if (dafGone.size) {
    for (const file of ['names.json', 'packs.json']) {
      const pf = path.join(tdir, file);
      if (!fs.existsSync(pf)) continue;
      const j = JSON.parse(fs.readFileSync(pf, 'utf8'));
      for (const t of dafGone) {
        if (j.dafs) delete j.dafs[t];
        if (j.tractates) delete j.tractates[t];
      }
      fs.writeFileSync(pf, JSON.stringify(j));
    }
  }
  const nf = path.join(tdir, 'names.json');
  if (gone.size && fs.existsSync(nf)) {
    const n = JSON.parse(fs.readFileSync(nf, 'utf8')),
      goneTitles = new Set(Object.entries(n.books || {}).filter(([, s]) => gone.has(s)).map(([t]) => t));
    for (const t of goneTitles) delete n.books[t];
    for (const [a, s] of Object.entries(n.aliases || {})) if (gone.has(s)) delete n.aliases[a];
    for (const [k, v] of Object.entries(n.names || {})) if (goneTitles.has(v.title) || goneTitles.has(v.ref)) delete n.names[k];
    for (const [k, list] of Object.entries(n.commentaries || {}))
      n.commentaries[k] = list.filter((t) => !goneTitles.has(t));
    fs.writeFileSync(nf, JSON.stringify(n));
    const cf = path.join(tdir, 'commentary-index.json');
    if (fs.existsSync(cf)) {
      const ci = JSON.parse(fs.readFileSync(cf, 'utf8'));
      for (const [k, list] of Object.entries(ci)) ci[k] = list.filter((x) => !goneTitles.has(x.t));
      fs.writeFileSync(cf, JSON.stringify(ci));
    }
  }
  // the public copy of the manifest: what each shipped edition is and under which license (attribution), withheld books are listed by title only
  const pub = { policy: m.policy, counts: m.counts, books: {}, dafs: {} };
  for (const [t, d] of Object.entries(m.dafs || {})) pub.dafs[t] = { action: d.action, layers: Object.fromEntries(Object.entries(d.layers).map(([k, v]) => [k, { class: v.class, text: v.text }])) };
  for (const [slug, d] of Object.entries(m.books))
    pub.books[slug] = d.action === 'withhold' ? { title: d.title, action: d.action } : { title: d.title, action: d.action, he: d.he.present ? { edition: d.he.edition, license: d.he.license, mixed: d.he.mixed || undefined, parts: d.he.parts } : undefined, en: d.en.present && d.action === 'ship' ? { edition: d.en.edition, license: d.en.license } : undefined };
  fs.writeFileSync(path.join(tdir, 'rights-manifest.json'), JSON.stringify(pub));
  return m.counts;
}
const fonts = putDir('fonts') + putDir('icons') + putDir('vendor'),
  texts = putDir('texts'),
  annotations = putAnnotations(),
  punctuation = putPunctuation();
// related-source shards ship only with an approved links source (scripts/links-source.json) and never from a local trial build
{
  const rel = path.join(dist, 'texts', 'related');
  if (fs.existsSync(rel)) {
    let trial = false;
    try { trial = JSON.parse(fs.readFileSync(path.join(rel, '_source.json'), 'utf8')).trial !== false; } catch { trial = true; }
    if (trial || !relatedApproval().ok || relatedApproval().trial) {
      fs.rmSync(rel, { recursive: true, force: true });
      console.log('related sources: not shipped (links source not approved or a local trial build)');
    }
  }
}
rights = applyRights();
if (rights) console.log('rights (' + (process.env.IYUN_RIGHTS_POLICY || 'transition') + '): shipped ' + rights.ship + ', English withheld ' + rights['strip-en'] + ', books withheld ' + rights.withhold);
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
