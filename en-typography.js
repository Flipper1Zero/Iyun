// splits an english translation into a short literal part (bold) and the explanation after it
// rashi + tosafot in the open library are usually "Opening words - explanation" or "OPENING WORDS - explanation"
// only splits on a clear marker like that, b/c a dash in the middle of a normal sentence shouldnt bold half of it
// if its not clear the text stays one plain line
(function (root) {
  'use strict';
  var MAX_LITERAL = 70; // longer than this is a sentence, not a quoted opening
  var MAX_WORDS = 10;
  var LABELS = /^(MISHNA|MISHNAH|GEMARA|GEMORA)$/;
  var CARRIES_ON =
    /^(and|but|or|nor|so|yet|because|since|although|though|while|whereas|which|who|whom|whose)\b/;
  function plain(text) {
    return { literal: '', rest: text };
  }
  // opts.kind is 'commentary' for rashi + tosafot
  // gemara translations only split on an ALL CAPS opening (their dashes are almost always mid sentence)
  function splitEnDisplay(en, opts) {
    if (!en) return { literal: '', rest: '' };
    var text = String(en).trim();
    var kind = (opts && opts.kind) || 'gemara';
    var m = /^(.+?)\s*[-\u2013\u2014]\s+(.+)$/s.exec(text);
    if (!m) return plain(text);
    var lead = m[1].trim(),
      rest = m[2].trim();
    if (lead.length > MAX_LITERAL || lead.split(/\s+/).length > MAX_WORDS) return plain(text);
    if (rest.split(/\s+/).length < 2) return plain(text);
    // a full stop, ? or ; means the lead is already a sentence
    if (/[.;:?!]/.test(lead.replace(/\b(R|p|ie|i\.e|e\.g)\./gi, ''))) return plain(text);
    var letters = lead.replace(/[^A-Za-z]/g, '');
    var allCaps = letters.length >= 3 && letters === letters.toUpperCase();
    if (allCaps && !LABELS.test(lead)) return { literal: lead, rest: rest };
    // mixed case leads only count for commentary, and only w/ a spaced dash ("Fats - of all...")
    // if whats after the dash keeps the same sentence going ("He said it - and he was right") the dash is just punctuation, so nothing gets bolded
    if (CARRIES_ON.test(rest)) return plain(text);
    if (kind === 'commentary' && /\s[-\u2013\u2014]\s/.test(text.slice(0, lead.length + 4)))
      return { literal: lead, rest: rest };
    return plain(text);
  }
  root.IYUN_EN_TYPO = { splitEnDisplay: splitEnDisplay };
})(typeof window !== 'undefined' ? window : globalThis);
