// small fixes for English text that came out of the source with a stray mark, used by build-texts.mjs
// the JPS 1917 data in the library has "... in mind. ." (a full stop, a space and a second full stop) at the end of 264 verses in 84 books
// a real ellipsis (". . .") is left alone: the second stop must not be followed by a third
export function tidyEnglish(s) {
  return typeof s === 'string' ? s.replace(/([A-Za-z’”)])\. \.(?!\s*\.)/g, '$1.') : s;
}
