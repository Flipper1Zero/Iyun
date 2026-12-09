// A starter glossary of the words and phrases that come back on almost every page of the Gemara, for beginners. Short plain glosses, not a
// dictionary: what a word does depends on where it stands, so the page says to check with a teacher. Each entry: the Hebrew or Aramaic,
// how it is said, and what it means. The dictionary card shows a one-line version above the Jastrow entry when the word tapped is one of these.
// In node this file exports the functions for the tests (scripts/glossary-test.mjs).
(function (root) {
  'use strict';
  var ENTRIES = [
    // asking and answering
    { g: 'Asking and answering', he: 'מאי', say: 'mai', en: 'what? (also: what is it?)' },
    { g: 'Asking and answering', he: 'מאי טעמא', say: 'mai ta’ama', en: 'what is the reason?' },
    {
      g: 'Asking and answering',
      he: 'מנלן',
      say: 'minalan',
      en: 'from where do we know this? (what is its source?)',
    },
    {
      g: 'Asking and answering',
      he: 'היכי דמי',
      say: 'heikhi dami',
      en: 'what is the case? (in what situation does this apply?)',
    },
    {
      g: 'Asking and answering',
      he: 'מהו',
      say: 'mahu',
      en: 'what is the law? (a question about a ruling)',
    },
    {
      g: 'Asking and answering',
      he: 'מאי קמשמע לן',
      say: 'mai kamashma lan',
      en: 'what does this teach us? (what is new in it?)',
    },
    {
      g: 'Asking and answering',
      he: 'איבעיא להו',
      say: 'ibaya lehu',
      en: 'a question was asked by the scholars',
    },
    { g: 'Asking and answering', he: 'בעא מיניה', say: 'ba’a mineih', en: 'he asked him' },
    {
      g: 'Asking and answering',
      he: 'תיקו',
      say: 'teiku',
      en: 'let it stand (the question is left unanswered)',
    },
    // sources and proofs
    { g: 'Sources and proofs', he: 'תנן', say: 'tanan', en: 'we learned (in the Mishnah)' },
    {
      g: 'Sources and proofs',
      he: 'מתניתין',
      say: 'matnitin',
      en: 'our Mishnah (the Mishnah being discussed)',
    },
    {
      g: 'Sources and proofs',
      he: 'תניא',
      say: 'tanya',
      en: 'it was taught (in a baraita, a teaching from the time of the Mishnah that is not in it)',
    },
    {
      g: 'Sources and proofs',
      he: 'תנו רבנן',
      say: 'tanu rabanan',
      en: 'our rabbis taught (introduces a baraita)',
    },
    {
      g: 'Sources and proofs',
      he: 'דתניא',
      say: 'detanya',
      en: 'as it was taught (for it was taught)',
    },
    {
      g: 'Sources and proofs',
      he: 'ת״ש',
      say: 'ta shema',
      en: 'come and hear (a proof is brought)',
    },
    { g: 'Sources and proofs', he: 'מיתיבי', say: 'meitivei', en: 'they raised an objection' },
    {
      g: 'Sources and proofs',
      he: 'תיובתא',
      say: 'teyuvta',
      en: 'a refutation (the view is refuted)',
    },
    {
      g: 'Sources and proofs',
      he: 'קשיא',
      say: 'kashya',
      en: 'it is difficult (a question or contradiction)',
    },
    { g: 'Sources and proofs', he: 'שמע מינה', say: 'shema mina', en: 'learn from this' },
    { g: 'Sources and proofs', he: 'אלמא', say: 'alma', en: 'so, it follows that' },
    { g: 'Sources and proofs', he: 'פשיטא', say: 'pshita', en: 'it is obvious' },
    // linking words
    { g: 'Linking words', he: 'היינו', say: 'hainu', en: 'this is the same as (this is just ...)' },
    { g: 'Linking words', he: 'הכא', say: 'hakha', en: 'here' },
    { g: 'Linking words', he: 'התם', say: 'hatam', en: 'there (in the other place)' },
    { g: 'Linking words', he: 'אימא', say: 'ima', en: 'say, suppose (let us say that ...)' },
    { g: 'Linking words', he: 'איכא', say: 'ika', en: 'there is' },
    { g: 'Linking words', he: 'ליכא', say: 'leika', en: 'there is not' },
    { g: 'Linking words', he: 'אלא', say: 'ela', en: 'but, rather' },
    { g: 'Linking words', he: 'דילמא', say: 'dilma', en: 'perhaps' },
    { g: 'Linking words', he: 'אי הכי', say: 'i hakhi', en: 'if so (if that is the case)' },
    { g: 'Linking words', he: 'אי נמי', say: 'i nami', en: 'or else (another possibility)' },
    {
      g: 'Linking words',
      he: 'בשלמא',
      say: 'bishlama',
      en: 'it is well (that makes sense), often followed by a case where it does not',
    },
    { g: 'Linking words', he: 'קסבר', say: 'kasavar', en: 'he holds the opinion that' },
    // the law
    { g: 'The law', he: 'דאורייתא', say: 'de’oraita', en: 'from the Torah (a biblical law)' },
    { g: 'The law', he: 'דרבנן', say: 'derabanan', en: 'from the rabbis (a rabbinic law)' },
  ];
  // the same folding the dictionary does: no niqqud, no punctuation, final letters become the regular ones
  function key(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[֑-ׇ]/g, '')
      .replace(/[^א-ת ]/g, '')
      .replace(/ך/g, 'כ')
      .replace(/ם/g, 'מ')
      .replace(/ן/g, 'נ')
      .replace(/ף/g, 'פ')
      .replace(/ץ/g, 'צ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  var BY_KEY = {};
  ENTRIES.forEach(function (e) {
    e.key = key(e.he);
    BY_KEY[e.key] = e;
  });
  // the entry for a word that was tapped: the word itself, or the word with one of the letters that attach in front (and, that, the) taken off
  function find(word) {
    var k = key(word);
    if (!k || k.indexOf(' ') >= 0) return null;
    if (BY_KEY[k]) return BY_KEY[k];
    if (
      k.length > 2 &&
      'ודה'.indexOf(k[0]) >= 0 &&
      BY_KEY[k.slice(1)] &&
      BY_KEY[k.slice(1)].key.indexOf(' ') < 0
    )
      return BY_KEY[k.slice(1)];
    return null;
  }
  var api = { ENTRIES: ENTRIES, key: key, find: find };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_GLOSSARY = api;
})(typeof window !== 'undefined' ? window : globalThis);
