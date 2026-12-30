// rdr-03 / appendix i: display layers over the canonical text (nikud edition, punctuation, abbreviation help), nothing here ever changes the canonical words, every function takes the canonical word and a layer record and returns what to draw, layers are keyed by the reader's word key (m3, g12) plus a short hash of the word's letters, so a layer made for an older text can never attach to a different word, and notes, dictionary choices and markup (all keyed by the same word key) are untouched by any toggle, works in the browser (window.IYUN_LAYERS) and in node (require)
(function (root) {
  'use strict';
  var HEB = /[א-ת]/g;
  function letters(w) {
    return (String(w || '').match(HEB) || []).join('');
  }
  // spelling differences between full (maleh) and defective (haser) writing are not errors: yod and vav are ignored when comparing
  function loose(s) {
    return s.replace(/[וי]/g, '');
  }
  function hash4(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
    return h.toString(16).padStart(8, '0').slice(0, 4);
  }
  // the key alone could point at a different word after an edit, so the anchor adds a hash of the letters, b/c a layer must never attach to a word it was not made for
  function anchorOf(key, word) {
    return key + '~' + hash4(letters(word));
  }
  // a vocalized word may stand in for the canonical word only if it has the same letters (modulo spelling variants)
  function compatible(orig, voc) {
    var a = loose(letters(orig)),
      b = loose(letters(voc));
    return !!a && a === b;
  }
  var ENDS = /[.:?!]/,
    COMMAS = /[,;]/,
    QUOTE = '״';
  // layer daf record: { key: { v: 'vocalized word', h: 'abcd' } } for nikud, { key: { p: 'pre marks', s: 'post marks', h } } for punctuation
  function nikudFor(entry, word) {
    if (!entry || typeof entry !== 'object' || typeof entry.v !== 'string') return null;
    if (entry.h !== hash4(letters(word))) return null; // the canonical word is not the one this was made for
    return compatible(word, entry.v) ? entry.v : null;
  }
  // keeps only the mark kinds that are switched on: { commas, ends, quotes }, each independent
  function filterMarks(str, t) {
    t = t || {};
    var out = '',
      s = String(str || '');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (
        (c === QUOTE && t.quotes !== false) ||
        (COMMAS.test(c) && t.commas !== false) ||
        (ENDS.test(c) && t.ends !== false)
      )
        out += c;
    }
    return out;
  }
  function punctFor(entry, word, toggles) {
    var t = toggles || {};
    if (!entry || typeof entry !== 'object' || entry.h !== hash4(letters(word)))
      return { pre: '', post: '' };
    return { pre: filterMarks(entry.p, t), post: filterMarks(entry.s, t) };
  }
  // what to draw for one word, state: { nikud: bool (layer chosen), nikudDaf, punctDaf, toggles }, status tells the reader what happened so a mismatch is shown, not hidden
  function renderWord(word, key, state) {
    var text = word,
      nikud = 'none';
    if (state.nikud && state.nikudDaf) {
      var v = nikudFor(state.nikudDaf[key], word);
      if (v) {
        text = v;
        nikud = 'applied';
      } else nikud = state.nikudDaf[key] ? 'mismatch' : 'missing';
    }
    var p = state.punctDaf
      ? punctFor(state.punctDaf[key], word, state.toggles)
      : { pre: '', post: '' };
    return { text: p.pre + text + p.post, nikud: nikud, anchor: anchorOf(key, word) };
  }
  // after the canonical text changes, find where each old word went, status: same | moved | lost, position first, then the nearest identical word within a window, never guesses
  function reanchor(oldWords, newWords, window_) {
    var win = window_ || 8,
      out = [],
      used = {};
    var nh = newWords.map(function (w) {
      return hash4(letters(w));
    });
    oldWords.forEach(function (w, i) {
      var h = hash4(letters(w));
      if (i < newWords.length && nh[i] === h && !used[i]) {
        used[i] = 1;
        out.push({ from: i, to: i, status: 'same' });
        return;
      }
      for (var d = 1; d <= win; d++) {
        var c = [i - d, i + d];
        for (var k = 0; k < 2; k++) {
          var j = c[k];
          if (j >= 0 && j < newWords.length && nh[j] === h && !used[j]) {
            used[j] = 1;
            out.push({ from: i, to: j, status: 'moved' });
            return;
          }
        }
      }
      out.push({ from: i, to: null, status: 'lost' });
    });
    return out;
  }
  // attribution that must travel with copied or shared vocalized text
  function attribution(meta) {
    if (!meta || !meta.name) return '';
    return (
      'Vocalization: ' +
      meta.name +
      (meta.license ? ' (' + meta.license + ')' : '') +
      (meta.attribution ? '. ' + meta.attribution : '') +
      (meta.url ? ' ' + meta.url : '')
    );
  }
  // abbreviation help: shown on hover, never replaces the word, a small hand-made list (not copied from any edition), only exact, unambiguous forms
  var ABBREVIATIONS = {
    'א"ל': 'אמר ליה',
    'א"ר': 'אמר רבי',
    'ת"ר': 'תנו רבנן',
    'ע"י': 'על ידי',
    'ק"ש': 'קריאת שמע',
    'הקב"ה': 'הקדוש ברוך הוא',
    'ר"ת': 'רבינו תם',
    'ע"ז': 'עבודה זרה',
    'ב"ה': 'בית הלל',
    'ב"ש': 'בית שמאי',
    'ה"ג': 'הכי גרסינן',
    'ה"ק': 'הכי קאמר',
    'ה"מ': 'הני מילי',
    'מ"ט': 'מאי טעמא',
    'ת"ש': 'תא שמע',
    'כ"ש': 'כל שכן',
    'ק"ו': 'קל וחומר',
    'ע"כ': 'עד כאן',
    "וכו'": 'וכולי',
    "ר'": 'רבי',
    "ור'": 'ורבי',
    "דר'": 'דרבי',
    "כר'": 'כרבי',
    "לר'": 'לרבי',
    "ולר'": 'ולרבי',
    "מתני'": 'מתניתין',
    'ת"ל': 'תלמוד לומר',
    'קמ"ל': 'קא משמע לן',
    "וגו'": 'וגומר',
    "אפי'": 'אפילו',
    "ואפי'": 'ואפילו',
    "דאפי'": 'דאפילו',
    'אע"פ': 'אף על פי',
    'ואע"פ': 'ואף על פי',
    'אע"ג': 'אף על גב',
    'ואע"ג': 'ואף על גב',
    'דאע"ג': 'דאף על גב',
    'ואח"כ': 'ואחר כך',
    'אא"כ': 'אלא אם כן',
    'וחכ"א': 'וחכמים אומרים',
    "שנא'": 'שנאמר',
    'וא"ר': 'ואמר רבי',
    'דא"ר': 'דאמר רבי',
    'וא"ל': 'ואמר ליה',
    'דא"ל': 'דאמר ליה',
    'דת"ר': 'דתנו רבנן',
    'רשב"ג': 'רבן שמעון בן גמליאל',
    'כרשב"ג': 'כרבן שמעון בן גמליאל',
    'רשב"ל': 'רבי שמעון בן לקיש',
    'ריב"ל': 'רבי יהושע בן לוי',
    'דריב"ל': 'דרבי יהושע בן לוי',
    'רה"ר': 'רשות הרבים',
    'ברה"ר': 'ברשות הרבים',
    'לרה"ר': 'לרשות הרבים',
    'ברה"י': 'ברשות היחיד',
    'דכ"ע': 'דכולי עלמא',
    'בד"א': 'במה דברים אמורים',
    'סד"א': 'סלקא דעתך אמינא',
    'וכ"ת': 'וכי תימא',
    'יוה"כ': 'יום הכפורים',
    'ביוה"כ': 'ביום הכפורים',
    'ביו"ט': 'ביום טוב',
    'רבש"ע': 'רבונו של עולם',
    'בעה"ב': 'בעל הבית',
    'וכ"ש': 'וכל שכן',
    'ת"ק': 'תנא קמא',
  };
  function expandAbbreviation(word) {
    var w = String(word || '')
      .replace(/[֑-ׇ]/g, '')
      .replace(/[׳'’]/g, "'")
      .replace(/[״"”]/g, '"')
      .replace(/^[(\[]+|[,.:;?!)\]]+$/g, '');
    return Object.prototype.hasOwnProperty.call(ABBREVIATIONS, w) ? ABBREVIATIONS[w] : null;
  }
  // display preferences live on this device only (iyun.layers.v1): { nikud, commas, ends, quotes, abbreviations }
  var KEY = 'iyun.layers.v1',
    DEFAULTS = { nikud: false, commas: true, ends: true, quotes: true, abbreviations: false };
  function loadPrefs(store) {
    try {
      var d = JSON.parse((store || root.localStorage).getItem(KEY) || '{}'),
        out = {};
      Object.keys(DEFAULTS).forEach(function (k) {
        out[k] = typeof d[k] === 'boolean' ? d[k] : DEFAULTS[k];
      });
      return out;
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }
  function savePrefs(p, store) {
    try {
      (store || root.localStorage).setItem(KEY, JSON.stringify(p));
    } catch (e) {}
  }
  // a surviving word key can point at different text after a correction, accept a move only on a unique whole-word match
  function locateNote(note, rows) {
    if (!note || typeof note.quote !== 'string' || !note.quote.trim()) return null;
    var wanted = note.quote.trim().split(/\s+/).map(letters);
    if (wanted.some(function (s) { return !s; }) || wanted.length > rows.length) return null;
    function fits(key, previous) {
      return !/^[mg]\d+$/.test(previous) || key.charAt(0) === previous.charAt(0);
    }
    var match = null, count = 0;
    for (var i = 0; i <= rows.length - wanted.length; i++) {
      var end = i + wanted.length - 1;
      if (!fits(rows[i].key, note.start) || !fits(rows[end].key, note.end)) continue;
      if (!wanted.every(function (word, j) { return word === rows[i + j].word; })) continue;
      if (note.start === rows[i].key && note.end === rows[end].key) return [i, end];
      match = [i, end];
      count++;
    }
    return count === 1 ? match : null;
  }
  var api = {
    locateNote: locateNote,
    letters: letters,
    loose: loose,
    hash4: hash4,
    anchorOf: anchorOf,
    compatible: compatible,
    nikudFor: nikudFor,
    filterMarks: filterMarks,
    punctFor: punctFor,
    renderWord: renderWord,
    reanchor: reanchor,
    attribution: attribution,
    expandAbbreviation: expandAbbreviation,
    ABBREVIATIONS: ABBREVIATIONS,
    loadPrefs: loadPrefs,
    savePrefs: savePrefs,
    DEFAULTS: DEFAULTS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_LAYERS = api;
})(typeof window !== 'undefined' ? window : globalThis);
