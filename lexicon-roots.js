// Guesses at the dictionary root of a conjugated Hebrew or Aramaic verb, for the tap-a-word card (lexicon.js). It only produces candidate
// spellings, in order of how few changes they need. lexicon.js looks each one up in the dictionary and shows one only when it is a real
// headword, marked as a guess, and only when nothing else matched, so a wrong candidate can never replace a correct answer.
// Keys are in the shape lexicon.js uses: no niqqud and the final letters folded (ך ם ן ף ץ become כ מ נ פ צ). In node this file exports
// candidates() for the tests (scripts/lexicon-roots-test.mjs).
(function (root) {
  'use strict';

  // letters that attach in front of a word: and, the, that/of, in, to, from, as, that
  var PREFIX = 'והדבלמכש';
  // the letters that start an imperfect (future) verb, in Hebrew (י ת נ א) and Aramaic (י ת נ ל)
  var FUTURE = 'יתנאל';
  // verb endings, folded: ti, tem, ten, nu, t, they/plural o, h, in/im (plural participles), ot, on
  // (and the Aramaic plural and emphatic endings ta and a)
  var ENDINGS = ['תי', 'תמ', 'תנ', 'נו', 'תא', 'ת', 'ו', 'ה', 'ינ', 'ימ', 'ות', 'ונ', 'א'];

  // spellings a base (a word with its prefix and ending taken off) can stand for, each with the number of changes it took
  function expand(b, steps, out) {
    if (b.length < 2 || b.length > 5) return;
    out.push([b, steps]);
    var last = b[b.length - 1];
    if (b.length === 2) {
      // short bases are roots with a weak first letter (נ or ל dropped: yippol from nafal, yikach from lakach) or a doubled last letter
      out.push(['נ' + b, steps + 1]);
      out.push(['ל' + b, steps + 1]);
      out.push([b + last, steps + 1]);
      out.push([b + 'ה', steps + 1]);
      out.push([b + 'י', steps + 1]);
    }
    if (b.length === 3) {
      // a root that ends in ה (bana) loses it in the short future and in the plural (yiben, banu)
      out.push([b + 'ה', steps + 1]);
      // a vav or yod in the middle is a vowel letter, so a root may sit under it (the infinitive כתוב for כתב)
      if (b[1] === 'ו' || b[1] === 'י') {
        out.push([b[0] + b[2] + b[2], steps + 1]);
        // (and the two letters left may be a root with a weak first letter, yippol: pol: nafal)
        expand(b[0] + b[2], steps + 1, out);
      }
      // a final י stands for a root ending in ה (banit: bani), as in בנית
      if (last === 'י') out.push([b.slice(0, 2) + 'ה', steps + 1]);
      // a yod that replaced the first letter vav (yoshev from yashav, yodea from yada)
      if (b[0] === 'ו') out.push(['י' + b.slice(1), steps + 1]);
    }
    if (b.length === 4) {
      // an infinitive or participle with a vav before the last letter (לימוד, כתוב, שמור)
      if (b[2] === 'ו' || b[2] === 'י') expand(b.slice(0, 2) + b[3], steps + 1, out);
      if (b[3] === 'י') out.push([b.slice(0, 3) + 'ה', steps + 1]);
    }
  }

  // candidate roots for a folded key, best first, without duplicates and never the key itself
  function candidates(key) {
    key = String(key || '');
    if (key.length < 3) return [];
    var stems = [[key, 0]];
    if (PREFIX.indexOf(key[0]) >= 0 && key.length > 3) stems.push([key.slice(1), 1]);
    if (PREFIX.indexOf(key[0]) >= 0 && PREFIX.indexOf(key[1]) >= 0 && key.length > 4)
      stems.push([key.slice(2), 2]);
    var out = [];
    stems.forEach(function (st) {
      var s = st[0],
        base = st[1],
        variants = [[s, base]];
      ENDINGS.forEach(function (e) {
        if (s.length - e.length >= 2 && s.slice(-e.length) === e)
          variants.push([s.slice(0, -e.length), base + 1]);
      });
      variants.forEach(function (v) {
        var w = v[0],
          n = v[1];
        expand(w, n, out);
        // the stem letters in front of a root: future (yaktiv), nifal (niktav), hifil (hiktiv), hitpael (hitlamed), participle (melamed)
        // (a letter in front of a root is a little less likely than an ending after it, so it costs a bit more: yishvu is yashav with u, not shvu)
        // (a three-letter word is only cut again when an ending already came off it: yaktivu loses u, then the future letter)
        if ((w.length >= 4 || (w.length >= 3 && n >= 1)) && FUTURE.indexOf(w[0]) >= 0) {
          expand(w.slice(1), n + 1.5, out);
          // yodea, yoshev, tosif: a vav after the future letter
          if (w[1] === 'ו') expand(w.slice(2), n + 1.5, out);
          if (w[1] === 'ו') expand('י' + w.slice(2), n + 2.5, out);
        }
        if (w.length >= 5 && w.slice(0, 2) === 'הת') expand(w.slice(2), n + 1.5, out);
        if (w.length >= 4 && (w[0] === 'ה' || w[0] === 'מ')) expand(w.slice(1), n + 1.5, out);
      });
    });
    var seen = {},
      list = [];
    out
      .map(function (c, i) {
        // fewer changes first, roots of three letters before others, then the order they were made in
        // two-letter spellings are mostly stray words, so they come last
        return {
          k: c[0],
          score: c[1] * 10 + (c[0].length === 2 ? 14 : Math.abs(c[0].length - 3) * 3),
          i: i,
        };
      })
      .sort(function (a, b) {
        return a.score - b.score || a.i - b.i;
      })
      .forEach(function (c) {
        if (c.k !== key && !seen[c.k] && /^[א-ת]+$/.test(c.k)) {
          seen[c.k] = true;
          list.push(c.k);
        }
      });
    return list.slice(0, 60);
  }

  var api = { candidates: candidates };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_LEXROOTS = api;
})(typeof window !== 'undefined' ? window : globalThis);
