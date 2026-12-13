// FND-03: the publication allowlist, sign-off checksum and ledger cross-check. run: node scripts/publish-policy-test.mjs
import crypto from 'node:crypto';
import { annotationPublishable as a, punctuationPublishable as p, recordChecksum, signRecord, sourceDigest, reviewerAuthentic } from './publish-policy.mjs';
let failed = 0,
  total = 0;
const ok = (n, c) => { total++; if (!c) failed++; console.log((c ? '  ✓ ' : '  ✗ ') + n); };
const signed = (extra = {}) => {
  const r = { version: 2, textHash: 'h', ranges: [{ from: 1, to: 3, role: 'question' }], status: 'reviewed', reviewer: 'R. Cohen', reviewedAt: '2026-12-01', ...extra };
  r.reviewedChecksum = recordChecksum(r);
  return r;
};
ok('reviewed, named reviewer, matching checksum ships', a(signed()));
ok('checksum ignores key order', recordChecksum({ a: 1, b: { y: 1, x: 2 } }) === recordChecksum({ b: { x: 2, y: 1 }, a: 1 }));
ok('an edit after sign-off (range changed) withdraws it', !a({ ...signed(), ranges: [{ from: 1, to: 4, role: 'question' }] }));
ok('an edit after sign-off (version bumped) withdraws it', !a({ ...signed(), version: 3 }));
ok('reviewed without any checksum never ships', !a({ ...signed(), reviewedChecksum: undefined }));
ok('a forged checksum never ships', !a({ ...signed(), reviewedChecksum: 'a'.repeat(64) }));
for (const [n, r] of [
  ['draft', { status: 'draft' }],
  ['ai-checked', signed({ status: 'ai-checked' })],
  ['unknown status', signed({ status: 'approved' })],
  ['misspelled', signed({ status: 'Reviewed' })],
  ['revoked', signed({ status: 'revoked' })],
  ['reviewed without a reviewer', signed({ reviewer: undefined })],
  ['reviewed with a blank reviewer', signed({ reviewer: '  ' })],
  ['reviewed with a non-string reviewer', signed({ reviewer: true })],
  ['no status', {}],
  ['null', null],
  ['a string', 'reviewed'],
]) ok(n + ' never ships', a(r) === false);
// ledger cross-check
const rec = signed();
const ev = (kind, extra = {}) => ({ kind, tractate: 'Yoma', daf: '77a', annotationVersion: 2, checksum: rec.reviewedChecksum, ...extra });
const ctx = (events) => ({ tractate: 'Yoma', daf: '77a', ledger: { events } });
ok('with a ledger: matching sign-off event ships', a(rec, ctx([ev('human-signoff')])));
ok('with a ledger: a hand-set "reviewed" with no sign-off event does not ship', !a(rec, ctx([])));
ok('with a ledger: a later revoke withdraws it', !a(rec, ctx([ev('human-signoff'), ev('revoked')])));
ok('with a ledger: re-signed after a revoke ships again', a(rec, ctx([ev('human-signoff'), ev('revoked'), ev('human-signoff')])));
ok('with a ledger: sign-off for another version does not count', !a(rec, ctx([ev('human-signoff', { annotationVersion: 1 })])));
ok('with a ledger: sign-off for another checksum does not count', !a(rec, ctx([ev('human-signoff', { checksum: 'x' })])));
ok("with a ledger: another daf's sign-off does not count", !a(rec, ctx([ev('human-signoff', { daf: '78a' })])));
ok('ai-check events are ignored', a(rec, ctx([ev('human-signoff'), ev('ai-check')])));
const pun = { tractate: 'Berakhot', sentences: [1, 2], reviewed: true, reviewer: 'R. Levi' };
pun.reviewedChecksum = recordChecksum(pun);
ok('punctuation ships only with reviewed true, a named reviewer and a matching checksum', p(pun));
ok('punctuation: flipping the flag alone does not ship', !p({ reviewed: true }) && !p({ ...pun, reviewer: '' }) && !p({ ...pun, reviewedChecksum: 'x' }));
ok('punctuation: changing the content after review invalidates it', !p({ ...pun, sentences: [1, 2, 3] }));
ok('punctuation "true" string does not ship', !p({ ...pun, reviewed: 'true' }) && !p({ ...pun, reviewed: 1 }) && !p({}) && !p(null));
// reviewer authenticity, source edition binding, punctuation ledger and revocation
{
  const kp = crypto.generateKeyPairSync('ed25519'), other = crypto.generateKeyPairSync('ed25519');
  const pub = (k) => k.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const reviewers = [{ id: 'r1', name: 'R. Levi', publicKey: pub(kp) }];
  const text = [{ dafEn: '2a', mishnah: 'm', gemara: 'g' }];
  const dig = sourceDigest(text);
  const mk = (extra = {}, key = kp) => { const r = { tractate: 'Berakhot', sentences: [1], reviewed: true, reviewer: 'R. Levi', reviewedAt: '2026-12-01', sourceDigest: dig, ...extra }; r.reviewedChecksum = recordChecksum(r); r.signature = signRecord(r, key.privateKey); return r; };
  const led = (kind, rec, extra = {}) => ({ kind, scope: 'punctuation', tractate: 'Berakhot', checksum: rec.reviewedChecksum, ...extra });
  const rec = mk(), cx = (o = {}) => ({ reviewers, sourceDigest: dig, ledger: { events: [led('human-signoff', rec)] }, ...o });
  ok('punctuation with a registered signed reviewer, matching source digest and ledger sign-off ships', p(rec, cx()));
  ok('a typed reviewer name without a valid signature does not ship', !p({ ...rec, signature: undefined }, cx()) && !p({ ...rec, signature: 'AAAA' }, cx()));
  ok('a signature by someone else\'s key does not ship', !p(mk({}, other), cx()));
  ok('an unregistered reviewer name does not ship', !p(mk({ reviewer: 'Someone Else' }), cx()));
  ok('changing the reviewed date after signing invalidates the signature', !p({ ...rec, reviewedAt: '2026-12-02' }, cx()));
  ok('a reviewer revoked before the sign-off date cannot sign, one revoked afterwards leaves earlier sign-offs valid', !p(rec, cx({ reviewers: [{ ...reviewers[0], revokedAt: '2026-11-01' }] })) && p(rec, cx({ reviewers: [{ ...reviewers[0], revokedAt: '2027-01-01' }] })));
  ok('a changed canonical text (source digest) withdraws the review', !p(rec, cx({ sourceDigest: sourceDigest([{ dafEn: '2a', mishnah: 'm', gemara: 'g changed' }]) })));
  ok('no ledger sign-off event: does not ship', !p(rec, cx({ ledger: { events: [] } })));
  ok('a later revoked ledger event withdraws it, a re-sign-off restores it', !p(rec, cx({ ledger: { events: [led('human-signoff', rec), led('revoked', rec)] } })) && p(rec, cx({ ledger: { events: [led('human-signoff', rec), led('revoked', rec), led('human-signoff', rec)] } })));
  ok('a ledger sign-off for another tractate does not count', !p(rec, cx({ ledger: { events: [led('human-signoff', rec, { tractate: 'Shabbat' })] } })));
  ok('annotations: with a registry the same signature rule applies', (() => { const r = { version: 1, ranges: [], status: 'reviewed', reviewer: 'R. Levi', reviewedAt: '2026-12-01' }; r.reviewedChecksum = recordChecksum(r); const unsigned = a(r, { reviewers }); r.signature = signRecord(r, kp.privateKey); return !unsigned && a(r, { reviewers }) && !a({ ...r, ranges: [1] }, { reviewers }); })());
  ok('an empty registry (nothing registered) ships nothing', !p(rec, cx({ reviewers: [] })));
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
