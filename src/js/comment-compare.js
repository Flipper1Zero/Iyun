// rashi and tosafot comments that open on the same words (their headwords, the dibur hamatchil), pure logic so it runs the same in the page and in node tests, it only matches by the opening words, it never rewrites or merges the texts
(function (root) {
  'use strict';
  // hebrew points, quote marks, dots and spaces do not count, so "ד״ה" style marks and nikud cannot hide a match
  function words(dh) {
    return String(dh || '')
      .normalize('NFKD')
      .replace(/[\u0591-\u05C7]/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
  }
  // the first two words (or the one word if the headword is one word long and not a tiny particle)
  function key(dh) {
    var w = words(dh);
    if (!w.length) return '';
    if (w.length === 1) return w[0].length >= 4 ? w[0] : '';
    return w[0] + ' ' + w[1];
  }
  function clean(text) {
    // comments start with " — " after the headword in the text files
    return String(text || '').replace(/^\s*[—–-]\s*/, '').trim();
  }
  function pairs(rashi, tosafot) {
    var byKey = {};
    (tosafot || []).forEach(function (t, j) {
      var k = key(t && t.dh);
      if (k) (byKey[k] = byKey[k] || []).push({ index: j, dh: t.dh, text: clean(t.text) });
    });
    var out = [];
    (rashi || []).forEach(function (r, i) {
      var k = key(r && r.dh);
      if (!k || !byKey[k]) return;
      out.push({ dh: r.dh, rashi: { index: i, dh: r.dh, text: clean(r.text) }, tosafot: byKey[k] });
    });
    return out;
  }
  var api = { pairs: pairs, key: key };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_COMMENT_COMPARE = api;
})(typeof window !== 'undefined' ? window : globalThis);
