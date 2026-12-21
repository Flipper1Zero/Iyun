// brings the quality-pass work from the old review branch (annotation files and review-uploads/) into annotations/ without merging that branch: for every daf the highest-version record that still validates against the text the reader shows wins, ties keep what is already here, nothing is ever marked reviewed
// run: node scripts/editorial/apply-review-uploads.mjs --from=<dir holding annotations/ and review-uploads/ of the old branch> [--write=1] [--report=<file>]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name) => (process.argv.find((a) => a.startsWith('--' + name + '=')) || '').split('=').slice(1).join('=');
const from = arg('from');
const write = arg('write') === '1';
if (!from) {
  console.error('usage: node scripts/editorial/apply-review-uploads.mjs --from=<dir> [--write=1] [--report=<file>]');
  process.exit(2);
}
const api = {};
vm.runInNewContext(fs.readFileSync(clientPath(root, 'annotation-data.js'), 'utf8'), api);
const handBuilt = { window: {} };
vm.runInNewContext(fs.readFileSync(clientPath(root, 'daf-data.js'), 'utf8'), handBuilt);
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json')));
const skip = (n) => !n.endsWith('.json') || n === 'index.json' || n.startsWith('review-') || n === 'reviewers.json';
const CATS = ['statement', 'proof', 'attack', 'defense', 'question', 'answer'];

function textsFor(tractate) {
  if (tractate === 'Berakhot') return handBuilt.window.IYUN_DAFS;
  const slug = names.dafs[tractate];
  return JSON.parse(fs.readFileSync(path.join(root, 'texts/daf', slug + '.json'))).dapim;
}
// the validator plus the things it does not look at: a draft stays a draft, every range has a plain explanation
function problems(daf, rec) {
  if (!rec) return ['missing'];
  const out = api.IYUN_ANNOTATION.validate(daf, rec).errors.slice();
  if (rec.status !== 'draft') out.push('status is ' + rec.status + ', only drafts are brought in');
  for (const [i, r] of (rec.ranges || []).entries()) {
    if (!CATS.includes(r.cat)) out.push('range ' + i + ': category');
    if (typeof r.en !== 'string' || r.en.trim().length < 2 || r.en.length > 800) out.push('range ' + i + ': explanation length');
  }
  return out;
}

const report = { decisions: {}, perTractate: {}, rejected: [] };
const count = (k) => (report.decisions[k] = (report.decisions[k] || 0) + 1);
const uploads = {};
for (const dir of fs.readdirSync(path.join(from, 'review-uploads/bavli'))) {
  for (const f of fs.readdirSync(path.join(from, 'review-uploads/bavli', dir))) {
    const j = JSON.parse(fs.readFileSync(path.join(from, 'review-uploads/bavli', dir, f)));
    for (const [daf, rec] of Object.entries(j.dapim)) {
      const key = j.tractate + ' ' + daf;
      if (uploads[key]) report.rejected.push(key + ': appears in two upload files, kept the higher version');
      if (!uploads[key] || uploads[key].version < rec.version) uploads[key] = rec;
    }
  }
}
for (const name of fs.readdirSync(path.join(root, 'annotations')).filter((n) => !skip(n))) {
  const doc = JSON.parse(fs.readFileSync(path.join(root, 'annotations', name)));
  const old = fs.existsSync(path.join(from, 'annotations', name)) ? JSON.parse(fs.readFileSync(path.join(from, 'annotations', name))).dapim : {};
  const texts = textsFor(doc.tractate);
  const stats = (report.perTractate[doc.tractate] = { kept: 0, fromBranchFile: 0, fromUpload: 0, uploadRejected: 0 });
  for (const [daf, cur] of Object.entries(doc.dapim)) {
    const text = texts.find((t) => t.dafEn === daf);
    const cands = [
      ['main', cur],
      ['branch file', old[daf]],
      ['upload', uploads[doc.tractate + ' ' + daf]],
    ].filter(([, r]) => r);
    let best = ['main', cur];
    for (const [label, rec] of cands) {
      if (label === 'main') continue;
      const p = problems(text, rec);
      if (p.length) {
        stats.uploadRejected++;
        report.rejected.push(doc.tractate + ' ' + daf + ' (' + label + ' v' + rec.version + '): ' + p.slice(0, 3).join('; '));
        continue;
      }
      if (rec.version > best[1].version) best = [label, rec];
    }
    if (best[0] === 'main') {
      stats.kept++;
      count('kept main');
    } else {
      doc.dapim[daf] = {
        version: best[1].version,
        status: 'draft',
        source: best[1].source,
        textHash: best[1].textHash,
        ranges: best[1].ranges.map((r) => {
          const o = { cat: r.cat, start: r.start, end: r.end, en: r.en };
          if (r.arg !== undefined) o.arg = r.arg;
          return o;
        }),
      };
      if (best[0] === 'upload') stats.fromUpload++;
      else stats.fromBranchFile++;
      count('took ' + best[0]);
    }
  }
  if (write) fs.writeFileSync(path.join(root, 'annotations', name), JSON.stringify(doc, null, 2) + '\n');
}
console.log(JSON.stringify(report.decisions));
console.log('rejected candidates:', report.rejected.length);
if (arg('report')) fs.writeFileSync(arg('report'), JSON.stringify(report, null, 2));
