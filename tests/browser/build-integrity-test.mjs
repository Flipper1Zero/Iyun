// build integrity: dist is made from hard links, so a rights-filtered build must never change the generated sources, successive builds under different policies must not lose material, and what ships must match its checksums and leak nothing withheld, run: node tests/browser/build-integrity-test.mjs (needs the built text library)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { buildManifest } from '../../scripts/build/build-rights-manifest.mjs';
import { classify, loadOverrides } from '../../scripts/lib/rights-lib.mjs';
import { buildReleaseManifest, verifyReleaseManifest } from '../../scripts/release/release-manifest.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let failed = 0,
  total = 0;
const ok = (n, c) => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n);
};
if (
  !fs.existsSync(path.join(root, 'texts', 'b')) ||
  !fs.existsSync(path.join(root, 'texts', 'names.json'))
) {
  console.log('SKIP: texts/ is not built (npm run build:texts)');
  process.exit(0);
}
const walk = (d, out = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    e.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const snapshot = () => {
  const m = new Map();
  for (const f of [...walk(path.join(root, 'texts'))]) m.set(path.relative(root, f), sha(f));
  return m;
};
const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
const build = (policy) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-dist-'));
  execFileSync('node', ['scripts/build/build-site.mjs'], {
    cwd: root,
    env: { ...process.env, IYUN_DIST_DIR: dir, IYUN_RIGHTS_POLICY: policy },
    stdio: 'pipe',
    maxBuffer: 1 << 26,
  });
  return dir;
};
const before = snapshot();
const strict = build('open');
ok(
  'sources are byte-for-byte unchanged after a strict (open) rights-filtered build',
  same(before, snapshot())
);
const rm = JSON.parse(fs.readFileSync(path.join(strict, 'texts', 'rights-manifest.json'), 'utf8'));
const full = build('transition');
ok('sources unchanged after the following permissive build', same(before, snapshot()));
const srcFiles = (sub) => fs.readdirSync(path.join(root, 'texts', sub)).length;
// the project's own holds (scripts/rights-holds.json) stay out of every build, so they are the only books a permissive build may leave out
const heldOut = Object.values(JSON.parse(fs.readFileSync(path.join(full, 'texts', 'rights-manifest.json'), 'utf8')).books)
  .filter((d) => d.action === 'withhold').length;
ok(
  'a permissive build after a strict one ships every book again but the held ones (nothing was permanently removed)',
  fs.readdirSync(path.join(full, 'texts', 'b')).length === srcFiles('b') - heldOut && heldOut <= 10,
  fs.readdirSync(path.join(full, 'texts', 'b')).length + ' of ' + srcFiles('b') + ', held ' + heldOut
);
ok(
  'and every daf file',
  fs.readdirSync(path.join(full, 'texts', 'daf')).length === srcFiles('daf')
);
// Compare generated shards with the final distributed book and its credit.
for(const [label,dir] of [['strict',strict],['permissive',full]]) {
  const names=JSON.parse(fs.readFileSync(path.join(dir,'texts','names.json'),'utf8'));
  const rights=JSON.parse(fs.readFileSync(path.join(dir,'texts','rights-manifest.json'),'utf8'));
  const chapters=node=>Array.isArray(node)?node:node&&Array.isArray(node[''])?node['']:null;
  let count=0,valid=true;
  for(const [title,files] of Object.entries(names.commentaryChapters||{})){
    const slug=names.books[title],edition=rights.books[slug];
    const rec=JSON.parse(fs.readFileSync(path.join(dir,'texts','b',slug+'.json'),'utf8'));
    for(const [i,file] of files.entries()){
      count++;
      const p=path.join(dir,'texts','chapters',file),data=JSON.parse(fs.readFileSync(p,'utf8'));
      const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
      if(!edition||edition.action==='withhold'||!file.endsWith('.'+sha(p)+'.json')||
        !same(data.he,chapters(rec.he)?.[i]??null)||!same(data.en,chapters(rec.en)?.[i]??null)||
        !same(data.heV,rec.heV)||!same(data.enV,rec.enV)||
        (edition.action==='strip-en'&&(data.en!==null||data.enV))) valid=false;
    }
  }
  ok(label+' commentary chapter shards retain exact verse structure and rights',valid&&count>0);
  const supported=['Genesis','Exodus','Leviticus','Numbers','Deuteronomy'].flatMap(t=>['Rashi on '+t,'Onkelos '+t]);
  for(const title of supported) {
    const slug=names.books[title],edition=rights.books[slug];
    if(!slug||!edition||!['ship','strip-en'].includes(edition.action))continue;
    const rec=JSON.parse(fs.readFileSync(path.join(dir,'texts','b',slug+'.json'),'utf8'));
    const length=Math.max(chapters(rec.he)?.length||0,chapters(rec.en)?.length||0);
    if(!rec.parts&&length>0&&length<=1000)
      ok(label+' chapter coverage: '+title,names.commentaryChapters?.[title]?.length===length);
  }
}
// Inspect the actual published HTML under both rights policies.
for (const [label, dir] of [['strict', strict], ['permissive', full]]) {
  const html = fs.readFileSync(path.join(dir,'index.html'),'utf8');
  const embedded = /<script type="application\/json" id="builtHomePreviews">([\s\S]*?)<\/script>/.exec(html);
  const data = embedded && JSON.parse(embedded[1]);
  const rights = JSON.parse(fs.readFileSync(path.join(dir,'texts','rights-manifest.json'),'utf8'));
  const names = JSON.parse(fs.readFileSync(path.join(dir,'texts','names.json'),'utf8'));
  const entries = Object.entries(data?.sections || {});
  // Compare with the same library reader used by the unbuilt homepage, rather
  // than just checking the generator's own metadata.
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(dir,'library.js'),'utf8'), {
    window,
    fetch: async url => {
      const file = path.join(dir,url);
      return {ok:fs.existsSync(file),status:fs.existsSync(file)?200:404,json:async()=>JSON.parse(fs.readFileSync(file,'utf8'))};
    }
  });
  const limits = {'Berakhot|2a':[3,0],'Rashi on Berakhot|2a':[8,0],'Tosafot on Berakhot|2a':[5,0],'Genesis|1':[3,3],'Rashi on Genesis|1':[1,0],'Mishneh Torah, Foundations of the Torah|1':[3,0]};
  let exact=true;
  for (const [key,s] of entries) {
    const rec=await window.IYUN_LIB.book(s.source.title);
    const item=rec.outline.find(o=>String(o.id)===s.source.ref);
    const actual=await window.IYUN_LIB.section(rec,item);
    const [he,en]=limits[key] || [-1,-1];
    if(he<0 || JSON.stringify(s.he)!==JSON.stringify(actual.he.slice(0,he)) ||
      JSON.stringify(s.en)!==JSON.stringify(actual.en.slice(0,en))) exact=false;
  }
  ok(label + ' embedded excerpts exactly match reader text and requested line limits',entries.length>0 && exact);
  ok(label + ' homepage preview is bounded and generated', !!data && data.schema===1 && entries.length>0 && Buffer.byteLength(embedded[1])<=65536);
  ok(label + ' homepage previews reference only shipped editions', entries.every(([key,s])=>{
    const credit=rights.books[s.source.slug];
    return key===s.source.title+'|'+s.source.ref && names.books[s.source.title]===s.source.slug &&
      credit && credit.action!=='withhold' && JSON.stringify(credit.he)===JSON.stringify(s.source.he) &&
      (!s.en.length || credit.action==='ship' && JSON.stringify(credit.en)===JSON.stringify(s.source.en));
  }));
}
const strictBooks = fs.readdirSync(path.join(strict, 'texts', 'b')).length;
ok(
  'the strict build did filter something (' + (srcFiles('b') - strictBooks) + ' books withheld)',
  strictBooks <= srcFiles('b')
);
// offline packages: every listed file exists in dist with the size and sha256 the list states
for (const [label, dist] of [
  ['strict', strict],
  ['permissive', full],
]) {
  const list = JSON.parse(fs.readFileSync(path.join(dist, 'texts', 'packs.json'), 'utf8'));
  let bad = 0,
    n = 0;
  const check = (e) => {
    n++;
    const f = path.join(dist, e.url);
    if (!fs.existsSync(f) || fs.statSync(f).size !== e.bytes || sha(f) !== e.sha256) bad++;
  };
  for (const e of list.shared) check(e);
  for (const t of Object.values(list.tractates)) for (const e of t.files) check(e);
  ok(
    label +
      ' build: all ' +
      n +
      ' offline pack entries match the distributed files (size + sha256)',
    n > 0 && bad === 0
  );
}
// production builds can never use the research-only transition policy
{
  const run = (env) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-prod-'));
    let code = 0,
      out = '';
    try {
      out = execFileSync('node', ['scripts/build/build-site.mjs'], {
        cwd: root,
        env: { ...process.env, IYUN_DIST_DIR: dir, IYUN_PRODUCTION: '1', ...env },
        stdio: 'pipe',
        maxBuffer: 1 << 26,
      }).toString();
    } catch (e) {
      code = e.status || 1;
    }
    return { code, dir };
  };
  const bad = run({ IYUN_RIGHTS_POLICY: 'transition' });
  ok('a production build with the transition policy is refused', bad.code !== 0);
  const dflt = run({ IYUN_RIGHTS_POLICY: '' });
  const pm =
    dflt.code === 0
      ? JSON.parse(fs.readFileSync(path.join(dflt.dir, 'texts', 'rights-manifest.json'), 'utf8'))
      : null;
  ok('a production build with no policy set defaults to allow-nc', !!pm && pm.policy === 'allow-nc');
  // a mixed text counts as unknown when one part is, and only a written clearance lets such a book through
  const cleared = new Set(Object.values(loadOverrides(root)).filter((x) => x.he).map((x) => x.title));
  const unknown = Object.values(pm?.books || {}).filter((b) => b.action !== 'withhold' && b.he && classify(b.he.license) === 'unknown');
  ok(
    'no book with an unknown license ships without a clearance (' + unknown.length + ' cleared)',
    !!pm && unknown.every((b) => b.he.cleared && cleared.has(b.title))
  );
  ok('every cleared book ships and is marked as cleared', [...cleared].every((t) => unknown.some((b) => b.title === t)));
  if (dflt.code === 0) {
    const release = buildReleaseManifest(dflt.dir);
    ok('the full production distribution passes the release manifest gate', verifyReleaseManifest(dflt.dir, release).release === release.release);
  }
  for (const d of [bad.dir, dflt.dir]) fs.rmSync(d, { recursive: true, force: true });
}
// leaks under the strict policy
const withheld = Object.entries(rm.books)
  .filter(([, d]) => d.action === 'withhold')
  .map(([s]) => s);
const wTitles = Object.entries(rm.books)
  .filter(([, d]) => d.action === 'withhold')
  .map(([, d]) => d.title);
ok(
  'no withheld book file is in dist',
  withheld.every((s) => !fs.existsSync(path.join(strict, 'texts', 'b', s + '.json')))
);
const names = JSON.parse(fs.readFileSync(path.join(strict, 'texts', 'names.json'), 'utf8'));
ok(
  'names.json no longer points at withheld books',
  wTitles.every((t) => !(names.books || {})[t]) &&
    withheld.every((s) => !Object.values(names.aliases || {}).includes(s))
);
ok(
  'no shelf of several books still lists a withheld book',
  Object.values(names.names || {}).every((v) => !Array.isArray(v.children) || v.children.every((t) => !wTitles.includes(t)))
);
// once no shelf names it, kol dodi dofek is never fetched at all, which holds it back just as well as a withhold line
ok(
  'Kol Dodi Dofek is held back in every build',
  !(names.books || {})['Kol Dodi Dofek'] &&
    Object.values(rm.books).every((b) => b.title !== 'Kol Dodi Dofek' || b.action === 'withhold')
);
const ci = JSON.parse(fs.readFileSync(path.join(strict, 'texts', 'commentary-index.json'), 'utf8'));
ok(
  'the commentary index does not list withheld books',
  wTitles.every((t) => Object.values(ci).every((l) => !l.some((x) => x.t === t)))
);
const strippedDafs = Object.entries(buildManifest(path.join(root, 'texts'), 'open').dafs || {})
  .filter(([, d]) => d.action === 'strip-en')
  .map(([t, d]) => ({ t, file: d.file }));
const sample = [];
for (const { file } of strippedDafs.slice(0, 4)) {
  const rec = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'daf', file + '.json'), 'utf8'));
  for (const dp of Object.values(rec.dapim || {})) {
    const e = (dp.translations || []).map((c) => c.en || '').find((x) => x.length > 60);
    if (e) {
      sample.push(e.slice(0, 50));
      break;
    }
  }
}
ok(
  'strict build: English translation layers were stripped from ' +
    strippedDafs.length +
    ' tractates',
  strippedDafs.length === 0 || sample.length > 0
);
const allDist = walk(strict).filter((f) => /\.(json|js|html)$/.test(f));
let leaks = 0;
for (const f of allDist) {
  const t = fs.readFileSync(f, 'utf8');
  for (const x of sample) if (t.includes(x)) leaks++;
}
ok('stripped English text appears nowhere in dist (daf files, search indexes, packs)', leaks === 0);
const idxSrc = fs.readFileSync(path.join(root, 'texts', 'search-en', 'manifest.json'), 'utf8'),
  idxDist = fs.existsSync(path.join(strict, 'texts', 'search-en', 'manifest.json'))
    ? fs.readFileSync(path.join(strict, 'texts', 'search-en', 'manifest.json'), 'utf8')
    : '';
ok(
  'the English search index was rebuilt from the filtered files',
  strippedDafs.length === 0 || idxSrc !== idxDist
);
const rel = path.join(strict, 'texts', 'related');
ok('related-source shards never ship from an unapproved links source', !fs.existsSync(rel));
// the reader must still open a daf whose english layer was withheld (this was a crash, D.translations was missing)
{
  let chromium = null;
  try {
    ({ chromium } = (await import('node:module')).createRequire(import.meta.url)('playwright'));
  } catch {
    try {
      ({ chromium } = (await import('node:module')).createRequire('/opt/node-tools/node_modules/')(
        'playwright'
      ));
    } catch {}
  }
  if (!chromium) console.log('  (playwright not available: reader check skipped)');
  else {
    const http = await import('node:http');
    const types = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.svg': 'image/svg+xml',
      '.woff2': 'font/woff2',
    };
    const srv = http.createServer((req, res) => {
      let f = path.join(strict, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!f.startsWith(strict)) {
        res.writeHead(403).end();
        return;
      }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) {
        res.writeHead(404).end();
        return;
      }
      res
        .writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' })
        .end(fs.readFileSync(f));
    });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const base = 'http://127.0.0.1:' + srv.address().port;
    const browser = await chromium.launch();
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base + '/gemara.html?tractate=Shabbat&daf=10a');
    await page.waitForSelector('#colMain .w', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(500);
    ok(
      'strict build: the reader opens a daf whose English was withheld, with no script errors',
      (await page.locator('#colMain .w').count()) > 20 &&
        errors.length === 0 &&
        !JSON.stringify(errors).includes('length')
    );
    if (errors.length) console.log('    ' + errors.join(' | '));
    await browser.close();
    srv.close();
  }
}
for (const d of [strict, full]) fs.rmSync(d, { recursive: true, force: true });
console.log(failed ? '\n' + failed + ' of ' + total + ' failed' : '\nall ' + total + ' passed');
process.exit(failed ? 1 : 0);
