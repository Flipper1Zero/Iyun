// FND-03: what may leave the repository in a public build. A positive allowlist: a daf's annotation ships only when it says "reviewed" AND names the person who signed it off. Draft, ai-checked, revoked, unknown, missing or misspelled statuses never ship, so a typo or a new status cannot publish machine output by accident.
export function annotationPublishable(rec) {
  return (
    !!rec &&
    typeof rec === 'object' &&
    rec.status === 'reviewed' &&
    typeof rec.reviewer === 'string' &&
    rec.reviewer.trim().length >= 2
  );
}
// the same rule for suggested-punctuation files (machine made): they ship only when the file itself says reviewed === true (strictly boolean)
export function punctuationPublishable(data) {
  return !!data && data.reviewed === true;
}
