// the public build must not ship draft (not human-reviewed) annotations, run: node tests/integration/public-build-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let failed = 0;
function ok(name, cond, detail = '') {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !detail ? '' : '  → ' + detail));
  if (!cond) failed++;
}
const build = (env) =>
  spawnSync('node', ['scripts/build/build-site.mjs'], {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: 'utf8',
  });
const draftsIn = () => {
  const dir = path.join(root, 'dist/annotations');
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (f === 'index.json' || !f.endsWith('.json')) continue;
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const rec of Object.values(d.dapim || {})) if (rec && rec.status === 'draft') n++;
  }
  return n;
};
const hasDrafts = fs
  .readdirSync(path.join(root, 'annotations'))
  .some(
    (f) =>
      f.endsWith('.json') &&
      /"status": *"draft"/.test(fs.readFileSync(path.join(root, 'annotations', f), 'utf8'))
  );
console.log('Public build');
// A local root export must never become a public file merely because of its extension.
const fixtures = ['.iyun-build-private-fixture.txt', '.iyun-build-private-fixture.js'];
const created = [];
let pub;
try {
  for (const name of fixtures) {
    fs.writeFileSync(path.join(root, name), 'local test fixture', { flag: 'wx' });
    created.push(name);
  }
  pub = build({ IYUN_INCLUDE_DRAFTS: '' });
  ok('unlisted root text and JavaScript exports are not shipped',
    fixtures.every(name => !fs.existsSync(path.join(root, 'dist', name))));
  ok('all four public root files still ship',
    ['manifest.webmanifest', 'robots.txt', 'sitemap.xml', 'sw.js'].every(name => fs.existsSync(path.join(root, 'dist', name))));
} finally {
  for (const name of created) fs.rmSync(path.join(root, name));
}
ok('the build runs', pub.status === 0, pub.stderr);
ok('no draft dapim in dist/annotations', draftsIn() === 0, String(draftsIn()));
// the unreviewed channel: drafts only, in their own folder, no sign-off fields, status draft, the kill switch removes it
const unrevDir = path.join(root, 'dist/annotations/unreviewed');
const unrev = () => {
  let files = 0, recs = 0, bad = 0;
  if (!fs.existsSync(unrevDir)) return { files, recs, bad };
  for (const f of fs.readdirSync(unrevDir)) {
    if (f === 'published.json' || !f.endsWith('.json')) continue;
    const d = JSON.parse(fs.readFileSync(path.join(unrevDir, f), 'utf8'));
    files++;
    if (d.channel !== 'unreviewed') bad++;
    for (const rec of Object.values(d.dapim || {})) {
      recs++;
      if (rec.status !== 'draft' || ['reviewer', 'reviewedAt', 'reviewedChecksum', 'reviewed', 'signature', 'approvals'].some((k) => k in rec)) bad++;
    }
  }
  return { files, recs, bad };
};
if (hasDrafts) {
  const u = unrev();
  ok('drafts ship only in the labelled unreviewed folder', u.files > 0 && u.recs > 0, JSON.stringify(u));
  ok('every unreviewed record is a draft with no sign-off field', u.bad === 0, String(u.bad));
  ok('the reader page announces the unreviewed channel', /iyun-unreviewed-manifest/.test(fs.readFileSync(path.join(root, 'dist/gemara.html'), 'utf8')));
  const off = build({ IYUN_UNREVIEWED_ANNOTATIONS: '0', IYUN_INCLUDE_DRAFTS: '' });
  ok('the kill switch leaves the channel out', off.status === 0 && unrev().files === 0 && !/iyun-unreviewed-manifest/.test(fs.readFileSync(path.join(root, 'dist/gemara.html'), 'utf8')));
  build({ IYUN_INCLUDE_DRAFTS: '' });
}
ok(
  'internal notes are not shipped',
  !fs.existsSync(path.join(root, 'dist/annotations/DRAFTING_BRIEF.md'))
);
if (hasDrafts) {
  const prev = build({ IYUN_INCLUDE_DRAFTS: '1' });
  ok('the preview build (IYUN_INCLUDE_DRAFTS=1) keeps them', prev.status === 0 && draftsIn() > 0);
  build({ IYUN_INCLUDE_DRAFTS: '' });
}
// a book withheld for rights must not stay in the in-page catalog: search and the reference resolver read it, and would offer a book the site does not carry (IY-T017)
{
  const prod = build({ IYUN_PRODUCTION: '1', IYUN_RIGHTS_POLICY: 'allow-nc', IYUN_INCLUDE_DRAFTS: '' });
  const mf = path.join(root, 'dist/texts/rights-manifest.json');
  const withheld = fs.existsSync(mf)
    ? Object.values(JSON.parse(fs.readFileSync(mf, 'utf8')).books).filter((b) => b.action === 'withhold').map((b) => b.title)
    : [];
  const cat = fs.readFileSync(path.join(root, 'dist/catalog.js'), 'utf8');
  ok('production build runs and withholds some books', prod.status === 0 && withheld.length > 0, String(prod.stderr || '').slice(0, 200));
  const leaked = withheld.filter((t) => cat.includes(JSON.stringify(t)));
  ok('no withheld title is left in the in-page catalog', leaked.length === 0, leaked.slice(0, 3).join('; '));
  ok('the catalog still parses after the withheld titles are taken out', (() => { try { new Function('window', cat)({}); return true; } catch { return false; } })());
  build({ IYUN_INCLUDE_DRAFTS: '' });
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
