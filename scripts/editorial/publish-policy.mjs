// fnd-03: what may leave the repository in a public build, a positive allowlist, a daf annotation ships only when all of these hold: (a) status is exactly 'reviewed', (b) a named reviewer, (c) the sign-off checksum still matches the record so any edit after review withdraws it, (d) when the review ledger is supplied, the newest sign-off or revoke event for that daf is a sign-off for this exact version and checksum, b/c draft, ai-checked, revoked, unknown, missing or misspelled statuses never ship, so a typo, a hand edit or a new status cannot publish machine output by accident
import crypto from 'node:crypto';
const SIGNOFF_FIELDS = [
  'status',
  'reviewer',
  'reviewedAt',
  'reviewedChecksum',
  'reviewed',
  'signature',
  'approvals',
];
// how many independent people must sign the same version before it ships, each with their own registered key, b/c one person can misread a sugya and a second reader catches it (master plan x08)
export const REQUIRED_REVIEWERS = 2;
function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object')
    return (
      '{' +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(v[k]))
        .join(',') +
      '}'
    );
  return JSON.stringify(v);
}
// sha256 of the content a reviewer approved, everything in the record except the sign-off fields themselves
export function recordChecksum(rec) {
  const body = {};
  for (const k of Object.keys(rec || {})) if (!SIGNOFF_FIELDS.includes(k)) body[k] = rec[k];
  return crypto.createHash('sha256').update(canonical(body)).digest('hex');
}
// ctx (optional) is { tractate, daf, ledger, reviewers, dafDigest, edition }, b/c with ctx.reviewers present (the public build always supplies it) verification is complete and fails closed, the registry and ledger must be well formed, the reviewer must be registered and not revoked, the signature must be valid over this exact type, tractate, daf, edition and source text, the record sourceDigest must equal the digest of the canonical daf text being built, and the latest annotation ledger event for that daf must be a matching sign-off (punctuation events never count here)
export function annotationPublishable(rec, ctx) {
  if (
    !rec ||
    typeof rec !== 'object' ||
    rec.status !== 'reviewed' ||
    typeof rec.reviewer !== 'string' ||
    rec.reviewer.trim().length < 2 ||
    typeof rec.reviewedChecksum !== 'string' ||
    rec.reviewedChecksum !== recordChecksum(rec)
  )
    return false;
  const strict = !!ctx && 'reviewers' in ctx;
  if (strict) {
    if (typeof ctx.dafDigest !== 'string' || rec.sourceDigest !== ctx.dafDigest) return false;
    if (typeof ctx.tractate !== 'string' || typeof ctx.daf !== 'string') return false;
    if (
      independentApprovals(rec, ctx, {
        type: 'annotation',
        tractate: ctx.tractate,
        daf: ctx.daf,
        edition: ctx.edition || '',
        sourceDigest: ctx.dafDigest,
      }) < REQUIRED_REVIEWERS
    )
      return false;
  }
  const events = ledgerEvents(ctx);
  if (events === false) return false;
  if (strict && events === null) return false;
  if (events) {
    const last = events
      .filter(
        (e) =>
          (e.scope === undefined || e.scope === 'annotation') &&
          (e.kind === 'human-signoff' || e.kind === 'revoked') &&
          e.tractate === ctx.tractate &&
          e.daf === ctx.daf
      )
      .at(-1);
    if (
      !last ||
      last.kind !== 'human-signoff' ||
      last.annotationVersion !== rec.version ||
      last.checksum !== rec.reviewedChecksum
    )
      return false;
  }
  return true;
}
// a review count is not a second approval path, b/c a hand-set status or a stale signature must leave the daf in the queue
export function annotationReviewStatus(rec, ctx) {
  if (!rec || typeof rec !== 'object') return 'missing';
  if (rec.status === 'draft') return 'draft';
  if (rec.status !== 'reviewed') return 'missing';
  return ctx && 'reviewers' in ctx && annotationPublishable(rec, ctx) ? 'reviewed' : 'draft';
}

// the registry lists the people allowed to sign off, { reviewers: [{ id, name, publicKey (base64 der spki, ed25519), since?, revokedAt? (YYYY-MM-DD) }] }, a sign-off carries signature = ed25519 over signoffPayload(rec) made with that reviewers private key (kept by the reviewer and never in the repo), changing the registry is a reviewed change to a protected path (CODEOWNERS recommendation in docs/implementation/SECURITY-REVIEW.md), b/c a name typed into a record proves nothing on its own, what a signature covers is the record checksum, reviewer and date plus where it may be used, its type (annotation or punctuation), tractate, daf, the source edition and the digest of the canonical text, so copying a signed record to another tractate, daf, edition or type breaks the signature
export function signoffPayload(rec, scope = {}) {
  return [
    recordChecksum(rec),
    String(rec.reviewer || ''),
    String(rec.reviewedAt || ''),
    String(scope.type || ''),
    String(scope.tractate || ''),
    String(scope.daf || ''),
    String(scope.edition || ''),
    String(scope.sourceDigest || ''),
  ].join('|');
}
export function signRecord(rec, privateKeyPem, scope = {}) {
  return crypto
    .sign(null, Buffer.from(signoffPayload(rec, scope)), privateKeyPem)
    .toString('base64');
}
// the registry must be an array, otherwise nothing is authentic (fail closed), a record needs a registered, not-yet-revoked reviewer and a valid signature over its scope
export function reviewerAuthentic(rec, ctx, scope = {}) {
  if (!ctx || !('reviewers' in ctx)) return true;
  if (!Array.isArray(ctx.reviewers)) return false;
  const entry = ctx.reviewers.find(
    (r) =>
      r && typeof r.name === 'string' && r.name === rec.reviewer && typeof r.publicKey === 'string'
  );
  if (!entry || typeof rec.signature !== 'string') return false;
  if (entry.revokedAt && !(typeof rec.reviewedAt === 'string' && rec.reviewedAt < entry.revokedAt))
    return false;
  if (entry.since && !(typeof rec.reviewedAt === 'string' && rec.reviewedAt >= entry.since))
    return false;
  try {
    const key = crypto.createPublicKey({
      key: Buffer.from(entry.publicKey, 'base64'),
      format: 'der',
      type: 'spki',
    });
    return crypto.verify(
      null,
      Buffer.from(signoffPayload(rec, scope)),
      key,
      Buffer.from(rec.signature, 'base64')
    );
  } catch {
    return false;
  }
}
// every sign-off on a record, the first in its own fields and the rest in approvals: [{ reviewer, reviewedAt, signature }], each signed over the same checksum and scope
export function approvalsOf(rec) {
  const list = [{ reviewer: rec.reviewer, reviewedAt: rec.reviewedAt, signature: rec.signature }];
  if (Array.isArray(rec.approvals))
    for (const a of rec.approvals)
      if (a && typeof a === 'object')
        list.push({ reviewer: a.reviewer, reviewedAt: a.reviewedAt, signature: a.signature });
  return list;
}
// how many different registered people validly signed this exact record and scope, the same name twice, two names on one key or a revoked key count once or not at all
export function independentApprovals(rec, ctx, scope = {}) {
  if (!ctx || !Array.isArray(ctx.reviewers)) return 0;
  const people = new Set(),
    keys = new Set();
  for (const a of approvalsOf(rec)) {
    if (typeof a.reviewer !== 'string' || a.reviewer.trim().length < 2) continue;
    if (!reviewerAuthentic({ ...rec, ...a }, ctx, scope)) continue;
    const entry = ctx.reviewers.find((r) => r && r.name === a.reviewer);
    const person = String(entry.id || entry.name);
    if (people.has(person) || keys.has(entry.publicKey)) continue;
    people.add(person);
    keys.add(entry.publicKey);
  }
  return people.size;
}
// a ledger that is present must be { events: [...] }, anything else fails closed
function ledgerEvents(ctx) {
  if (!ctx || !('ledger' in ctx)) return null;
  const l = ctx.ledger;
  return l && typeof l === 'object' && Array.isArray(l.events)
    ? l.events.filter((e) => e && typeof e === 'object')
    : false;
}
// sha256 of one daf canonical text (id, mishnah, gemara), this is what an annotation review is bound to
export function dafDigest(daf) {
  return crypto
    .createHash('sha256')
    .update(canonical([daf && daf.dafEn, (daf && daf.mishnah) || '', (daf && daf.gemara) || '']))
    .digest('hex');
}
// identity of the source text a review was made against, sha256 over each daf id, mishnah and gemara, so any change to the canonical text withdraws earlier reviews
export function sourceDigest(dapim) {
  const h = crypto.createHash('sha256');
  for (const d of dapim || [])
    h.update(canonical([d.dafEn, d.mishnah || '', d.gemara || '']) + '\n');
  return h.digest('hex');
}
// the same rule for suggested-punctuation files (machine made), reviewed === true, strictly boolean, a named reviewer and a checksum of the content that was reviewed, so flipping one flag publishes nothing, ctx (optional) is { tractate, reviewers, ledger, sourceDigest (digest of the current canonical text of that tractate), edition }, b/c with ctx.reviewers present verification is complete and fails closed, the file own tractate must equal ctx.tractate, the signature must be valid over type 'punctuation', tractate, edition and source digest, the file sourceDigest must equal the digest being built, and the latest punctuation ledger event for the tractate must be a matching sign-off (annotation events never count, and a later 'revoked' withdraws it)
function layerPublishable(data, ctx, type) {
  const base =
    !!data &&
    typeof data === 'object' &&
    data.reviewed === true &&
    typeof data.reviewer === 'string' &&
    data.reviewer.trim().length >= 2 &&
    typeof data.reviewedChecksum === 'string' &&
    data.reviewedChecksum === recordChecksum(data);
  if (!base || !ctx) return base;
  const strict = 'reviewers' in ctx;
  if (strict) {
    if (typeof ctx.sourceDigest !== 'string' || data.sourceDigest !== ctx.sourceDigest)
      return false;
    if (typeof ctx.tractate !== 'string' || data.tractate !== ctx.tractate) return false;
    if (
      independentApprovals(data, ctx, {
        type: type,
        tractate: ctx.tractate,
        daf: '',
        edition: ctx.edition || '',
        sourceDigest: ctx.sourceDigest,
      }) < REQUIRED_REVIEWERS
    )
      return false;
  } else if (typeof ctx.sourceDigest === 'string' && data.sourceDigest !== ctx.sourceDigest)
    return false;
  const events = ledgerEvents(ctx);
  if (events === false) return false;
  if (strict && events === null) return false;
  if (events) {
    const last = events
      .filter(
        (e) =>
          e.scope === type &&
          e.tractate === data.tractate &&
          (e.kind === 'human-signoff' || e.kind === 'revoked')
      )
      .at(-1);
    if (!last || last.kind !== 'human-signoff' || last.checksum !== data.reviewedChecksum)
      return false;
  }
  return true;
}
export const punctuationPublishable = (data, ctx) => layerPublishable(data, ctx, 'punctuation');
// an alternate-edition vocalization layer, everything the punctuation gate checks plus a named edition with a license the build has judged shippable (ctx.licenseOk, from the rights policy), so a reviewers signature alone never publishes someone else text
export function nikudPublishable(data, ctx) {
  if (!data || typeof data !== 'object' || !data.edition || typeof data.edition !== 'object')
    return false;
  if (
    typeof data.edition.name !== 'string' ||
    !data.edition.name.trim() ||
    typeof data.edition.license !== 'string' ||
    !data.edition.license.trim()
  )
    return false;
  if (!ctx || ctx.licenseOk !== true) return false;
  return layerPublishable(data, ctx, 'nikud');
}
