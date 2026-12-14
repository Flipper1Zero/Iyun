// res-01: builds texts/related/<book slug>.json (typed links per place) from sefaria links csv files, usage: node scripts/build/build-related.mjs --links <file-or-dir> [--out texts/related], links are pointers (a citation, a citation, a type), never text, the build refuses to write shipped data unless the source is cleared in scripts/links-source.json ({ 'approved': true, 'approvedBy': '<name>', 'license': '...', 'reason': '...' }) or IYUN_LINKS_APPROVED=1 is set for a local trial, b/c without approval nothing is written
import clientPaths from '../../scripts/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const R = createRequire(import.meta.url)(clientPath(root, 'related.js'));
const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : null;
};
export function approval() {
  const f = path.join(root, 'scripts', 'links-source.json');
  let j = {};
  try {
    j = JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {}
  if (j.approved === true && j.approvedBy && j.reason) return { ok: true, ...j };
  if (process.env.IYUN_LINKS_APPROVED === '1')
    return {
      ok: true,
      approvedBy: 'local trial (IYUN_LINKS_APPROVED=1)',
      license: j.license || 'unreviewed',
      reason: 'local trial only, not for release',
      trial: true,
    };
  return { ok: false };
}
export function build(files, names, opts = {}) {
  const slugs = names.books || {};
  const has = (book) => Object.hasOwn(slugs, book);
  const out = {};
  const total = { rows: 0, kept: 0, duplicates: 0, skipped: 0 };
  for (const f of files) {
    const { shards, stats } = R.buildEdges(R.parseCsv(fs.readFileSync(f, 'utf8')), { has });
    for (const k of Object.keys(total)) total[k] += stats[k];
    for (const [book, secs] of Object.entries(shards)) {
      const o = (out[book] = out[book] || {});
      for (const [sec, list] of Object.entries(secs)) {
        const seen = new Set((o[sec] || []).map((e) => e.r + '|' + e.o + '|' + e.t));
        for (const e of list)
          if (
            !seen.has(e.r + '|' + e.o + '|' + e.t) &&
            (o[sec] = o[sec] || []).length < (opts.cap || 600)
          )
            o[sec].push(e);
      }
    }
  }
  return { shards: out, stats: total };
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const src = arg('--links');
  const outDir = path.resolve(root, arg('--out') || 'texts/related');
  if (!src) {
    console.error('usage: node scripts/build/build-related.mjs --links <csv file or folder>');
    process.exit(2);
  }
  const ap = approval();
  if (!ap.ok) {
    console.log(
      'related sources: the links source is not approved (scripts/links-source.json), nothing written. See docs/implementation/BLOCKERS.md.'
    );
    process.exit(0);
  }
  const st = fs.statSync(src);
  const files = st.isDirectory()
    ? fs
        .readdirSync(src)
        .filter((x) => /\.csv$/i.test(x))
        .map((x) => path.join(src, x))
    : [src];
  const names = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'names.json'), 'utf8'));
  const { shards, stats } = build(files, names);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  for (const [book, secs] of Object.entries(shards))
    fs.writeFileSync(
      path.join(outDir, names.books[book] + '.json'),
      JSON.stringify({ book, sections: secs })
    );
  fs.writeFileSync(
    path.join(outDir, '_source.json'),
    JSON.stringify(
      {
        source: 'Sefaria links dataset',
        note: 'pointers only (citation, citation, type), no text',
        license: ap.license,
        approvedBy: ap.approvedBy,
        trial: !!ap.trial,
        books: Object.keys(shards).length,
        ...stats,
      },
      null,
      1
    )
  );
  console.log(
    'related sources:',
    Object.keys(shards).length,
    'books,',
    stats.kept,
    'links kept of',
    stats.rows
  );
}
