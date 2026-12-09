// Lines up the words of a verse as the reader shows them with the words of the Open Scriptures Hebrew Bible data (texts/oshb/<Book>.json).
// The reader splits on spaces, so two words joined by a maqaf are one tap, while the data has them apart and keeps a prefix such as ב or ה
// inside its word. Both sides are compared as bare consonants: a token is matched to the next data words whose letters, joined, are exactly the token.
// When a verse does not line up word for word (the two sources disagree on a spelling or a verse number), nothing is returned for it,
// so the card says nothing instead of showing the grammar of a different word.
// In node this file exports the functions for the tests (scripts/oshb-align-test.mjs).
(function (root) {
  'use strict';
  function letters(s) {
    return String(s)
      .replace(/\{[^}]*\}/g, ' ') // section markers such as {פ} are not words
      .replace(/<[^>]*>/g, '')
      .normalize('NFD')
      .replace(/[^א-ת]/g, '');
  }
  function tokens(verseText) {
    return String(verseText)
      .replace(/\{[^}]*\}/g, ' ')
      .split(/\s+/)
      .filter(function (t) {
        return letters(t);
      });
  }
  // dataWords: ["consonants|lemma|morph", ...]; returns for every token the list of data words it covers, or null for the verse as a whole
  function align(verseText, dataWords) {
    var toks = tokens(verseText);
    var out = [];
    var di = 0;
    for (var i = 0; i < toks.length; i++) {
      var want = letters(toks[i]);
      var got = '';
      var group = [];
      while (di < dataWords.length && got.length < want.length) {
        var w = dataWords[di++];
        got += w.split('|')[0];
        group.push(w);
      }
      if (got !== want) return null;
      out.push(group);
    }
    return di === dataWords.length ? out : null;
  }
  // the data words behind one tap. rawIndex counts the pieces of the verse as the reader splits it on spaces, section markers included,
  // so it is turned into a count of real words first. null when the tapped piece is not a word or the verse does not line up
  function at(verseText, dataWords, rawIndex) {
    var raw = String(verseText).split(/\s+/).filter(Boolean);
    if (rawIndex < 0 || rawIndex >= raw.length) return null;
    function isWord(t) {
      return !!letters(t.replace(/\{[^}]*\}/g, ' '));
    }
    if (!isWord(raw[rawIndex])) return null;
    var n = 0;
    for (var i = 0; i < rawIndex; i++) if (isWord(raw[i])) n++;
    var groups = align(verseText, dataWords);
    return groups ? groups[n] || null : null;
  }
  // the library's book titles (Sefaria's) and the names of the data files
  var BOOKS = {
    Genesis: 'Gen',
    Exodus: 'Exod',
    Leviticus: 'Lev',
    Numbers: 'Num',
    Deuteronomy: 'Deut',
    Joshua: 'Josh',
    Judges: 'Judg',
    'I Samuel': '1Sam',
    'II Samuel': '2Sam',
    'I Kings': '1Kgs',
    'II Kings': '2Kgs',
    Isaiah: 'Isa',
    Jeremiah: 'Jer',
    Ezekiel: 'Ezek',
    Hosea: 'Hos',
    Joel: 'Joel',
    Amos: 'Amos',
    Obadiah: 'Obad',
    Jonah: 'Jonah',
    Micah: 'Mic',
    Nahum: 'Nah',
    Habakkuk: 'Hab',
    Zephaniah: 'Zeph',
    Haggai: 'Hag',
    Zechariah: 'Zech',
    Malachi: 'Mal',
    Psalms: 'Ps',
    Proverbs: 'Prov',
    Job: 'Job',
    'Song of Songs': 'Song',
    Ruth: 'Ruth',
    Lamentations: 'Lam',
    Ecclesiastes: 'Eccl',
    Esther: 'Esth',
    Daniel: 'Dan',
    Ezra: 'Ezra',
    Nehemiah: 'Neh',
    'I Chronicles': '1Chr',
    'II Chronicles': '2Chr',
  };
  var api = { align: align, at: at, tokens: tokens, letters: letters, BOOKS: BOOKS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_OSHB_ALIGN = api;
})(typeof window !== 'undefined' ? window : globalThis);
