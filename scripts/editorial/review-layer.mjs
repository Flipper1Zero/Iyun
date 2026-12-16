// signs off or revokes a suggested-punctuation file (or, with --type nikud, a vocalization layer), a person with a registered key (annotations/reviewers.json) runs: node scripts/editorial/review-layer.mjs signoff <tractate-file-slug> --reviewer "name" --key <ed25519-private-key.pem> [--date YYYY-MM-DD], or node scripts/editorial/review-layer.mjs revoke  <tractate-file-slug> --reviewer "name" --reason "...", signoff binds the review to the canonical text as it is now (sourceDigest) and signs the checksum, reviewer and date, the build re-checks all of it, nothing here runs in CI or the build
import fs from 'node:fs';
import path from 'node:path';
import { root, appendEvent } from './review-lib.mjs';
import { recordChecksum, signRecord, sourceDigest } from './publish-policy.mjs';
import { loadTractate } from './review-lib.mjs';
const [cmd, slug] = process.argv.slice(2);
// --type nikud signs a vocalization layer (nikud/<slug>.json) instead of a punctuation file
const TYPE = process.argv.includes('--type')
  ? process.argv[process.argv.indexOf('--type') + 1]
  : 'punctuation';
if (!/^(punctuation|nikud)$/.test(TYPE)) {
  console.error('--type must be punctuation or nikud');
  process.exit(2);
}
const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : null;
};
if (!/^(signoff|revoke)$/.test(cmd || '') || !slug) {
  console.error(
    'usage: review-layer.mjs signoff|revoke <slug> --reviewer <name> [--key <pem>] [--reason <text>]'
  );
  process.exit(2);
}
const file = path.join(root, TYPE, slug + '.json');
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const reviewer = String(arg('--reviewer') || '').trim();
if (reviewer.length < 2) {
  console.error('--reviewer is required');
  process.exit(2);
}
if (cmd === 'signoff') {
  const key = arg('--key');
  if (!key) {
    console.error('--key (your private key) is required');
    process.exit(2);
  }
  const date = arg('--date') || new Date().toISOString().slice(0, 10);
  const lt = loadTractate(/^bera[ck]h?ot$/i.test(data.tractate) ? 'Berakhot' : data.tractate);
  const next = {
    ...data,
    tractate: /^bera[ck]h?ot$/i.test(data.tractate) ? 'Berakhot' : data.tractate,
    machine: true,
    reviewed: true,
    reviewer,
    reviewedAt: date,
    sourceDigest: sourceDigest(lt.dapim),
  };
  delete next.signature;
  delete next.approvals;
  next.reviewedChecksum = recordChecksum(next);
  const scope = {
    type: TYPE,
    tractate: next.tractate,
    daf: '',
    edition: lt.edition,
    sourceDigest: next.sourceDigest,
  };
  const pem = fs.readFileSync(key, 'utf8');
  // the same content already signed by someone else: this is the second, independent sign-off the build needs, kept beside the first
  if (data.reviewed === true && data.reviewedChecksum === next.reviewedChecksum && data.signature) {
    const signers = [data.reviewer, ...(data.approvals || []).map((a) => a.reviewer)];
    if (signers.includes(reviewer)) {
      console.error(reviewer + ' already signed this version, a different reviewer has to give the second sign-off');
      process.exit(2);
    }
    const approval = { reviewer, reviewedAt: date };
    approval.signature = signRecord({ ...data, ...approval }, pem, scope);
    Object.assign(next, {
      reviewer: data.reviewer,
      reviewedAt: data.reviewedAt,
      signature: data.signature,
      approvals: [...(data.approvals || []), approval],
    });
  } else next.signature = signRecord(next, pem, scope);
  fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
  appendEvent({
    kind: 'human-signoff',
    scope: TYPE,
    tractate: next.tractate,
    reviewer,
    checksum: next.reviewedChecksum,
  });
  const count = 1 + (next.approvals || []).length;
  console.log('signed off', slug, 'by', reviewer, '(' + count + ' of 2 sign-offs' + (count < 2 ? ', it ships after a second, independent reviewer signs' : '') + ')');
} else {
  const next = { ...data, reviewed: false };
  for (const k of ['reviewer', 'reviewedAt', 'reviewedChecksum', 'signature', 'approvals']) delete next[k];
  fs.writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
  appendEvent({
    kind: 'revoked',
    scope: TYPE,
    tractate: /^bera[ck]h?ot$/i.test(data.tractate) ? 'Berakhot' : data.tractate,
    reviewer,
    reason: arg('--reason') || '',
  });
  console.log('revoked', slug);
}
