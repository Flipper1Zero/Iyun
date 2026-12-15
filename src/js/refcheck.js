// reference checker (ai-01): compares a quoted passage word by word with the text of one daf, no model is used, it says whether the words are there and where, it never says whether the text supports what the writer claims, pure logic and the normalizer comes from daf-search.js so a quote is matched the way search matches
(function (root) {
  'use strict';
  var NOTE =
    'This check only compares words. It does not say whether the text supports what you wrote, or that your reading is right.';
  var MAX_QUOTE_WORDS = 400;

  function norm() {
    var S = root.IYUN_DAF_SEARCH;
    if (!S || typeof S.normalize !== 'function')
      throw new Error('The search normalizer is not loaded.');
    return S.normalize;
  }
  function words(text) {
    var n = norm()(text);
    return n ? n.split(' ') : [];
  }
  // longest run of the quote's words that sits unbroken in the text, with the place it starts in the text and in the quote
  function longestRun(q, t) {
    var best = { len: 0, qAt: 0, tAt: 0 },
      prev = new Array(t.length + 1).fill(0);
    for (var i = 1; i <= q.length; i++) {
      var cur = new Array(t.length + 1).fill(0);
      for (var j = 1; j <= t.length; j++) {
        if (q[i - 1] === t[j - 1]) {
          cur[j] = prev[j - 1] + 1;
          if (cur[j] > best.len) best = { len: cur[j], qAt: i - cur[j], tAt: j - cur[j] };
        }
      }
      prev = cur;
    }
    return best;
  }
  // exact means every word of the quote follows in the same order in the text, partial means a run of two or more words does, none otherwise
  function compare(quote, text) {
    var q = words(quote);
    if (q.length > MAX_QUOTE_WORDS) return { status: 'too-long', run: 0, total: q.length, at: -1 };
    var t = words(text);
    if (!q.length) return { status: 'empty', run: 0, total: 0, at: -1 };
    if (!t.length) return { status: 'none', run: 0, total: q.length, at: -1 };
    var b = longestRun(q, t);
    if (b.len === q.length) return { status: 'exact', run: b.len, total: q.length, at: b.tAt };
    if (b.len >= 2) return { status: 'partial', run: b.len, total: q.length, at: b.tAt };
    return { status: 'none', run: b.len, total: q.length, at: -1 };
  }
  var RANK = { exact: 3, partial: 2, none: 1, empty: 0, 'too-long': -1 };
  function commentaryText(list) {
    return (Array.isArray(list) ? list : [])
      .map(function (c) {
        return c && typeof c === 'object' ? (c.dh || '') + ' ' + (c.text || '') : '';
      })
      .join(' ');
  }
  function dafParts(daf) {
    return [
      ['Mishnah', daf && daf.mishnah],
      ['Gemara', daf && daf.gemara],
      ['Rashi', commentaryText(daf && daf.rashi)],
      ['Tosafot', commentaryText(daf && daf.tosafot)],
    ];
  }
  // The detailed comparison is only needed for the requested daf.
  function checkDaf(daf, quote) {
    var parts = dafParts(daf).map(function (p) {
      var r = compare(quote, p[1] || '');
      return { part: p[0], status: r.status, run: r.run, total: r.total, at: r.at };
    });
    var best = parts.reduce(function (a, b) {
      return RANK[b.status] > RANK[a.status] ? b : a;
    }, parts[0]);
    return { parts: parts, best: best.status };
  }
  // the amudim of a tractate where the whole quote is found word for word, at most 10
  function findElsewhere(dapim, quote, skip) {
    var out = [], q = words(quote);
    if (!q.length || q.length > MAX_QUOTE_WORDS) return out;
    var needle = ' ' + q.join(' ') + ' ';
    var normalize = norm();
    for (var d of dapim || []) {
      if (out.length >= 10) break;
      if (!d || d.dafEn === skip) continue;
      // Exact word boundaries, same normalization as compare(). Avoid computing
      // a quadratic partial-match table for every page of a tractate.
      if (dafParts(d).some(function (part) {
        return (' ' + normalize(part[1] || '') + ' ').indexOf(needle) >= 0;
      })) out.push(d.dafEn);
    }
    return out;
  }
  // The line numbering here is the built reader's displayed line numbering.
  // Do not silently substitute a chapter when an individual line was requested.
  function checkSection(section, segment, quote) {
    var lines = section && section.he;
    if (!Array.isArray(lines) || !lines.length) return null;
    if (segment != null) {
      if (!Number.isSafeInteger(segment) || segment < 1 || segment > lines.length) return null;
      lines = [lines[segment-1]];
    }
    var text = lines.join(' ');
    if (!words(text).length) return null;
    return compare(quote,text);
  }
  var LABEL = {
    exact: 'Found word for word',
    partial: 'Only part of the quote is there',
    none: 'Not found',
    empty: 'There is no quote to check',
    'too-long': 'The quote is too long to verify in one check',
  };
  var api = {
    NOTE: NOTE,
    MAX_QUOTE_WORDS: MAX_QUOTE_WORDS,
    LABEL: LABEL,
    words: words,
    compare: compare,
    checkDaf: checkDaf,
    findElsewhere: findElsewhere,
    checkSection: checkSection,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_REFCHECK = api;
})(typeof window !== 'undefined' ? window : globalThis);
