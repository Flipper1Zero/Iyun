// Records a review that is NOT an approval: either an AI check of a draft daf or a human's list of problems.
// Run: node scripts/review-record.mjs check.json
// {
//   "kind": "ai-check" | "human-issues",
//   "tractate": "Yoma", "daf": "77a",
//   "actor": "ChatGPT" (the tool for ai-check, the person's name for human-issues),
//   "verdict": "agrees" | "issues",
//   "issues": [{ "range": 3, "problem": "role" | "boundary" | "explanation", "note": "...", "proposedCat": "attack", "proposedEn": "..." }],
//   "note": "anything else"
// }
// This only writes to the ledger. It never changes a daf's status and never touches the
// text, so an AI check can't make anything count as reviewed (only review-signoff.mjs can
// and that needs a named person). A check is tied to the version + text hash it was done on,
// so editing the draft afterwards makes it stale.
import { loadApi, loadTractate, readAnnotations, appendEvent } from './review-lib.mjs';

const file = process.argv[2];
if (!file) throw Error('Pass a check JSON file.');
const fs = await import('node:fs');
const input = JSON.parse(fs.readFileSync(file, 'utf8'));
if (!['ai-check', 'human-issues'].includes(input.kind))
  throw Error('kind must be ai-check or human-issues');
const actor = String(input.actor || '').trim();
if (actor.length < 2) throw Error('actor is required (the tool or the person)');
if (!['agrees', 'issues'].includes(input.verdict)) throw Error('verdict must be agrees or issues');
const issues = Array.isArray(input.issues) ? input.issues : [];
if (input.verdict === 'issues' && !issues.length)
  throw Error('verdict issues needs at least one issue');
if (input.verdict === 'agrees' && issues.length) throw Error('verdict agrees can not list issues');

const api = loadApi();
const { slug, dapim } = loadTractate(input.tractate);
const { data } = readAnnotations(slug);
const record = data.dapim[input.daf];
if (!record) throw Error('No annotation for ' + input.tractate + ' ' + input.daf);
if (record.status !== 'draft')
  throw Error(
    input.tractate + ' ' + input.daf + ' is "' + record.status + '", only drafts get checked.'
  );
const text = dapim.find((d) => d.dafEn === input.daf);
if (!text) throw Error('Unknown daf ' + input.daf);
// refuse if the draft no longer matches the Hebrew, a check of the wrong text is worse than none
if (record.textHash !== api.IYUN_ANNOTATION.textHash(text))
  throw Error('The draft does not match the current Hebrew text.');
issues.forEach((issue, i) => {
  if (!Number.isInteger(issue.range) || issue.range < 0 || issue.range >= record.ranges.length)
    throw Error('issue ' + i + ': range is not a range of this daf');
  if (!['role', 'boundary', 'explanation'].includes(issue.problem))
    throw Error('issue ' + i + ': problem must be role, boundary or explanation');
  if (
    issue.proposedCat &&
    !['statement', 'proof', 'attack', 'defense', 'question', 'answer'].includes(issue.proposedCat)
  )
    throw Error('issue ' + i + ': proposedCat is not a category');
});
appendEvent({
  kind: input.kind,
  tractate: input.tractate,
  daf: input.daf,
  actor,
  verdict: input.verdict,
  issues,
  note: String(input.note || ''),
  annotationVersion: record.version,
  textHash: record.textHash,
});
console.log(
  'Recorded',
  input.kind,
  'for',
  input.tractate,
  input.daf,
  '(' + input.verdict + ') by',
  actor,
  '- status is still draft'
);
