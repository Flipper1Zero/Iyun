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
  // compare literal tokens, the bound keeps the longest common subsequence table below one megabyte
  function collate(ref, a, b) {
    function label(s) {
      return typeof s === 'string' && s.length <= 200 && !/[\u202a-\u202e\u2066-\u2069]/.test(s) && s.trim();
    }
    if (!label(ref) || ![a, b].every(function (x) {
      return x && label(x.edition) && label(x.place) && typeof x.text === 'string' && x.text.trim();
    })) return { error: 'Give the shared reference and both edition IDs, locations and readings.' };
    function identity(x) {
      return x.edition.normalize('NFC').trim().replace(/\s+/g, ' ');
    }
    if (identity(a) === identity(b)) return { error: 'Use two distinct edition or witness IDs.' };
    if (a.text.length > 6000 || b.text.length > 6000) return { error: 'Use at most 6,000 characters per reading.' };
    var x = Array.from(a.text.matchAll(/\S+/gu)), y = Array.from(b.text.matchAll(/\S+/gu));
    if (x.length > 500 || y.length > 500) return { error: 'Use at most 500 words per reading.' };
    var lengths = Array.from({ length: x.length + 1 }, function () {
      return new Uint16Array(y.length + 1);
    });
    var i, j;
    for (i = x.length - 1; i >= 0; i--) {
      for (j = y.length - 1; j >= 0; j--) {
        lengths[i][j] = x[i][0] === y[j][0] ? 1 + lengths[i + 1][j + 1]
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
      }
    }
    function span(input, tokens, begin, end) {
      var start = begin < tokens.length ? tokens[begin].index : input.text.length;
      var stop = begin === end ? start : tokens[end - 1].index + tokens[end - 1][0].length;
      return { start: start, end: stop, text: input.text.slice(start, stop) };
    }
    var changes = [];
    i = j = 0;
    while (i < x.length || j < y.length) {
      var left = i, right = j;
      while (i < x.length || j < y.length) {
        if (i < x.length && j < y.length && x[i][0] === y[j][0]) break;
        if (j === y.length || (i < x.length && lengths[i + 1][j] >= lengths[i][j + 1])) i++;
        else j++;
      }
      if (left !== i || right !== j) changes.push([span(a, x, left, i), span(b, y, right, j)]);
      if (i === x.length || j === y.length) break;
      i++;
      j++;
    }
    return { ref: ref.trim(), changes: changes };
  }
  var api = { collate: collate, pairs: pairs, key: key };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_COMMENT_COMPARE = api;
})(typeof window !== 'undefined' ? window : globalThis);
