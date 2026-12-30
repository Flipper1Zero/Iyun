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
  // indices refer to the original utf-16 string, normalization can expand a single printed letter or drop several marks
  function tokens(text) {
    var input = String(text || ''), mapped = [], folded = '';
    var pos = 0;
    for (var ch of input) {
      var expanded = ch.normalize('NFKC');
      for (var letter of expanded) {
        if (/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4-\u05c7]/.test(letter)) {
          if (mapped.length) mapped[mapped.length - 1].end = pos + ch.length;
          continue;
        }
        folded += /[א-ת"'׳״‘’“”]/.test(letter) ? letter : ' ';
        mapped.push({ start: pos, end: pos + ch.length });
      }
      pos += ch.length;
    }
    var result = [];
    for (var m of folded.matchAll(/[א-ת]+(?:["'׳״‘’“”]+[א-ת]+)*/g)) {
      var start = mapped[m.index].start, end = mapped[m.index + m[0].length - 1].end;
      result.push({ start: start, end: end, word: norm()(m[0]) });
    }
    return result;
  }
  // never present normalized text as a verbatim source, omit the anchor if the tokenizer disagrees with search
  function anchor(result, source) {
    if (result.at < 0) return result;
    var list = tokens(source);
    if (list.map(function (t) { return t.word; }).join(' ') !== norm()(source)) return result;
    result.start = list[result.at].start;
    result.end = list[result.at + result.run - 1].end;
    return result;
  }
  function commentary(list) {
    return (Array.isArray(list) ? list : []).map(function (item) {
      if (!item || typeof item !== 'object') return '';
      return (item.dh || '') + ' ' + (item.text || '');
    });
  }
  function dafParts(daf, layer) {
    var parts = [
      ['Mishnah', [daf && daf.mishnah]],
      ['Gemara', [daf && daf.gemara]],
      [daf && daf.rashiName === 'RASHBAM' ? 'Rashbam' : 'Rashi', commentary(daf && daf.rashi)],
      ['Tosafot', commentary(daf && daf.tosafot)],
    ];
    return parts.filter(function (p) { return !layer || p[0] === layer; });
  }
  // compare each comment separately b/c the tail of one and the heading of the next are not one quotation
  function checkDaf(daf, quote, layer) {
    var parts = dafParts(daf, layer).map(function (p) {
      var best = compare(quote, '');
      p[1].some(function (source, index) {
        var r = compare(quote, source || '');
        if (RANK[r.status] > RANK[best.status] || r.run > best.run) {
          best = r;
          if (r.at >= 0 && p[0] !== 'Gemara' && p[0] !== 'Mishnah') best.comment = index + 1;
          best.index = index;
        }
        return r.status === 'exact';
      });
      if (best.at >= 0) anchor(best, p[1][best.index]);
      delete best.index;
      best.part = p[0];
      best.available = p[1].some(function (s) { return !!norm()(s); });
      return best;
    });
    var winner = parts.reduce(function (a, b) {
      return !a || RANK[b.status] > RANK[a.status] ? b : a;
    }, null);
    return { parts: parts, best: winner ? winner.status : 'none' };
  }
  function findElsewhere(dapim, quote, skip, layer) {
    var out = [], q = words(quote);
    if (!q.length || q.length > MAX_QUOTE_WORDS) return out;
    var needle = ' ' + q.join(' ') + ' ';
    var normalize = norm();
    for (var d of dapim || []) {
      if (out.length >= 10) break;
      if (!d || d.dafEn === skip) continue;
      if (dafParts(d, layer).some(function (part) {
        return part[1].some(function (entry) {
          return (' ' + normalize(entry || '') + ' ').includes(needle);
        });
      })) out.push(d.dafEn);
    }
    return out;
  }
  // keep displayed numbering even when a halachah begins in the middle of the reader section
  function checkSection(section, segment, quote, range) {
    var lines = section && section.he;
    if (!Array.isArray(lines) || !lines.length) return null;
    var first = segment == null ? 0 : segment - 1;
    var end = segment == null ? lines.length : segment;
    if (range) {
      first = range[0];
      end = range[1] == null ? lines.length : range[1];
    }
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(end) ||
        first < 0 || end <= first || end > lines.length) return null;
    var best = null;
    for (var i = first; i < end;) {
      if (!norm()(lines[i])) {
        i++;
        continue;
      }
      var from = i;
      while (i < end && norm()(lines[i])) i++;
      var source = lines.slice(from, i).join('\n');
      var r = compare(quote, source);
      if (best && best.run >= r.run) continue;
      best = anchor(r, source);
      if (best.start != null) {
        var offset = 0;
        for (var j = from; j < i; j++) {
          var limit = offset + lines[j].length;
          if (best.start >= offset && best.start < limit) {
            best.firstLine = j + 1;
            best.startInLine = best.start - offset;
          }
          if (best.end > offset && best.end <= limit) {
            best.lastLine = j + 1;
            best.endInLine = best.end - offset;
          }
          offset = limit + 1;
        }
      }
      if (best.status === 'exact') break;
    }
    return best;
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
    tokens: tokens,
    compare: compare,
    checkDaf: checkDaf,
    findElsewhere: findElsewhere,
    checkSection: checkSection,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_REFCHECK = api;
})(typeof window !== 'undefined' ? window : globalThis);
