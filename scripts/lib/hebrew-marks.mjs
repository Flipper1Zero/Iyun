// some imported sources carry the same Hebrew point or cantillation mark twice in a row (for example two hiriqs on one letter), which draws as a smudge and means nothing, so an identical mark repeated directly after itself is collapsed to one. only the Hebrew mark range is touched and no letter is added, removed or reordered, so word splits and word keys do not change.
export const REPEATED_HEBREW_MARK = /([\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7])\1+/gu;
export function collapseRepeatedMarks(s) {
  return typeof s === 'string' ? s.replace(REPEATED_HEBREW_MARK, '$1') : s;
}
