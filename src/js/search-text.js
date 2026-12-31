// letters only, the one way the readers compare what a person types with the text on the page: vowels, cantillation, quote marks and punctuation do not count and a maqaf stands between two words, so a pointed verse is found from plain typing
(function (root) {
  'use strict';
  function plain(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u05be\u05c0\u05c3]/g, ' ')
      .replace(/[\u0591-\u05c7\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, '')
      .replace(/["'\u05f3\u05f4\u2018-\u201f]/g, '')
      .replace(/[.,:;?!()[\]\u2013\u2014-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase();
  }
  // which of the words on the page a phrase touches, it may run over several of them or be only a part of one, query is already plain
  function hits(words, query) {
    var line = '',
      spans = [],
      out = [];
    if (!query) return out;
    words.forEach(function (w, i) {
      var p = plain(w);
      if (!p) return;
      if (line) line += ' ';
      spans.push([line.length, line.length + p.length, i]);
      line += p;
    });
    for (var at = line.indexOf(query); at >= 0; at = line.indexOf(query, at + 1))
      spans.forEach(function (s) {
        if (s[0] < at + query.length && s[1] > at && out.indexOf(s[2]) < 0) out.push(s[2]);
      });
    return out;
  }
  var api = { plain: plain, hits: hits };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_SEARCH_TEXT = api;
})(typeof window !== 'undefined' ? window : globalThis);
