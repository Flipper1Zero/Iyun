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
ok(
  'internal notes are not shipped',
  !fs.existsSync(path.join(root, 'dist/annotations/DRAFTING_BRIEF.md'))
);
if (hasDrafts) {
  const prev = build({ IYUN_INCLUDE_DRAFTS: '1' });
  ok('the preview build (IYUN_INCLUDE_DRAFTS=1) keeps them', prev.status === 0 && draftsIn() > 0);
  build({ IYUN_INCLUDE_DRAFTS: '' });
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
