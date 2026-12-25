// tests the review scripts on a temp copy of the annotations (the real ones are never touched), run: node tests/integration/review-test.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-review-'));
fs.copyFileSync(path.join(root, 'annotations/berakhot.json'), path.join(tmp, 'berakhot.json'));
const env = { ...process.env, IYUN_ANNOTATIONS_DIR: tmp };

function run(script, payload, extra = []) {
  const file = path.join(tmp, 'in.json');
  fs.writeFileSync(file, JSON.stringify(payload));
  return execFileSync(process.execPath, [path.join(root, 'scripts', 'editorial', script), file, ...extra], {
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
function fails(script, payload, part, extra) {
  try {
    run(script, payload, extra);
  } catch (e) {
    assert.match(String(e.stderr), new RegExp(part), 'wrong error: ' + e.stderr);
    return;
  }
  assert.fail('expected ' + script + ' to fail with ' + part);
}
const read = (f) => JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8'));
const rec = () => read('berakhot.json').dapim['2a'];
const events = () => read('review-ledger.json').events;

assert.equal(rec().status, 'draft');

// an ai check goes in the ledger and does not make the daf reviewed
run('review-record.mjs', {
  kind: 'ai-check',
  tractate: 'Berakhot',
  daf: '2a',
  actor: 'AI check',
  verdict: 'agrees',
});
assert.equal(rec().status, 'draft', 'an AI check must never approve a daf');
assert.equal(rec().reviewer, undefined);
assert.equal(events().length, 1);
assert.equal(events()[0].kind, 'ai-check');
assert.equal(events()[0].annotationVersion, rec().version);

// bad input is refused
fails(
  'review-record.mjs',
  { kind: 'ai-check', tractate: 'Berakhot', daf: '2a', actor: 'x', verdict: 'agrees' },
  'actor is required'
);
fails(
  'review-record.mjs',
  {
    kind: 'ai-check',
    tractate: 'Berakhot',
    daf: '2a',
    actor: 'AI check',
    verdict: 'issues',
    issues: [{ range: 999, problem: 'role' }],
  },
  'not a range'
);
fails(
  'review-record.mjs',
  {
    kind: 'ai-check',
    tractate: 'Berakhot',
    daf: '2a',
    actor: 'AI check',
    verdict: 'agrees',
    issues: [{ range: 0, problem: 'role' }],
  },
  'can not list issues'
);
fails(
  'review-record.mjs',
  { kind: 'approved', tractate: 'Berakhot', daf: '2a', actor: 'AI check', verdict: 'agrees' },
  'kind must be'
);
assert.equal(events().length, 1, 'refused checks are not recorded');

// a person's problem report is recorded too, still not an approval
run('review-record.mjs', {
  kind: 'human-issues',
  tractate: 'Berakhot',
  daf: '2a',
  actor: 'Dana Reviewer',
  verdict: 'issues',
  issues: [{ range: 0, problem: 'explanation', note: 'too loose' }],
});
assert.equal(rec().status, 'draft');

// sign off needs a name, then flips to reviewed and is in the ledger
fails('review-signoff.mjs', { tractate: 'Berakhot', daf: '2a', reviewer: '' }, 'reviewer name');
run('review-signoff.mjs', {
  tractate: 'Berakhot',
  daf: '2a',
  reviewer: 'Dana Reviewer',
  reviewedAt: '2026-12-01',
});
assert.equal(rec().status, 'reviewed');
assert.equal(rec().reviewer, 'Dana Reviewer');
assert.equal(events().at(-1).kind, 'human-signoff');

// reviewed dapim can't be ai checked again
fails(
  'review-record.mjs',
  { kind: 'ai-check', tractate: 'Berakhot', daf: '2a', actor: 'AI check', verdict: 'agrees' },
  'only drafts'
);
// x08: a second, different reviewer adds an independent signed sign-off to the same version, the first reviewer cannot count twice and an unsigned second sign-off is refused
const keyFile = path.join(tmp, 'second.pem');
fs.writeFileSync(keyFile, crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }));
const before = rec();
fails('review-signoff.mjs', { tractate: 'Berakhot', daf: '2a', reviewer: 'Someone Else' }, 'needs --key');
fails('review-signoff.mjs', { tractate: 'Berakhot', daf: '2a', reviewer: 'Dana Reviewer' }, 'already signed', ['--key', keyFile]);
run('review-signoff.mjs', { tractate: 'Berakhot', daf: '2a', reviewer: 'Someone Else', reviewedAt: '2026-12-02' }, ['--key', keyFile]);
assert.equal(rec().approvals.length, 1);
assert.equal(rec().approvals[0].reviewer, 'Someone Else');
assert.ok(rec().approvals[0].signature, 'the second sign-off is signed');
assert.equal(rec().reviewer, 'Dana Reviewer', 'the first sign-off stays as it was');
assert.equal(rec().version, before.version, 'a second sign-off does not change the version');
assert.equal(rec().reviewedChecksum, before.reviewedChecksum, 'or what was approved');
assert.equal(events().at(-1).actor, 'Someone Else');
fails('review-signoff.mjs', { tractate: 'Berakhot', daf: '2a', reviewer: 'Someone Else' }, 'already signed', ['--key', keyFile]);

// a review can be undone, with a reason, and the history stays
fails(
  'review-revoke.mjs',
  { tractate: 'Berakhot', daf: '2a', actor: 'Dana Reviewer', reason: '' },
  'why'
);
run('review-revoke.mjs', {
  tractate: 'Berakhot',
  daf: '2a',
  actor: 'Dana Reviewer',
  reason: 'range 4 had the wrong role',
});
assert.equal(rec().status, 'draft');
assert.equal(rec().reviewer, undefined);
assert.equal(rec().approvals, undefined, 'a revoke takes the second sign-off away too');
assert.equal(events().at(-1).kind, 'revoked');
assert.equal(events().at(-1).previousReview.reviewer, 'Dana Reviewer');
assert.ok(
  events().some((e) => e.kind === 'human-signoff'),
  'the old sign off stays in the ledger'
);

// the hebrew was never touched, only status fields moved
const original = JSON.parse(fs.readFileSync(path.join(root, 'annotations/berakhot.json'), 'utf8'))
  .dapim['2a'];
assert.equal(rec().textHash, original.textHash);
assert.deepEqual(rec().ranges, original.ranges);

console.log('review scripts ok');
