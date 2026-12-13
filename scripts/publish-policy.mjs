// FND-03: what may leave the repository in a public build. A positive allowlist: a daf's annotation ships only when ALL of these hold (a) status is exactly "reviewed" (b) a named reviewer (c) the sign-off checksum still matches the record, so any edit after review withdraws it (d) when the review ledger is supplied, the newest sign-off/revoke event for that daf is a sign-off for this exact version and checksum. Draft, ai-checked, revoked, unknown, missing or misspelled statuses never ship, so a typo, a hand edit or a new status cannot publish machine output by accident.
import crypto from 'node:crypto';
const SIGNOFF_FIELDS = ['status', 'reviewer', 'reviewedAt', 'reviewedChecksum', 'reviewed', 'signature'];
function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object')
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
// sha256 of the content a reviewer approved: everything in the record except the sign-off fields themselves
export function recordChecksum(rec) {
  const body = {};
  for (const k of Object.keys(rec || {})) if (!SIGNOFF_FIELDS.includes(k)) body[k] = rec[k];
  return crypto.createHash('sha256').update(canonical(body)).digest('hex');
}
// ctx (optional): { tractate, daf, ledger } with ledger = the parsed review-ledger.json
export function annotationPublishable(rec, ctx) {
  if (!reviewerAuthentic(rec, ctx)) return false;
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
  if (ctx && ctx.ledger) {
    const last = (ctx.ledger.events || [])
      .filter((e) => (e.kind === 'human-signoff' || e.kind === 'revoked') && e.tractate === ctx.tractate && e.daf === ctx.daf)
      .at(-1);
    if (!last || last.kind !== 'human-signoff' || last.annotationVersion !== rec.version || last.checksum !== rec.reviewedChecksum) return false;
  }
  return true;
}
// ---- reviewer authenticity ----
// annotations/reviewers.json lists the people allowed to sign off: { reviewers: [{ id, name, publicKey (base64 DER SPKI, ed25519), since?, revokedAt? (YYYY-MM-DD) }] }. A sign-off carries `signature` = ed25519 over signoffPayload(rec) made with that reviewer's private key (kept by the reviewer, never in the repo). Changing the registry is a reviewed change to a protected path (CODEOWNERS recommendation in docs/implementation/SECURITY-REVIEW.md); a name typed into a record proves nothing on its own.
export function signoffPayload(rec) {
  return [recordChecksum(rec), String(rec.reviewer || ''), String(rec.reviewedAt || '')].join('|');
}
export function signRecord(rec, privateKeyPem) {
  return crypto.sign(null, Buffer.from(signoffPayload(rec)), privateKeyPem).toString('base64');
}
// -> true when ctx.reviewers is not given (library use), otherwise the record must be signed by a registered, not-yet-revoked reviewer
export function reviewerAuthentic(rec, ctx) {
  if (!ctx || !Array.isArray(ctx.reviewers)) return true;
  const entry = ctx.reviewers.find((r) => r && typeof r.name === 'string' && r.name === rec.reviewer && typeof r.publicKey === 'string');
  if (!entry || typeof rec.signature !== 'string') return false;
  if (entry.revokedAt && !(typeof rec.reviewedAt === 'string' && rec.reviewedAt < entry.revokedAt)) return false;
  if (entry.since && !(typeof rec.reviewedAt === 'string' && rec.reviewedAt >= entry.since)) return false;
  try {
    const key = crypto.createPublicKey({ key: Buffer.from(entry.publicKey, 'base64'), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.from(signoffPayload(rec)), key, Buffer.from(rec.signature, 'base64'));
  } catch {
    return false;
  }
}
// identity of the source text a review was made against: sha256 over each daf's id, mishnah and gemara, so any change to the canonical text withdraws earlier reviews
export function sourceDigest(dapim) {
  const h = crypto.createHash('sha256');
  for (const d of dapim || []) h.update(canonical([d.dafEn, d.mishnah || '', d.gemara || '']) + '\n');
  return h.digest('hex');
}
// the same rule for suggested-punctuation files (machine made): reviewed === true (strictly boolean), a named reviewer and a checksum of the content that was reviewed, so flipping one flag publishes nothing
// ctx (optional): { reviewers, sourceDigest (of the current canonical text of that tractate), ledger }. When given: the sign-off must be signed by a registered reviewer, name the same source digest and edition the file was made against, and the ledger's latest punctuation event for the tractate must be a matching sign-off (a later 'revoked' event withdraws it).
export function punctuationPublishable(data, ctx) {
  const base =
    !!data &&
    typeof data === 'object' &&
    data.reviewed === true &&
    typeof data.reviewer === 'string' &&
    data.reviewer.trim().length >= 2 &&
    typeof data.reviewedChecksum === 'string' &&
    data.reviewedChecksum === recordChecksum(data);
  if (!base || !ctx) return base;
  if (!reviewerAuthentic(data, ctx)) return false;
  if (typeof ctx.sourceDigest === 'string' && data.sourceDigest !== ctx.sourceDigest) return false;
  if (ctx.ledger) {
    const last = (ctx.ledger.events || [])
      .filter((e) => e.scope === 'punctuation' && e.tractate === data.tractate && (e.kind === 'human-signoff' || e.kind === 'revoked'))
      .at(-1);
    if (!last || last.kind !== 'human-signoff' || last.checksum !== data.reviewedChecksum) return false;
  }
  return true;
}
