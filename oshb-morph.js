// Reads the morphology tags of the Open Scriptures Hebrew Bible (https://github.com/openscriptures/morphhb, tags CC BY 4.0) and says them in plain English.
// The code letters are the ones in the project's own table (https://hb.openscriptures.org/parsing/HebrewMorphologyCodes.html). Only the first segment of a tag
// carries the language letter; prefixes are joined with a slash, for example HR/Ncfsa is Hebrew, a preposition prefix, then a feminine singular noun.
// In node this file exports the functions for the tests (scripts/oshb-morph-test.mjs).
(function (root) {
  'use strict';
  var HEBREW_STEMS = {
    q: 'qal',
    N: 'niphal',
    p: 'piel',
    P: 'pual',
    h: 'hiphil',
    H: 'hophal',
    t: 'hithpael',
    o: 'polel',
    O: 'polal',
    r: 'hithpolel',
    m: 'poel',
    M: 'poal',
    k: 'palel',
    K: 'pulal',
    Q: 'qal passive',
    l: 'pilpel',
    L: 'polpal',
    f: 'hithpalpel',
    D: 'nithpael',
    j: 'pealal',
    i: 'pilel',
    u: 'hothpaal',
    c: 'tiphil',
    v: 'hishtaphel',
    w: 'nithpalel',
    y: 'nithpoel',
    z: 'hithpoel',
  };
  var ARAMAIC_STEMS = {
    q: 'peal',
    Q: 'peil',
    u: 'hithpeel',
    p: 'pael',
    P: 'ithpaal',
    M: 'hithpaal',
    a: 'aphel',
    h: 'haphel',
    s: 'saphel',
    e: 'shaphel',
    H: 'hophal',
    i: 'ithpeel',
    t: 'hishtaphel',
    v: 'ishtaphel',
    w: 'hithaphel',
    o: 'polel',
    z: 'ithpoel',
    r: 'hithpolel',
    f: 'hithpalpel',
    b: 'hephal',
    c: 'tiphel',
    m: 'poel',
    l: 'palpel',
    L: 'ithpalpel',
    O: 'ithpolel',
    G: 'ittaphal',
  };
  var CONJ = {
    p: 'perfect',
    q: 'perfect with “and” (weqatal)',
    i: 'imperfect',
    w: 'imperfect with “and” (wayyiqtol)',
    h: 'cohortative',
    j: 'jussive',
    v: 'imperative',
    r: 'active participle',
    s: 'passive participle',
    a: 'infinitive absolute',
    c: 'infinitive construct',
  };
  var PERSON = { 1: 'first person', 2: 'second person', 3: 'third person' };
  var GENDER = { b: 'masculine or feminine', c: 'either gender', f: 'feminine', m: 'masculine' };
  var NUMBER = { d: 'dual', p: 'plural', s: 'singular' };
  var STATE = { a: 'absolute', c: 'construct', d: 'determined' };
  var TYPES = {
    A: { a: 'adjective', c: 'number', g: 'nationality', o: 'ordinal number' },
    N: { c: 'noun', g: 'nationality', p: 'proper name' },
    P: {
      d: 'demonstrative pronoun',
      f: 'indefinite pronoun',
      i: 'question word',
      p: 'personal pronoun',
      r: 'relative pronoun',
    },
    S: { d: 'directional ה', h: 'paragogic ה', n: 'paragogic נ', p: 'pronoun ending' },
    T: {
      a: 'affirmation',
      d: 'the (definite article)',
      e: 'exhortation',
      i: 'question word',
      j: 'interjection',
      m: 'demonstrative',
      n: 'negative',
      o: 'direct object marker',
      r: 'relative “that”',
    },
  };
  var PARTS = {
    A: 'adjective',
    C: 'conjunction',
    D: 'adverb',
    N: 'noun',
    P: 'pronoun',
    R: 'preposition',
    S: 'ending',
    T: 'particle',
    V: 'verb',
  };

  // a letter that is not in the table is remembered so the tests can fail on it instead of the card quietly saying less
  var unknown = [];
  function pick(table, ch) {
    if (!ch || ch === 'x') return '';
    if (table[ch]) return table[ch];
    unknown.push(ch);
    return '';
  }

  // one segment, language already removed: the part-of-speech letter then the letters for that part
  function decodeSegment(seg, lang) {
    var pos = seg.charAt(0);
    var rest = seg.slice(1);
    var out = { pos: pos, part: PARTS[pos] || '', words: [] };
    if (!out.part) return null;
    var w = out.words;
    if (pos === 'V') {
      out.stem = pick(lang === 'A' ? ARAMAIC_STEMS : HEBREW_STEMS, rest.charAt(0));
      out.conj = pick(CONJ, rest.charAt(1));
      var finite = /^[piqwhjv]$/.test(rest.charAt(1));
      var i = 2;
      if (finite && /[123x]/.test(rest.charAt(2))) {
        out.person = pick(PERSON, rest.charAt(2));
        i = 3;
      }
      out.gender = pick(GENDER, rest.charAt(i));
      out.number = pick(NUMBER, rest.charAt(i + 1));
      out.state = pick(STATE, rest.charAt(i + 2));
    } else if (pos === 'A' || pos === 'N') {
      out.type = pick(TYPES[pos], rest.charAt(0));
      out.gender = pick(GENDER, rest.charAt(1));
      out.number = pick(NUMBER, rest.charAt(2));
      out.state = pick(STATE, rest.charAt(3));
    } else if (pos === 'P') {
      out.type = pick(TYPES.P, rest.charAt(0));
      out.person = pick(PERSON, rest.charAt(1));
      out.gender = pick(GENDER, rest.charAt(2));
      out.number = pick(NUMBER, rest.charAt(3));
    } else if (pos === 'S') {
      out.type = pick(TYPES.S, rest.charAt(0));
      out.person = pick(PERSON, rest.charAt(1));
      out.gender = pick(GENDER, rest.charAt(2));
      out.number = pick(NUMBER, rest.charAt(3));
    } else if (pos === 'T') {
      out.type = pick(TYPES.T, rest.charAt(0));
    } else if (pos === 'R') {
      out.type = rest.charAt(0) === 'd' ? 'with the (definite article)' : '';
    }
    // a type that only repeats the part of speech ("noun, noun") is left out, and one that is more specific replaces it ("personal pronoun")
    if (out.type === 'noun') out.type = '';
    if (out.type && (pos === 'P' || pos === 'T' || pos === 'A' || pos === 'S')) out.part = out.type;
    else if (out.type && pos === 'N') out.part = out.type;
    ['stem', 'conj', 'person', 'gender', 'number', 'state'].forEach(function (k) {
      if (out[k]) w.push(out[k]);
    });
    if (pos === 'R' && out.type) w.push(out.type);
    return out;
  }

  // a whole tag such as HVqp3ms or HR/Ncfsa becomes { lang, segments: [ ... ], text } where text is one readable line
  function decode(tag) {
    if (typeof tag !== 'string' || tag.length < 2) return null;
    var lang = tag.charAt(0);
    if (lang !== 'H' && lang !== 'A') return null;
    var segs = tag.slice(1).split('/');
    var parts = [];
    unknown.length = 0;
    for (var i = 0; i < segs.length; i++) {
      var d = decodeSegment(segs[i], lang);
      if (!d) return null;
      parts.push(d);
    }
    var text = parts
      .map(function (p) {
        return [p.part].concat(p.words).join(', ');
      })
      .join(' + ');
    return {
      lang: lang === 'A' ? 'Aramaic' : 'Hebrew',
      segments: parts,
      text: text,
      unknown: unknown.slice(),
    };
  }

  var api = { decode: decode };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_OSHB_MORPH = api;
})(typeof window !== 'undefined' ? window : globalThis);
