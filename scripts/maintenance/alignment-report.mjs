// corpus-wide Hebrew/English alignment report (IY-T020, IY-T021): walks every built book in texts/b and counts the slots where English has a line and the Hebrew slot is empty (those are the ones that point at a shift or a wrong join), the slots with Hebrew and no English (only translation coverage, reported, not gated), and the places where the two sides have a different shape or number of lines. it never edits a text, the reader pairs by slot so a gap on one side does not shift the other.
// node scripts/maintenance/alignment-report.mjs                      summary
// node scripts/maintenance/alignment-report.mjs --json out.json      full per-book report
// node scripts/maintenance/alignment-report.mjs --check              fail when a book is worse than scripts/alignment-baseline.json (used by the library check)
// node scripts/maintenance/alignment-report.mjs --write-baseline     record the current counts as the baseline
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const dir = path.join(root, 'texts/b');
const baselineFile = path.join(root, 'scripts/alignment-baseline.json');
const args = process.argv.slice(2);
if (!fs.existsSync(dir)) {
  console.log('skipped: texts/b is not built');
  process.exit(0);
}
const has = (v) => typeof v === 'string' && v.trim() !== '';
// counts at the leaves: slots with text on one side only, slots with text on both sides, and arrays whose lengths differ
function walk(h, e, acc) {
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (isObj(h) || isObj(e)) {
    // big books keep their parts under a name each
    const o = { ...(isObj(h) ? h : {}), ...(isObj(e) ? e : {}) };
    for (const k of Object.keys(o)) walk(isObj(h) ? h[k] : undefined, isObj(e) ? e[k] : undefined, acc);
    return;
  }
  const ha = Array.isArray(h),
    ea = Array.isArray(e);
  if (ha && ea) {
    if (h.length !== e.length) acc.lengthDiff++;
    const n = Math.max(h.length, e.length);
    for (let i = 0; i < n; i++) walk(h[i], e[i], acc);
  } else if (ha || ea) {
    const arr = ha ? h : e;
    if (h != null && e != null) acc.shapeDiff++; // one side missing altogether is only coverage, a different shape on both sides is not
    const flat = (v) => (Array.isArray(v) ? v.flatMap(flat) : has(v) ? [v] : []);
    const n = flat(arr).length;
    if (ha) acc.heOnly += n;
    else acc.enOnly += n;
  } else {
    const a = has(h),
      b = has(e);
    if (a && b) acc.both++;
    else if (a) acc.heOnly++;
    else if (b) acc.enOnly++;
  }
}
const report = {};
let books = 0,
  bothLang = 0,
  clean = 0;
for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json') && !/\.p\d+\.json$/.test(n)).sort()) {
  let rec;
  try {
    rec = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  } catch {
    continue;
  }
  if (!rec || (!rec.he && !rec.parts)) continue;
  books++;
  const acc = { both: 0, heOnly: 0, enOnly: 0, lengthDiff: 0, shapeDiff: 0 };
  let sawEn = false;
  if (rec.parts) {
    for (const p of new Set(Object.values(rec.parts))) {
      const pf = path.join(dir, p + '.json');
      if (!fs.existsSync(pf)) continue;
      const part = JSON.parse(fs.readFileSync(pf, 'utf8'));
      if (part.en) sawEn = true;
      walk(part.he, part.en, acc);
    }
  } else {
    sawEn = !!rec.en;
    walk(rec.he, rec.en, acc);
  }
  if (!sawEn) continue;
  bothLang++;
  const bad = acc.heOnly + acc.enOnly + acc.shapeDiff;
  if (!bad && !acc.lengthDiff) clean++;
  report[f.replace(/\.json$/, '')] = { title: rec.title, ...acc, mismatched: acc.enOnly + acc.shapeDiff };
}
const totals = Object.values(report).reduce((t, r) => ({ both: t.both + r.both, heOnly: t.heOnly + r.heOnly, enOnly: t.enOnly + r.enOnly, lengthDiff: t.lengthDiff + r.lengthDiff }), { both: 0, heOnly: 0, enOnly: 0, lengthDiff: 0 });
const jsonOut = args.indexOf('--json');
if (jsonOut >= 0) fs.writeFileSync(args[jsonOut + 1], JSON.stringify({ totals, books: report }, null, 1));
const worst = Object.entries(report).sort((a, b) => b[1].mismatched - a[1].mismatched).slice(0, 10);
console.log(`books ${books}, with both languages ${bothLang}, fully aligned ${clean}`);
console.log(`slots with both sides ${totals.both}; Hebrew with no English ${totals.heOnly} (translation coverage); English with no Hebrew ${totals.enOnly}; arrays with a different length ${totals.lengthDiff}`);
console.log('books with the most English-without-Hebrew slots or shape differences:');
worst.forEach(([k, r]) => r.mismatched && console.log(`  ${r.title || k}: English with no Hebrew ${r.enOnly}, shape differences ${r.shapeDiff}, length differences ${r.lengthDiff}`));
if (args.includes('--write-baseline')) {
  const base = {};
  for (const [k, r] of Object.entries(report)) if (r.mismatched) base[k] = { mismatched: r.mismatched };
  fs.writeFileSync(baselineFile, JSON.stringify({ note: 'allowed Hebrew/English slot gaps per book, a book may get better but not worse, Hebrew-only coverage is not gated, see scripts/maintenance/alignment-report.mjs', books: base }, null, 1) + '\n');
  console.log('wrote ' + path.relative(root, baselineFile) + ' (' + Object.keys(base).length + ' books)');
}
if (args.includes('--check')) {
  const base = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')).books : {};
  const worse = [];
  for (const [k, r] of Object.entries(report)) {
    const b = base[k] || { mismatched: 0 };
    if (r.mismatched > b.mismatched) worse.push(`${r.title || k}: ${r.mismatched} English-without-Hebrew slots or shape differences (allowed ${b.mismatched})`);
  }
  if (worse.length) {
    console.log('ALIGNMENT WORSE THAN BASELINE:\n  ' + worse.join('\n  '));
    process.exit(1);
  }
  console.log('alignment check ok: no book is worse than the baseline');
}
