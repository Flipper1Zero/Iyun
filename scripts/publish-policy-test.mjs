// FND-03: the publication allowlist. run: node scripts/publish-policy-test.mjs
import { annotationPublishable as a, punctuationPublishable as p } from './publish-policy.mjs';
let failed = 0,
  total = 0;
const ok = (n, c) => { total++; if (!c) failed++; console.log((c ? '  ✓ ' : '  ✗ ') + n); };
ok('reviewed with a named reviewer ships', a({ status: 'reviewed', reviewer: 'R. Cohen' }));
for (const [n, r] of [
  ['draft', { status: 'draft' }],
  ['ai-checked', { status: 'ai-checked', reviewer: 'x model' }],
  ['unknown status', { status: 'approved', reviewer: 'Someone' }],
  ['misspelled', { status: 'Reviewed', reviewer: 'Someone' }],
  ['revoked', { status: 'revoked', reviewer: 'Someone' }],
  ['reviewed without a reviewer', { status: 'reviewed' }],
  ['reviewed with a blank reviewer', { status: 'reviewed', reviewer: '  ' }],
  ['reviewed with a non-string reviewer', { status: 'reviewed', reviewer: true }],
  ['no status', {}],
  ['null', null],
  ['a string', 'reviewed'],
]) ok(n + ' never ships', a(r) === false);
ok('punctuation ships only on boolean true', p({ reviewed: true }));
ok('punctuation "true" string does not ship', !p({ reviewed: 'true' }) && !p({ reviewed: 1 }) && !p({}) && !p(null));
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
