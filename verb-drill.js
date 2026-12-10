// Practice for the seven verb stems (binyanim) on real verses of the Hebrew Bible. A question is a verb the reader would see in a verse, and the
// answer is the stem in the Open Scriptures Hebrew Bible tag (CC BY 4.0) for that word. Only verbs that are a single data word (no prefix or ending
// to untangle) and sit in a verse that lines up word for word with the library's text are used, so the word asked about is certain.
// In node this file exports the functions for the tests (scripts/verb-drill-test.mjs).
(function (root) {
  'use strict';
  var STEMS = ['qal', 'niphal', 'piel', 'pual', 'hiphil', 'hophal', 'hithpael'];
  // the form of the verb (the tense or mood): the six that a beginner meets most. The tag says more (cohortative, jussive, "and" with the perfect), those are left out
  var FORMS = ['perfect', 'imperfect', 'wayyiqtol', 'imperative', 'participle', 'infinitive'];
  function formOf(conj) {
    conj = String(conj || '');
    if (/wayyiqtol/.test(conj)) return 'wayyiqtol';
    if (/weqatal/.test(conj)) return null;
    if (/^perfect/.test(conj)) return 'perfect';
    if (/^imperfect/.test(conj)) return 'imperfect';
    if (/^imperative/.test(conj)) return 'imperative';
    if (/participle/.test(conj)) return 'participle';
    if (/^infinitive/.test(conj)) return 'infinitive';
    return null;
  }
  function morph() {
    return root.IYUN_OSHB_MORPH || require('./oshb-morph.js');
  }
  function aligner() {
    return root.IYUN_OSHB_ALIGN || require('./oshb-align.js');
  }
  // heChapters: the library's Hebrew as chapters of verses; oshbBook: { "chapter:verse": ["consonants|lemma|tag", ...] }
  // returns every verb that can be asked about: { chapter, verse, raw (index among the pieces split on spaces), stem, text }
  function candidates(heChapters, oshbBook) {
    var A = aligner(),
      M = morph(),
      out = [];
    (heChapters || []).forEach(function (ch, ci) {
      (Array.isArray(ch) ? ch : []).forEach(function (verseText, vi) {
        var data = oshbBook && oshbBook[ci + 1 + ':' + (vi + 1)];
        if (!data || typeof verseText !== 'string') return;
        var groups = A.align(verseText, data);
        if (!groups) return;
        var raw = verseText.split(/\s+/).filter(Boolean);
        var n = -1;
        raw.forEach(function (piece, ri) {
          if (!A.letters(piece.replace(/\{[^}]*\}/g, ' '))) return;
          n++;
          var g = groups[n];
          if (!g || g.length !== 1) return;
          var d = M.decode(g[0].split('|')[2]);
          if (!d || d.lang !== 'Hebrew' || d.unknown.length || d.segments.length !== 1) return;
          var seg = d.segments[0];
          if (seg.pos !== 'V' || STEMS.indexOf(seg.stem) < 0) return;
          out.push({
            chapter: ci + 1,
            verse: vi + 1,
            raw: ri,
            stem: seg.stem,
            form: formOf(seg.conj),
            text: d.text,
          });
        });
      });
    });
    return out;
  }
  // four different stems, the right one among them, in an order that does not give the answer away
  function choices(answer, rng, pool) {
    rng = rng || Math.random;
    var others = (pool || STEMS).filter(function (s) {
      return s !== answer;
    });
    var picked = [answer];
    while (picked.length < 4 && others.length)
      picked.push(others.splice(Math.floor(rng() * others.length), 1)[0]);
    for (var i = picked.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = picked[i];
      picked[i] = picked[j];
      picked[j] = t;
    }
    return picked;
  }
  // most verbs are qal, so picking a verb at random would ask about qal two times in three: a stem is picked first, then a verb with that stem
  // key is 'stem' (the default) or 'form': the same idea for both, a value is picked first and then a verb that has it
  function pick(list, rng, key) {
    rng = rng || Math.random;
    key = key || 'stem';
    var values = key === 'form' ? FORMS : STEMS;
    var present = values.filter(function (s) {
      return list.some(function (c) {
        return c[key] === s;
      });
    });
    if (!present.length) return null;
    var value = present[Math.floor(rng() * present.length)];
    var pool = list.filter(function (c) {
      return c[key] === value;
    });
    return pool[Math.floor(rng() * pool.length)];
  }
  var api = {
    STEMS: STEMS,
    FORMS: FORMS,
    formOf: formOf,
    candidates: candidates,
    choices: choices,
    pick: pick,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_VERB_DRILL = api;
})(typeof window !== 'undefined' ? window : globalThis);
