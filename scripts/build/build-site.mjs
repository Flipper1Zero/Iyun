// assembles dist with only the files the browser needs, picked from an explicit list so nothing private ships by accident, files are hard linked when possible so it is fast and uses no extra disk, run: node scripts/build/build-site.mjs
import fs from 'node:fs';
import path from 'node:path';
import clientPaths from '../lib/client-paths.cjs';
const { clientPath, styleFiles, pageFiles, jsFiles } = clientPaths;
import { annotationPublishable, punctuationPublishable, nikudPublishable, sourceDigest, dafDigest } from '../editorial/publish-policy.mjs';
import { classify, classifySentence, policyAllows } from '../lib/rights-lib.mjs';
import { approval as relatedApproval } from './build-related.mjs';
import { buildManifest } from './build-rights-manifest.mjs';
import { filterDafCommentaryRights } from '../lib/daf-commentary-rights.mjs';
import { loadTractates, loadBooks, buildIndex, buildBooksIndex, writeIndex } from './build-search-index.mjs';
import { buildPackList } from './build-pack-list.mjs';
import { loadTractate } from '../editorial/review-lib.mjs';
import vm from 'node:vm';
import { buildCommentaryChapters } from './build-commentary-chapters.mjs';
import { buildDafShards } from '../maintenance/daf-shard-pilot.mjs';
import { homePreviews, embedHomePreviews } from './build-home-previews.mjs';
import { withoutClosed } from '../lib/open-titles.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'),
  dist = process.env.IYUN_DIST_DIR ? path.resolve(process.env.IYUN_DIST_DIR) : path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
// Root files are explicit too: temporary exports, debugging scripts and notes must not ship.
const CLIENT_ROOT = ['manifest.webmanifest', 'robots.txt', 'sitemap.xml', 'sw.js'];
// dist files are hard links to the generated sources, so a file is never rewritten in place, it is unlinked first and written as a new file (copy on write), so the source keeps its bytes
function writeDist(f, data) {
  fs.rmSync(f, { force: true });
  fs.writeFileSync(f, data);
}
function put(rel) {
  const from = clientPath(root, rel),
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
for (const f of CLIENT_ROOT) {
  put(f);
  files++;
}
for (const f of [...styleFiles, ...pageFiles, ...jsFiles]) {
  if (fs.existsSync(path.join(root, f))) throw Error('Duplicate browser source: ' + f);
  put(f);
  files++;
}
// rights policy, a production build never uses the research only transition policy (it ships unstated-license editions), it defaults to allow-nc, accepts open (stricter) and refuses anything else, and a production build with no text library or no rights result stops instead of shipping unfiltered
const PRODUCTION = process.env.IYUN_PRODUCTION === '1';
if (PRODUCTION) {
  const chosen = process.env.IYUN_RIGHTS_POLICY || 'allow-nc';
  if (!/^(allow-nc|open)$/.test(chosen)) {
    console.error('IYUN_RIGHTS_POLICY=' + chosen + ' is refused in a production build (allowed: allow-nc, open). Unknown-license material stays out of public distributions until its rights are established.');
    process.exit(1);
  }
  process.env.IYUN_RIGHTS_POLICY = chosen;
}
// public build policy (scripts/editorial/publish-policy.mjs, a positive allowlist), only per-daf records that are 'reviewed' with a named reviewer ship, every other record is dropped from each tractate file, and files with nothing left are skipped, the small metadata files (index, review-state, review-priority) carry counts only and stay, set IYUN_INCLUDE_DRAFTS=1 to ship drafts (preview builds)
const includeDrafts = process.env.IYUN_INCLUDE_DRAFTS === '1';
if (includeDrafts && process.env.IYUN_PRODUCTION === '1') {
  console.error('IYUN_INCLUDE_DRAFTS=1 is a preview setting and is refused in a production build.');
  process.exit(1);
}
// the annotation files that are metadata and not per-daf records, anything else in annotations/ must hold a dapim object or the build stops, b/c a renamed key must not ship unfiltered, and the review ledger names reviewers so it is never shipped
const ANNOTATION_META = new Set(['index.json', 'review-priority.json', 'review-state.json']);
let withheld = 0;
const readJsonStrict = (f, what) => {
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.error(what + ' (' + path.basename(f) + ') exists but cannot be read as JSON; the build stops rather than guess what was approved.'); process.exit(1); }
};
const ledgerFile = path.join(root, 'annotations', 'review-ledger.json'),
  ledger = fs.existsSync(ledgerFile) ? readJsonStrict(ledgerFile, 'The review ledger') : { events: [] };
if (!Array.isArray(ledger.events)) { console.error('The review ledger has no events list; the build stops.'); process.exit(1); }
// the registry of people whose signed sign-offs count (annotations/reviewers.json), without it nothing reviewed ships
const reviewersFile = path.join(root, 'annotations', 'reviewers.json'),
  reviewers = fs.existsSync(reviewersFile) ? readJsonStrict(reviewersFile, 'The reviewer registry').reviewers : [];
if (!Array.isArray(reviewers)) { console.error('The reviewer registry has no `reviewers` list; the build stops.'); process.exit(1); }
const tractateName = (t) => (/^bera[ck]h?ot$/i.test(t) ? 'Berakhot' : t);
const loaded = new Map();
const loadedTractate = (t) => { const n = tractateName(t); if (!loaded.has(n)) { try { loaded.set(n, loadTractate(n)); } catch { loaded.set(n, null); } } return loaded.get(n); };
// the tractate files that shipped, written to annotations/published.json so the reader asks only for files that exist instead of a 404 per daf
const publishedAnnotations = [];
// the unreviewed channel: machine-assisted drafts ship in their own folder (annotations/unreviewed/), never mixed into the reviewed files above, so the reader can label them as unreviewed and the reviewed-only gate (status, reviewer, checksum, two sign-offs) stays exactly as it was. a record goes in only when it is still a draft with no sign-off fields and it validates against the canonical text of this build, set IYUN_UNREVIEWED_ANNOTATIONS=0 to leave the channel out (kill switch)
const unreviewedOn = process.env.IYUN_UNREVIEWED_ANNOTATIONS !== '0';
const unreviewedTractates = [];
let unreviewedKept = 0;
const SIGNOFF_KEYS = ['reviewer', 'reviewedAt', 'reviewedChecksum', 'reviewed', 'signature', 'approvals'];
function putUnreviewed() {
  if (!unreviewedOn || includeDrafts) return 0;
  const dir = path.join(root, 'annotations');
  const api = {};
  vm.runInNewContext(fs.readFileSync(clientPath(root, 'annotation-data.js'), 'utf8'), api);
  const A = api.IYUN_ANNOTATION;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json') || f === 'review-ledger.json' || f === 'reviewers.json' || ANNOTATION_META.has(f)) continue;
    const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (!data || !data.dapim || typeof data.dapim !== 'object' || Array.isArray(data.dapim)) continue;
    const lt = loadedTractate(data.tractate);
    if (!lt) continue;
    const kept = {};
    for (const [daf, rec] of Object.entries(data.dapim)) {
      const cd = lt.dapim.find((d) => d.dafEn === daf);
      if (!cd || !rec || rec.status !== 'draft' || SIGNOFF_KEYS.some((k) => k in rec)) continue;
      if (A.validate(cd, rec).errors.length) continue;
      kept[daf] = rec;
    }
    if (!Object.keys(kept).length) continue;
    const slug = f.replace(/\.json$/, '');
    const to = path.join(dist, 'annotations', 'unreviewed', f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    writeDist(to, JSON.stringify({ schema: 1, channel: 'unreviewed', tractate: data.tractate, dapim: kept }));
    unreviewedTractates.push(slug);
    unreviewedKept += Object.keys(kept).length;
    n++;
  }
  if (n) {
    writeDist(path.join(dist, 'annotations', 'unreviewed', 'published.json'), JSON.stringify({ channel: 'unreviewed', tractates: unreviewedTractates.sort() }) + '\n');
    n++;
    console.log('Unreviewed annotation channel:', unreviewedKept, 'dapim in', unreviewedTractates.length, 'tractate files');
  }
  return n;
}
function putAnnotations() {
  const dir = path.join(root, 'annotations');
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    if (f === 'review-ledger.json' || f === 'reviewers.json') continue;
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
      publishedAnnotations.push(f.replace(/\.json$/, ''));
      n++;
      continue;
    }
    const kept = {};
    // each record is verified against the canonical text and edition it is being built with, missing text means nothing ships
    const lt = loadedTractate(data.tractate);
    for (const [daf, rec] of Object.entries(data.dapim)) {
      const cd = lt && lt.dapim.find((d) => d.dafEn === daf);
      if (cd && annotationPublishable(rec, { tractate: tractateName(data.tractate), daf, ledger, reviewers, dafDigest: dafDigest(cd), edition: lt.edition })) kept[daf] = rec;
      else withheld++;
    }
    if (!Object.keys(kept).length) continue;
    const to = path.join(dist, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    writeDist(to, JSON.stringify({ ...data, dapim: kept }));
    publishedAnnotations.push(f.replace(/\.json$/, ''));
    n++;
  }
  const manifest = path.join(dist, 'annotations', 'published.json');
  fs.mkdirSync(path.dirname(manifest), { recursive: true });
  writeDist(manifest, JSON.stringify({ tractates: publishedAnnotations.sort() }) + '\n');
  n++;
  n += putUnreviewed();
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
    if (!includeDrafts) {
      // the review is bound to the canonical text it was made against, so the digest is recomputed from the text being built
      const lt = loadedTractate(data.tractate);
      if (!lt || !punctuationPublishable(data, { tractate: tractateName(data.tractate), reviewers, ledger, sourceDigest: sourceDigest(lt.dapim), edition: lt.edition })) continue;
    }
    put(rel);
    shipped.push(f.replace(/\.json$/, ''));
  }
  const to = path.join(dist, 'punctuation', 'index.json');
  fs.mkdirSync(path.dirname(to), { recursive: true });
  writeDist(to, JSON.stringify({ tractates: shipped.sort() }) + '\n');
  return shipped.length;
}
// fnd-03: the public build only ships editions whose rights are known and allowed (scripts/lib/rights-lib.mjs), a book whose hebrew is not cleared is removed from dist together with every pointer to it, a book whose english is not cleared loses only the english, IYUN_RIGHTS_POLICY=open also drops non-commercial editions
let rights = null;
function applyRights() {
  const tdir = path.join(dist, 'texts');
  if (!fs.existsSync(path.join(tdir, 'b'))) return null;
  const m = buildManifest(path.join(root, 'texts'));
  const originalBookIndex = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'names.json'), 'utf8')).books;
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
      if (rec.drawings) delete rec.drawings.en;
      if (rec.parts) rec.hasEn = false;
      rec.enWithheld = true;
      writeDist(f, JSON.stringify(rec));
    }
  }
  // gemara daf files, a withheld tractate is removed from the site, a stripped one loses its translation layer
  const dafGone = new Set();
  let dafChanged = false;
  const policy = process.env.IYUN_RIGHTS_POLICY || 'transition';
  for (const [title, d] of Object.entries(m.dafs || {})) {
    const f = path.join(tdir, 'daf', d.file + '.json');
    if (d.action === 'withhold') {
      fs.rmSync(f, { force: true });
      dafGone.add(title);
    } else {
      const rec = JSON.parse(fs.readFileSync(f, 'utf8'));
      let changed = false;
      if (PRODUCTION) {
        const gate=filterDafCommentaryRights(rec,title,originalBookIndex,m.books);
        changed=gate.changed;
        d.commentaryBookRights=gate.decisions;
        for (const key of ['rashi','tosafot']) {
          const kinds=key==='rashi'?['Rashi','Rashbam']:['Tosafot'];
          const published=kinds.filter(k=>gate.publishedKinds.includes(k)).map(k=>gate.decisions[k]);
          const classes=published.map(k=>k.licenseClass);
          const cls=classes.includes('unknown')?'unknown':classes.includes('nc')?'nc':classes.length?'open':'withheld-or-absent';
          d.layers[key]={class:cls,text:rec.sources[key]||'',allowed:!!rec.sources[key]};
        }
        if(gate.removed) console.log('daf commentary rights: '+title+' withheld '+gate.removed+' copied comments');
      }
      for (const dp of rec.dapim) {
        if (d.action === 'strip-en') { dp.translations = []; changed = true; }
        // Commentary English is an independent edition, not the Gemara translation.
        for (const key of ['rashi', 'tosafot']) {
          for (const c of dp[key] || []) {
            if (c.en && !policyAllows(classifySentence(c.enCredit), policy)) {
              delete c.en;
              delete c.enCredit;
              changed = true;
            }
          }
        }
      }
      if (d.action === 'strip-en') rec.enWithheld = true;
      if (changed) { dafChanged = true; writeDist(f, JSON.stringify(rec)); }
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
      writeDist(pf, JSON.stringify(j));
    }
  }
  const nf = path.join(tdir, 'names.json');
  const goneTitles = new Set();
  if (gone.size && fs.existsSync(nf)) {
    const n = JSON.parse(fs.readFileSync(nf, 'utf8'));
    for (const [t, s] of Object.entries(n.books || {})) if (gone.has(s)) goneTitles.add(t);
    for (const t of goneTitles) delete n.books[t];
    for (const [a, s] of Object.entries(n.aliases || {})) if (gone.has(s)) delete n.aliases[a];
    for (const [k, v] of Object.entries(n.names || {})) {
      if (goneTitles.has(v.title) || goneTitles.has(v.ref)) delete n.names[k];
      // a shelf of several books loses only the withheld ones, so no shelf still leads to them
      else if (Array.isArray(v.children)) v.children = v.children.filter((t) => !goneTitles.has(t));
    }
    for (const [k, list] of Object.entries(n.commentaries || {}))
      n.commentaries[k] = list.filter((t) => !goneTitles.has(t));
    writeDist(nf, JSON.stringify(n));
    // the in-page catalog feeds the search box and the shelves, so a withheld title is taken out of it too, or search would list a book the site does not carry (IY-T017)
    const catf = path.join(dist, 'catalog.js');
    if (fs.existsSync(catf)) {
      let cat = fs.readFileSync(catf, 'utf8'),
        removed = 0;
      for (const t of goneTitles) {
        const q = JSON.stringify(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // a line that is only the title, or an alias row that starts with it (the rows the reference resolver reads)
        const line = new RegExp('^[ \\t]*(?:' + q + '|\\[' + q + ',.*\\]),?[ \\t]*\\r?\\n', 'gm');
        cat = cat.replace(line, () => (removed++, ''));
      }
      writeDist(catf, cat);
      console.log('catalog: ' + removed + ' withheld title entries taken out of catalog.js');
    }
    const cf = path.join(tdir, 'commentary-index.json');
    if (fs.existsSync(cf)) {
      const ci = JSON.parse(fs.readFileSync(cf, 'utf8'));
      for (const [k, list] of Object.entries(ci)) ci[k] = list.filter((x) => !goneTitles.has(x.t));
      writeDist(cf, JSON.stringify(ci));
    }
  }
  // the menus and search list only what opens: a folder keeps the volumes the site carries, and an entry with nothing left behind it is taken out (V4-118)
  {
    const catf = path.join(dist, 'catalog.js'),
      dirf = path.join(dist, 'catalog-directories.js');
    if (fs.existsSync(nf) && fs.existsSync(catf) && fs.existsSync(dirf)) {
      const r = withoutClosed(fs.readFileSync(catf, 'utf8'), fs.readFileSync(dirf, 'utf8'), JSON.parse(fs.readFileSync(nf, 'utf8')));
      writeDist(catf, r.catalog);
      writeDist(dirf, r.directories);
      console.log('menus: ' + r.closed.length + ' entries and ' + r.volumes + ' folder volumes that would not open taken out');
    }
  }
  // related-source shards, a shard of a withheld book goes, and a pointer to a withheld book goes from the shards that stay
  const rdir = path.join(tdir, 'related');
  if (fs.existsSync(rdir) && (gone.size || dafGone.size)) {
    const titles = [...goneTitles, ...dafGone].sort((a, b) => b.length - a.length);
    const hits = (r) => titles.some((t) => r === t || r.startsWith(t + ' ') || r.startsWith(t + ',') || r.includes(' on ' + t));
    for (const f of fs.readdirSync(rdir)) {
      if (f === '_source.json') continue;
      const slug = f.replace(/\.json$/, '');
      const fp = path.join(rdir, f);
      if (gone.has(slug)) { fs.rmSync(fp, { force: true }); continue; }
      const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
      let changed = false;
      for (const [sec, list] of Object.entries(j.sections || {})) {
        const kept = list.filter((e) => !hits(String(e.r || '')));
        if (kept.length !== list.length) { changed = true; if (kept.length) j.sections[sec] = kept; else delete j.sections[sec]; }
      }
      if (changed) writeDist(fp, JSON.stringify(j));
    }
  }
  // the search indexes are built from every daf file, so after any daf text was removed they are rebuilt from the files that remain in dist, and the pack list (sizes and checksums) is rebuilt from the final distributed files
  // berakhot english in the index comes from the berakhot book, so a withheld or stripped berakhot book also means a rebuild from dist
  const berakhotSlug = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(root, 'texts', 'names.json'), 'utf8')).books?.Berakhot; } catch (e) { return null; }
  })();
  const berakhotBookCut = !!berakhotSlug && (m.books[berakhotSlug]?.action || 'withhold') !== 'ship';
  if (dafChanged || dafGone.size || berakhotBookCut || Object.values(m.dafs || {}).some((d) => d.action !== 'ship')) {
    const tr = loadTractates(dist);
    writeIndex(buildIndex(tr, { lang: 'en' }), path.join(tdir, 'search-en'));
    writeIndex(buildIndex(tr), path.join(tdir, 'search'));
  }
  // the same for tanach and mishnah, always from the books that ship
  writeIndex(buildBooksIndex(loadBooks(dist)), path.join(tdir, 'search-books'));
  // always regenerate the offline pack list from the final distributed files, so its sizes and sha256 values describe exactly what ships
  if (fs.existsSync(path.join(tdir, 'packs.json'))) writeDist(path.join(tdir, 'packs.json'), JSON.stringify(buildPackList(dist)));
  // the public copy of the manifest, what each shipped edition is and under which license (attribution), withheld books are listed by title only
  const pub = { production: PRODUCTION, policy: m.policy, counts: m.counts, books: {}, dafs: {} };
  for (const [t, d] of Object.entries(m.dafs || {})) pub.dafs[t] = { action: d.action, layers: Object.fromEntries(Object.entries(d.layers).map(([k, v]) => [k, { class: v.class, text: v.text }])), ...(d.commentaryBookRights?{commentaryBookRights:d.commentaryBookRights}:{}) };
  for (const [slug, d] of Object.entries(m.books))
    pub.books[slug] = d.action === 'withhold' ? { title: d.title, action: d.action } : { title: d.title, action: d.action, he: d.he.present ? { edition: d.he.edition, license: d.he.license, cleared: d.he.override ? 'by the owner, see scripts/rights-overrides.json' : undefined, mixed: d.he.mixed || undefined, parts: d.he.parts } : undefined, en: d.en.present && d.action === 'ship' ? { edition: d.en.edition, license: d.en.license } : undefined };
  writeDist(path.join(tdir, 'rights-manifest.json'), JSON.stringify(pub));
  return m.counts;
}
// vocalization layers (alternate nikud editions) ship only when signed by a registered reviewer against the exact canonical text and the edition license is allowed by the rights policy, the index lists what shipped and the reader hides the switch when it is empty
function putNikud() {
  const dir = path.join(root, 'nikud');
  const shipped = [];
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json') || f === 'index.json') continue;
      const rel = path.join('nikud', f);
      const data = readJsonStrict(path.join(root, rel), 'The vocalization layer ' + f);
      if (!includeDrafts) {
        const lt = loadedTractate(data.tractate);
        const licenseOk = !!(data.edition && policyAllows(classify(data.edition.license), process.env.IYUN_RIGHTS_POLICY || 'transition') && classify(data.edition.license) !== 'unknown');
        if (!lt || !nikudPublishable(data, { tractate: tractateName(data.tractate), reviewers, ledger, sourceDigest: sourceDigest(lt.dapim), edition: lt.edition, licenseOk })) continue;
      }
      put(rel);
      shipped.push(f.replace(/\.json$/, ''));
    }
  }
  const to = path.join(dist, 'nikud', 'index.json');
  fs.mkdirSync(path.dirname(to), { recursive: true });
  writeDist(to, JSON.stringify({ tractates: shipped.sort() }) + '\n');
  return shipped.length;
}
const fonts = putDir('fonts') + putDir('icons') + putDir('vendor'),
  texts = putDir('texts'),
  margins = putDir('margins'),
  annotations = putAnnotations(),
  punctuation = putPunctuation(),
  nikudLayers = putNikud();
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
if (PRODUCTION && !rights) {
  console.error('A production build needs the built text library (texts/b) so the rights gate can run. Run npm run build:texts first.');
  process.exit(1);
}
if (rights) console.log('rights (' + (process.env.IYUN_RIGHTS_POLICY || 'transition') + '): shipped ' + rights.ship + ', English withheld ' + rights['strip-en'] + ', books withheld ' + rights.withhold);
if (rights) {
  const chapters = buildCommentaryChapters(dist);
  const namesFile = path.join(dist,'texts','names.json');
  const names = JSON.parse(fs.readFileSync(namesFile,'utf8'));
  names.commentaryChapters = chapters.index;
  writeDist(namesFile,JSON.stringify(names));
  // The pack list contains the names index checksum.
  const packsFile = path.join(dist,'texts','packs.json');
  if (fs.existsSync(packsFile)) writeDist(packsFile,JSON.stringify(buildPackList(dist)));
  console.log('Chapter commentary pilot:',chapters.count,'files,',chapters.bytes,'raw bytes');
}
if (rights) {
  const index = path.join(dist, 'index.html');
  writeDist(index, embedHomePreviews(fs.readFileSync(index, 'utf8'), homePreviews(dist)));
}
// Keep experimental output out of ordinary releases and source copies.
fs.rmSync(path.join(dist,'texts','daf-shards'),{recursive:true,force:true});
// the reader only asks for annotations/published.json when its page says the build wrote one, so a source checkout never logs a failed request for it
{
  const reader = path.join(dist,'gemara.html');
  const html = fs.readFileSync(reader,'utf8');
  if (!html.includes('</head>')) throw Error('Missing reader head');
  writeDist(reader,html.replace('</head>','<meta name="iyun-annotation-manifest" content="1">\n' + (unreviewedTractates.length ? '<meta name="iyun-unreviewed-manifest" content="1">\n' : '') + '</head>'));
  // the offline pack list holds a checksum of every reader file, so it is rebuilt after the page changes
  const packsFile = path.join(dist,'texts','packs.json');
  if (fs.existsSync(packsFile)) writeDist(packsFile,JSON.stringify(buildPackList(dist)));
}
if (['1','all'].includes(process.env.IYUN_DAF_SHARDS)) {
  if (!PRODUCTION || !rights) throw Error('Daf shards require a production rights-filtered build');
  const all = process.env.IYUN_DAF_SHARDS === 'all';
  console.log('Daf shards:',buildDafShards(dist,all),'daf files');
  // A release containing every shard can use them on normal reader links.
  // The small pilot remains query-only, and ordinary builds keep the legacy reader.
  if (all) {
    const reader = path.join(dist,'gemara.html');
    const html = fs.readFileSync(reader,'utf8');
    if (!html.includes('</head>')) throw Error('Missing reader head');
    writeDist(reader,html.replace('</head>','<meta name="iyun-daf-shards" content="all">\n</head>'));
    // The offline pack must match the actual distributed reader, including its mode.
    const packs = path.join(dist,'texts','packs.json');
    if (fs.existsSync(packs)) writeDist(packs,JSON.stringify(buildPackList(dist)));
  }
}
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
  'annotation files' + (withheld ? ' (' + withheld + ' draft dapim kept out of the reviewed files' + (unreviewedKept ? ', ' + unreviewedKept + ' of them in the labelled unreviewed channel' : '') + ')' : ''),
  punctuation,
  'punctuation files,',
  margins,
  'margin files'
);
