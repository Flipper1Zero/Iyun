// marks a drafted daf as reviewed, recording who reviewed it and when, run: node scripts/editorial/review-signoff.mjs signoff.json, where the file looks like { tractate: 'Yoma', daf: '77a', reviewer: 'Name', reviewedAt: '2026-11-24' }, a second reviewer runs the same command on a daf that is already signed to add the independent second sign-off the build needs, it refuses if the daf is neither a draft nor signed once, the reviewer name is missing, or the text no longer matches the draft, b/c a sign-off means a person really checked the ranges and explanations, so only run it for your own review
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { recordChecksum, signRecord, dafDigest } from './publish-policy.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { annDir, appendEvent, loadTractate } from './review-lib.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const signoffFile = process.argv[2];
if (!signoffFile) throw Error('Pass a sign-off JSON file.');
const signoff = JSON.parse(fs.readFileSync(signoffFile, 'utf8'));
const reviewer = String(signoff.reviewer || '').trim(),
  date = signoff.reviewedAt || new Date().toISOString().slice(0, 10);
if (reviewer.length < 2) throw Error('A reviewer name is required.');
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error('reviewedAt must be YYYY-MM-DD.');
const api = {};
vm.runInNewContext(fs.readFileSync(clientPath(root, 'annotation-data.js'), 'utf8'), api);
// berakhot text is hand built, every other tractate comes from the generated files
let dapim, slug;
if (signoff.tractate === 'Berakhot') {
  const handBuilt = { window: {} };
  vm.runInNewContext(fs.readFileSync(clientPath(root, 'daf-data.js'), 'utf8'), handBuilt);
  dapim = handBuilt.window.IYUN_DAFS;
  slug = 'berakhot';
} else {
  const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
  slug = names.dafs && names.dafs[signoff.tractate];
  if (!slug) throw Error('Unknown tractate: ' + signoff.tractate);
  dapim = JSON.parse(fs.readFileSync(path.join(root, 'texts/daf', slug + '.json'), 'utf8')).dapim;
}
const annotationFile = path.join(annDir, slug + '.json'),
  data = JSON.parse(fs.readFileSync(annotationFile, 'utf8')),
  record = data.dapim[signoff.daf];
if (!record) throw Error('No annotation for ' + signoff.tractate + ' ' + signoff.daf);
const text = dapim.find((item) => item.dafEn === signoff.daf);
if (!text) throw Error('Unknown daf ' + signoff.daf);
const keyArg = process.argv.indexOf('--key');
// a daf one reviewer already signed gets its second, independent sign-off here, over the same version and checksum, b/c the public build needs two different registered reviewers
if (record.status === 'reviewed') {
  if (record.reviewedChecksum !== recordChecksum(record) || record.sourceDigest !== dafDigest(text))
    throw Error('The first sign-off no longer matches the record or the daf text, revoke it and start again.');
  const signers = [record.reviewer, ...(record.approvals || []).map((a) => a.reviewer)];
  if (signers.includes(reviewer)) throw Error(reviewer + ' already signed this version, a different reviewer has to give the second sign-off.');
  if (keyArg < 0) throw Error('A second sign-off needs --key, an unsigned one could never count.');
  const lt = loadTractate(signoff.tractate);
  const approval = { reviewer, reviewedAt: date };
  approval.signature = signRecord({ ...record, ...approval }, fs.readFileSync(process.argv[keyArg + 1], 'utf8'), { type: 'annotation', tractate: signoff.tractate, daf: signoff.daf, edition: lt.edition, sourceDigest: record.sourceDigest });
  record.approvals = [...(record.approvals || []), approval];
  fs.writeFileSync(annotationFile + '.tmp', JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(annotationFile + '.tmp', annotationFile);
  appendEvent({ kind: 'human-signoff', scope: 'annotation', tractate: signoff.tractate, daf: signoff.daf, actor: reviewer, at: date, annotationVersion: record.version, textHash: record.textHash, checksum: record.reviewedChecksum });
  console.log('Second sign-off for', signoff.tractate, signoff.daf, 'by', reviewer, date);
  process.exit(0);
}
if (record.status !== 'draft')
  throw Error(signoff.tractate + ' ' + signoff.daf + ' is "' + record.status + '", not a draft.');
record.status = 'reviewed';
record.reviewer = reviewer;
record.reviewedAt = date;
record.version = (record.version || 1) + 1;
// validate after the status change so a stale text hash is caught before we write
const check = api.IYUN_ANNOTATION.validate(text, record);
if (check.errors.length) throw Error('Cannot sign off: ' + check.errors.join('; '));
// bound to the exact canonical text of this daf and signed with the reviewers own key over type, tractate, daf, edition and text digest, so the public build can verify it came from a registered reviewer and cannot be reused elsewhere
record.sourceDigest = dafDigest(text);
record.reviewedChecksum = recordChecksum(record); // what the reviewer approved; any later edit breaks it and the daf stops shipping
if (keyArg > 0) {
  const lt = loadTractate(signoff.tractate);
  record.signature = signRecord(record, fs.readFileSync(process.argv[keyArg + 1], 'utf8'), { type: 'annotation', tractate: signoff.tractate, daf: signoff.daf, edition: lt.edition, sourceDigest: record.sourceDigest });
} else console.warn('No --key given: this sign-off is recorded but is unsigned, so the public build will not ship it.');
fs.writeFileSync(annotationFile + '.tmp', JSON.stringify(data, null, 2) + '\n');
fs.renameSync(annotationFile + '.tmp', annotationFile);
appendEvent({
  kind: 'human-signoff',
  scope: 'annotation',
  tractate: signoff.tractate,
  daf: signoff.daf,
  actor: reviewer,
  at: date,
  annotationVersion: record.version,
  textHash: record.textHash,
  checksum: record.reviewedChecksum,
});
console.log('Signed off', signoff.tractate, signoff.daf, 'by', reviewer, date, '(it ships once a second, independent reviewer also signs)');
