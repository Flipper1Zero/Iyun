// writes annotations/index.json (review progress per tractate and per daf + the review queue) and annotations/review-state.json (the ai checks that still apply), for review.html, needs the built library, run: node scripts/build/build-annotation-index.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { annDir, readLedger, currentAiCheck, loadTractate } from '../editorial/review-lib.mjs';
import { annotationReviewStatus, dafDigest } from '../editorial/publish-policy.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const rows = JSON.parse(
  execFileSync(process.execPath, ['scripts/editorial/annotation-worklist.mjs', '--all=1', '--list=1'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1e9,
  })
).dapim;
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts', 'names.json'), 'utf8'));
const ledger = readLedger();
const registryFile = path.join(annDir, 'reviewers.json');
const reviewers = fs.existsSync(registryFile)
  ? JSON.parse(fs.readFileSync(registryFile, 'utf8')).reviewers
  : [];
const sources = new Map();
// need each draft's version to know if an ai check is still current
const versions = {};
function annotationOf(tractate, daf) {
  const slug = tractate === 'Berakhot' ? 'berakhot' : names.dafs[tractate];
  if (!versions[slug])
    versions[slug] = JSON.parse(fs.readFileSync(path.join(annDir, slug + '.json'))).dapim;
  return versions[slug][daf];
}
// one letter per daf in the compact list: r(eviewed by a person), d(raft), a(i checked, agrees, still waiting on a person), i(ai checked, flagged problems), m(issing)
const state = {};
function codeOf(row) {
  if (row.status !== 'draft' && row.status !== 'reviewed') return 'm';
  const rec = annotationOf(row.tractate, row.daf);
  if (!rec) return 'm';
  // only load canonical text for recorded sign-offs, b/c the draft count does not need another copy of the whole library
  if (row.status === 'reviewed') {
    if (!sources.has(row.tractate)) sources.set(row.tractate, loadTractate(row.tractate));
    const lt = sources.get(row.tractate);
    const text = lt.dapim.find((d) => d.dafEn === row.daf);
    const status = annotationReviewStatus(rec, {
      tractate: row.tractate,
      daf: row.daf,
      edition: lt.edition,
      dafDigest: text ? dafDigest(text) : undefined,
      reviewers,
      ledger,
    });
    return status === 'reviewed' ? 'r' : status === 'draft' ? 'd' : 'm';
  }
  const check = currentAiCheck(ledger, row.tractate, row.daf, rec.version, rec.textHash);
  if (!check) return 'd';
  (state[row.tractate] ||= {})[row.daf] = {
    actor: check.actor,
    at: check.at,
    verdict: check.verdict,
    issues: check.issues,
    note: check.note,
  };
  return check.verdict === 'agrees' ? 'a' : 'i';
}
const byTractate = {};
const total = { reviewed: 0, draft: 0, missing: 0, aiChecked: 0, aiFlagged: 0 };
for (const row of rows) {
  const code = codeOf(row);
  const entry = (byTractate[row.tractate] ||= {
    reviewed: 0,
    draft: 0,
    missing: 0,
    aiChecked: 0,
    aiFlagged: 0,
    dapim: [],
  });
  const key = code === 'r' ? 'reviewed' : code === 'm' ? 'missing' : 'draft';
  entry[key]++;
  total[key]++;
  if (code === 'a') (entry.aiChecked++, total.aiChecked++);
  if (code === 'i') (entry.aiFlagged++, total.aiFlagged++);
  entry.dapim.push([row.daf, code]);
}
const tractates = Object.entries(byTractate).map(([name, entry]) => ({
  name,
  slug: name === 'Berakhot' ? 'berakhot' : names.dafs[name] || '',
  reviewed: entry.reviewed,
  draft: entry.draft,
  missing: entry.missing,
  aiChecked: entry.aiChecked,
  aiFlagged: entry.aiFlagged,
  dapim: entry.dapim.map(([daf, code]) => daf + ':' + code).join(' '),
}));

// the queue: every unreviewed daf the priority list covers, in its order (the page shows the first queueSize and has a show more)
const priority = JSON.parse(fs.readFileSync(path.join(annDir, 'review-priority.json')));
const queue = [];
for (const rule of priority.order) {
  const list = byTractate[rule.tractate];
  if (!list) continue;
  const dafs = list.dapim.map(([d]) => d);
  const from = rule.from ? dafs.indexOf(rule.from) : 0;
  const to = rule.to ? dafs.indexOf(rule.to) : dafs.length - 1;
  if (from < 0 || to < from) continue;
  for (const [daf, code] of list.dapim.slice(from, to + 1))
    if (code !== 'r' && code !== 'm') queue.push([rule.tractate, daf, code]);
}
const queueSize = priority.queueSize || 50;
fs.writeFileSync(
  path.join(annDir, 'index.json'),
  JSON.stringify({ total, tractates, queue, queueSize })
);
fs.writeFileSync(path.join(annDir, 'review-state.json'), JSON.stringify(state));
console.log(
  'annotations/index.json',
  JSON.stringify(total),
  tractates.length,
  'tractates, queue',
  queue.length
);
