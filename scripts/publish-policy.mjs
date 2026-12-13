// FND-03: what may leave the repository in a public build. A positive allowlist: a daf's annotation ships only when ALL of these hold (a) status is exactly "reviewed" (b) a named reviewer (c) the sign-off checksum still matches the record, so any edit after review withdraws it (d) when the review ledger is supplied, the newest sign-off/revoke event for that daf is a sign-off for this exact version and checksum. Draft, ai-checked, revoked, unknown, missing or misspelled statuses never ship, so a typo, a hand edit or a new status cannot publish machine output by accident.
import crypto from 'node:crypto';
const SIGNOFF_FIELDS = ['status', 'reviewer', 'reviewedAt', 'reviewedChecksum', 'reviewed'];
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
// the same rule for suggested-punctuation files (machine made): reviewed === true (strictly boolean), a named reviewer and a checksum of the content that was reviewed, so flipping one flag publishes nothing
export function punctuationPublishable(data) {
  return (
    !!data &&
    typeof data === 'object' &&
    data.reviewed === true &&
    typeof data.reviewer === 'string' &&
    data.reviewer.trim().length >= 2 &&
    typeof data.reviewedChecksum === 'string' &&
    data.reviewedChecksum === recordChecksum(data)
  );
}
