// puts a reviewed daf back to draft when a mistake turns up later, and keeps the history in the ledger, run: node scripts/editorial/review-revoke.mjs revoke.json { tractate: 'Yoma', daf: '77a', actor: 'Name', reason: 'why the review was wrong' }, the old reviewer and date are kept in the ledger (the sign-off event stays there too), the daf just goes back to draft so the reader shows it as unreviewed until someone checks it again
import { annDir, loadTractate, readAnnotations, writeJson, appendEvent } from './review-lib.mjs';
import fs from 'node:fs';

const input = JSON.parse(fs.readFileSync(process.argv[2] || '', 'utf8'));
const actor = String(input.actor || '').trim(),
  reason = String(input.reason || '').trim();
if (actor.length < 2) throw Error('actor is required');
if (reason.length < 5) throw Error('say why the review is being undone');
const { slug } = loadTractate(input.tractate);
const { file, data } = readAnnotations(slug);
const record = data.dapim[input.daf];
if (!record) throw Error('No annotation for ' + input.tractate + ' ' + input.daf);
if (record.status !== 'reviewed')
  throw Error(input.tractate + ' ' + input.daf + ' is not reviewed.');
const was = { reviewer: record.reviewer, reviewedAt: record.reviewedAt };
record.status = 'draft';
delete record.reviewer;
delete record.reviewedChecksum;
delete record.reviewedAt;
delete record.signature;
delete record.approvals;
delete record.sourceDigest;
record.version = (record.version || 1) + 1;
record.source = 'Previously reviewed, reopened: ' + reason;
writeJson(file, data);
appendEvent({
  kind: 'revoked',
  scope: 'annotation',
  tractate: input.tractate,
  daf: input.daf,
  actor,
  reason,
  previousReview: was,
  annotationVersion: record.version,
  textHash: record.textHash,
});
console.log('Reopened', input.tractate, input.daf, 'as draft (was reviewed by', was.reviewer + ')');
