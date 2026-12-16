// fnd-03: the publication allowlist, sign-off checksum and ledger cross-check, run: node tests/unit/publish-policy-test.mjs
import crypto from 'node:crypto';
import {
  annotationPublishable as a,
  punctuationPublishable as p,
  nikudPublishable as n,
  recordChecksum,
  signRecord,
  sourceDigest,
  dafDigest,
  reviewerAuthentic,
  annotationReviewStatus,
} from '../../scripts/editorial/publish-policy.mjs';
let failed = 0,
  total = 0;
const ok = (n, c) => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n);
};
const signed = (extra = {}) => {
  const r = {
    version: 2,
    textHash: 'h',
    ranges: [{ from: 1, to: 3, role: 'question' }],
    status: 'reviewed',
    reviewer: 'R. Cohen',
    reviewedAt: '2026-12-01',
    ...extra,
  };
  r.reviewedChecksum = recordChecksum(r);
  return r;
};
ok('reviewed, named reviewer, matching checksum ships', a(signed()));
ok(
  'checksum ignores key order',
  recordChecksum({ a: 1, b: { y: 1, x: 2 } }) === recordChecksum({ b: { x: 2, y: 1 }, a: 1 })
);
ok(
  'an edit after sign-off (range changed) withdraws it',
  !a({ ...signed(), ranges: [{ from: 1, to: 4, role: 'question' }] })
);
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
])
  ok(n + ' never ships', a(r) === false);
// a sign-off only counts when the ledger records it too, b/c a hand-set reviewed flag on its own proves nothing
const rec = signed();
const ev = (kind, extra = {}) => ({
  kind,
  tractate: 'Yoma',
  daf: '77a',
  annotationVersion: 2,
  checksum: rec.reviewedChecksum,
  ...extra,
});
const ctx = (events) => ({ tractate: 'Yoma', daf: '77a', ledger: { events } });
ok('with a ledger: matching sign-off event ships', a(rec, ctx([ev('human-signoff')])));
ok('with a ledger: a hand-set "reviewed" with no sign-off event does not ship', !a(rec, ctx([])));
ok(
  'with a ledger: a later revoke withdraws it',
  !a(rec, ctx([ev('human-signoff'), ev('revoked')]))
);
ok(
  'with a ledger: re-signed after a revoke ships again',
  a(rec, ctx([ev('human-signoff'), ev('revoked'), ev('human-signoff')]))
);
ok(
  'with a ledger: sign-off for another version does not count',
  !a(rec, ctx([ev('human-signoff', { annotationVersion: 1 })]))
);
ok(
  'with a ledger: sign-off for another checksum does not count',
  !a(rec, ctx([ev('human-signoff', { checksum: 'x' })]))
);
ok(
  "with a ledger: another daf's sign-off does not count",
  !a(rec, ctx([ev('human-signoff', { daf: '78a' })]))
);
ok('ai-check events are ignored', a(rec, ctx([ev('human-signoff'), ev('ai-check')])));
const pun = { tractate: 'Berakhot', sentences: [1, 2], reviewed: true, reviewer: 'R. Levi' };
pun.reviewedChecksum = recordChecksum(pun);
ok('punctuation ships only with reviewed true, a named reviewer and a matching checksum', p(pun));
ok(
  'punctuation: flipping the flag alone does not ship',
  !p({ reviewed: true }) && !p({ ...pun, reviewer: '' }) && !p({ ...pun, reviewedChecksum: 'x' })
);
ok(
  'punctuation: changing the content after review invalidates it',
  !p({ ...pun, sentences: [1, 2, 3] })
);
ok(
  'punctuation "true" string does not ship',
  !p({ ...pun, reviewed: 'true' }) && !p({ ...pun, reviewed: 1 }) && !p({}) && !p(null)
);
// a valid checksum is not proof b/c anyone can compute one, so the reviewer signature, the scope and the source text are checked as well
{
  const kp = crypto.generateKeyPairSync('ed25519'),
    kp2 = crypto.generateKeyPairSync('ed25519'),
    other = crypto.generateKeyPairSync('ed25519');
  const pub = (k) => k.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  // x08: a record ships only with two independent registered reviewers, so every fixture that should ship carries a second sign-off by R. Katz
  const reviewers = [
    { id: 'r1', name: 'R. Levi', publicKey: pub(kp) },
    { id: 'r2', name: 'R. Katz', publicKey: pub(kp2) },
  ];
  const second = (r, scope, key = kp2, who = 'R. Katz', at = '2026-12-02') => ({
    ...r,
    approvals: [{ reviewer: who, reviewedAt: at, signature: signRecord({ ...r, reviewer: who, reviewedAt: at }, key.privateKey, scope) }],
  });
  const text = [{ dafEn: '2a', mishnah: 'm', gemara: 'g' }];
  const dig = sourceDigest(text),
    ddig = dafDigest(text[0]),
    EDN = 'Vilna Edition';
  const pscope = {
    type: 'punctuation',
    tractate: 'Berakhot',
    daf: '',
    edition: EDN,
    sourceDigest: dig,
  };
  const mk = (extra = {}, key = kp, scope = pscope) => {
    const r = {
      tractate: 'Berakhot',
      sentences: [1],
      reviewed: true,
      reviewer: 'R. Levi',
      reviewedAt: '2026-12-01',
      sourceDigest: dig,
      ...extra,
    };
    r.reviewedChecksum = recordChecksum(r);
    r.signature = signRecord(r, key.privateKey, scope);
    return second(r, scope);
  };
  const led = (kind, rec, extra = {}) => ({
    kind,
    scope: 'punctuation',
    tractate: 'Berakhot',
    checksum: rec.reviewedChecksum,
    ...extra,
  });
  const rec = mk(),
    cx = (o = {}) => ({
      tractate: 'Berakhot',
      edition: EDN,
      reviewers,
      sourceDigest: dig,
      ledger: { events: [led('human-signoff', rec)] },
      ...o,
    });
  ok(
    'punctuation with a registered signed reviewer, matching source digest, edition and ledger sign-off ships',
    p(rec, cx())
  );
  ok(
    'a typed reviewer name without a valid signature does not ship',
    !p({ ...rec, signature: undefined }, cx()) && !p({ ...rec, signature: 'AAAA' }, cx())
  );
  ok("a signature by someone else's key does not ship", !p(mk({}, other), cx()));
  ok('an unregistered reviewer name does not ship', !p(mk({ reviewer: 'Someone Else' }), cx()));
  ok(
    'changing the reviewed date after signing invalidates the signature',
    !p({ ...rec, reviewedAt: '2026-12-02' }, cx())
  );
  ok(
    'a reviewer revoked before the sign-off date cannot sign, one revoked afterwards leaves earlier sign-offs valid',
    !p(rec, cx({ reviewers: [{ ...reviewers[0], revokedAt: '2026-11-01' }, reviewers[1]] })) &&
      p(rec, cx({ reviewers: [{ ...reviewers[0], revokedAt: '2027-01-01' }, reviewers[1]] }))
  );
  ok(
    'a changed canonical text (source digest) withdraws the review',
    !p(
      rec,
      cx({ sourceDigest: sourceDigest([{ dafEn: '2a', mishnah: 'm', gemara: 'g changed' }]) })
    )
  );
  ok('no ledger sign-off event: does not ship', !p(rec, cx({ ledger: { events: [] } })));
  ok(
    'a later revoked ledger event withdraws it, a re-sign-off restores it',
    !p(rec, cx({ ledger: { events: [led('human-signoff', rec), led('revoked', rec)] } })) &&
      p(
        rec,
        cx({
          ledger: {
            events: [led('human-signoff', rec), led('revoked', rec), led('human-signoff', rec)],
          },
        })
      )
  );
  ok(
    'a ledger sign-off for another tractate does not count',
    !p(rec, cx({ ledger: { events: [led('human-signoff', rec, { tractate: 'Shabbat' })] } }))
  );
  // a signature must not travel: it binds one tractate, one edition and one record type, so a valid file copied elsewhere fails
  ok(
    'a signed punctuation file cannot be moved to another tractate (file says Shabbat, signature says Berakhot)',
    !p({ ...rec, tractate: 'Shabbat' }, cx({ tractate: 'Shabbat' }))
  );
  ok(
    'a signature made for edition A does not verify against edition B',
    !p(rec, cx({ edition: 'Some other edition' }))
  );
  ok(
    'a punctuation signature is not accepted as an annotation sign-off (type is signed)',
    (() => {
      const ar = {
        version: 1,
        ranges: [],
        status: 'reviewed',
        reviewer: 'R. Levi',
        reviewedAt: '2026-12-01',
        sourceDigest: ddig,
      };
      ar.reviewedChecksum = recordChecksum(ar);
      ar.signature = signRecord(ar, kp.privateKey, { ...pscope, daf: '2a', sourceDigest: ddig });
      return !a(ar, {
        tractate: 'Berakhot',
        daf: '2a',
        edition: EDN,
        reviewers,
        dafDigest: ddig,
        ledger: {
          events: [
            {
              kind: 'human-signoff',
              tractate: 'Berakhot',
              daf: '2a',
              annotationVersion: 1,
              checksum: ar.reviewedChecksum,
            },
          ],
        },
      });
    })()
  );
  // annotations get the same binding, plus the daf text, b/c the canonical text can change under an old sign-off
  const ar = {
    version: 1,
    ranges: [],
    status: 'reviewed',
    reviewer: 'R. Levi',
    reviewedAt: '2026-12-01',
    sourceDigest: ddig,
  };
  ar.reviewedChecksum = recordChecksum(ar);
  const ascope = {
    type: 'annotation',
    tractate: 'Berakhot',
    daf: '2a',
    edition: EDN,
    sourceDigest: ddig,
  };
  const ann = second({ ...ar, signature: signRecord(ar, kp.privateKey, ascope) }, ascope);
  const aev = (kind, extra = {}) => ({
    kind,
    tractate: 'Berakhot',
    daf: '2a',
    annotationVersion: 1,
    checksum: ann.reviewedChecksum,
    ...extra,
  });
  const ax = (o = {}) => ({
    tractate: 'Berakhot',
    daf: '2a',
    edition: EDN,
    reviewers,
    dafDigest: ddig,
    ledger: { events: [aev('human-signoff')] },
    ...o,
  });
  ok(
    'annotation: registered signed reviewer, exact daf text, edition and ledger sign-off ships',
    a(ann, ax())
  );
  ok('annotation: unsigned does not ship', !a(ar, ax()));
  // x08: one reviewer is not enough, and the second must be a different registered person with their own key
  const solo = { ...ar, signature: signRecord(ar, kp.privateKey, ascope) };
  ok('annotation: one valid signature alone does not ship', !a(solo, ax()));
  ok('review index keeps a once-signed record in the queue', annotationReviewStatus(solo, ax()) === 'draft');
  ok('annotation: the same reviewer signing twice counts once', !a(second(solo, ascope, kp, 'R. Levi'), ax()));
  ok(
    'annotation: two registered names sharing one key count once',
    !a(second(solo, ascope, kp, 'R. Katz'), ax({ reviewers: [reviewers[0], { id: 'r2', name: 'R. Katz', publicKey: reviewers[0].publicKey }] }))
  );
  ok('annotation: a second sign-off by an unregistered name does not count', !a(second(solo, ascope, other, 'Someone Else'), ax()));
  ok('annotation: a second signature over another daf does not count', !a(second(solo, { ...ascope, daf: '2b' }), ax()));
  ok('annotation: a second reviewer revoked before signing does not count', !a(ann, ax({ reviewers: [reviewers[0], { ...reviewers[1], revokedAt: '2026-12-01' }] })));
  ok('annotation: adding the second sign-off does not change what was approved', recordChecksum(ann) === ar.reviewedChecksum);
  ok('punctuation: one valid signature alone does not ship', !p({ ...rec, approvals: undefined }, cx()));
  ok('review index counts a valid signed approval', annotationReviewStatus(ann, ax()) === 'reviewed');
  ok(
    'review index keeps unsigned, revoked or stale records in the queue',
    annotationReviewStatus(ar, ax()) === 'draft' &&
      annotationReviewStatus(ann, ax({ ledger: { events: [aev('revoked')] } })) === 'draft' &&
      annotationReviewStatus(ann, ax({ dafDigest: 'changed' })) === 'draft'
  );
  ok(
    'review index refuses to count a checksum alone or an absent reviewer registry',
    annotationReviewStatus(ann, { tractate: 'Berakhot', daf: '2a' }) === 'draft' &&
      annotationReviewStatus(ann, ax({ reviewers: [] })) === 'draft'
  );
  ok(
    'review index distinguishes missing and draft records',
    annotationReviewStatus(null, ax()) === 'missing' &&
      annotationReviewStatus({ status: 'draft' }, ax()) === 'draft' &&
      annotationReviewStatus({ status: 'unknown' }, ax()) === 'missing'
  );
  ok('annotation: a signed review cannot be moved to another daf', !a(ann, ax({ daf: '2b' })));
  ok(
    'annotation: cannot be moved to another tractate',
    !a(
      ann,
      ax({
        tractate: 'Shabbat',
        ledger: { events: [aev('human-signoff', { tractate: 'Shabbat' })] },
      })
    )
  );
  ok('annotation: a different edition does not verify', !a(ann, ax({ edition: 'Other' })));
  ok(
    'annotation: the canonical daf text changed (digest differs): withdrawn even though the annotation content is unchanged',
    !a(ann, ax({ dafDigest: dafDigest({ dafEn: '2a', mishnah: 'm', gemara: 'g!' }) }))
  );
  ok(
    'annotation: a record with no sourceDigest cannot ship',
    !a(
      (() => {
        const r = { ...ann };
        delete r.sourceDigest;
        return r;
      })(),
      ax()
    )
  );
  // a revoke only withdraws the record of its own kind, b/c punctuation and annotation sign-offs are separate decisions
  ok(
    'a punctuation revoke does not touch an annotation of the same tractate',
    a(
      ann,
      ax({
        ledger: {
          events: [
            aev('human-signoff'),
            { kind: 'revoked', scope: 'punctuation', tractate: 'Berakhot' },
          ],
        },
      })
    )
  );
  ok(
    'an annotation revoke (even one without a scope) does not touch the punctuation file',
    p(
      rec,
      cx({
        ledger: {
          events: [led('human-signoff', rec), { kind: 'revoked', tractate: 'Berakhot', daf: '2a' }],
        },
      })
    )
  );
  ok(
    'an annotation revoke for the same daf withdraws the annotation',
    !a(
      ann,
      ax({ ledger: { events: [aev('human-signoff'), aev('revoked', { scope: 'annotation' })] } })
    )
  );
  // a missing or malformed registry or ledger means nothing ships, b/c a broken file must never make unreviewed text public
  ok(
    'fail closed: registry missing/malformed (not an array)',
    !a(ann, ax({ reviewers: undefined })) &&
      !a(ann, ax({ reviewers: {} })) &&
      !p(rec, cx({ reviewers: 'x' })) &&
      !p(rec, cx({ reviewers: null }))
  );
  ok(
    'fail closed: ledger missing or malformed',
    !a(
      ann,
      (() => {
        const c = ax();
        delete c.ledger;
        return c;
      })()
    ) &&
      !a(ann, ax({ ledger: 'x' })) &&
      !a(ann, ax({ ledger: { events: 'x' } })) &&
      !p(
        rec,
        (() => {
          const c = cx();
          delete c.ledger;
          return c;
        })()
      ) &&
      !p(rec, cx({ ledger: null })) &&
      !p(rec, cx({ ledger: { events: {} } }))
  );
  ok(
    'fail closed: missing source digest or tractate in the context',
    !a(ann, ax({ dafDigest: undefined })) &&
      !p(rec, cx({ sourceDigest: undefined })) &&
      !p(rec, cx({ tractate: undefined }))
  );
  // nikud layers (alternate edition) get the same gate plus a license check, b/c a signed edition can still be unshippable
  const nscope = { ...pscope, type: 'nikud' };
  const nrec = (() => {
    const r = {
      tractate: 'Berakhot',
      kind: 'nikud',
      reviewed: true,
      reviewer: 'R. Levi',
      reviewedAt: '2026-12-01',
      sourceDigest: dig,
      edition: { name: 'Edition X', license: 'CC BY-SA 4.0' },
      dafim: {},
    };
    r.reviewedChecksum = recordChecksum(r);
    r.signature = signRecord(r, kp.privateKey, nscope);
    return second(r, nscope);
  })();
  const nled = (kind) => ({
    kind,
    scope: 'nikud',
    tractate: 'Berakhot',
    checksum: nrec.reviewedChecksum,
  });
  const nx = (o = {}) => ({
    tractate: 'Berakhot',
    edition: EDN,
    reviewers,
    sourceDigest: dig,
    licenseOk: true,
    ledger: { events: [nled('human-signoff')] },
    ...o,
  });
  ok('nikud layer: signed, bound, ledger sign-off and a shippable license: ships', n(nrec, nx()));
  ok(
    'nikud layer: a reviewer signature alone does not ship it when the license is not cleared',
    !n(nrec, nx({ licenseOk: false })) && !n(nrec, nx({ licenseOk: undefined }))
  );
  ok(
    'nikud layer: a missing edition name or license never ships',
    !n({ ...nrec, edition: { name: 'X' } }, nx()) && !n({ ...nrec, edition: undefined }, nx())
  );
  ok(
    'nikud layer: a punctuation signature is not a nikud sign-off and the other way round',
    !p(nrec, cx()) && !n({ ...rec, edition: { name: 'E', license: 'CC0' } }, nx())
  );
  ok(
    'nikud layer: a punctuation revoke does not withdraw it, a nikud revoke does',
    n(
      nrec,
      nx({
        ledger: {
          events: [
            nled('human-signoff'),
            { kind: 'revoked', scope: 'punctuation', tractate: 'Berakhot' },
          ],
        },
      })
    ) && !n(nrec, nx({ ledger: { events: [nled('human-signoff'), nled('revoked')] } }))
  );
  ok(
    'an empty registry (nothing registered) ships nothing',
    !p(rec, cx({ reviewers: [] })) && !a(ann, ax({ reviewers: [] }))
  );
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
