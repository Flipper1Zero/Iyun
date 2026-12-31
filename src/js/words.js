// 'my words' list: words the learner writes down with a meaning of their own (or saves from a dictionary entry, where a build has a dictionary), kept in this browser only (iyun.words.v1, left out of the account sync by cloud.js), a beginner's notebook of the words that keep coming back, each item is the form that was met, its headword, the start of the definition and the learner's own meaning (gloss), so the list still reads without the dictionary being loaded, in node this file exports the functions for the tests
(function (root) {
  'use strict';
  var KEY = 'iyun.words.v1',
    MAX = 500;
  function valid(w) {
    return (
      !!w &&
      typeof w === 'object' &&
      typeof w.id === 'string' &&
      typeof w.head === 'string' &&
      w.head &&
      typeof w.form === 'string'
    );
  }
  // where the word was met: only a page address on this site and a short label, so a saved word can take the reader back
  function cleanSource(src) {
    if (!src || typeof src !== 'object') return null;
    var url = String(src.url || '');
    if (url && !/^[a-z0-9_.\-]+\.html(\?[^#\s]*)?(#[^\s]*)?$/i.test(url)) url = '';
    var label = String(src.label || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return url || label ? { url: url, label: label } : null;
  }
  // a short stable id for one dictionary meaning, so the same meaning saved twice is one word
  function senseId(def) {
    var h = 5381,
      t = String(def || '');
    for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  // find words by what was typed (form, headword, either wording of the meaning, the note) and by filters: { q, exact: true|false, note: true|false }
  function search(items, opts) {
    opts = opts || {};
    var q = String(opts.q || '').trim().toLowerCase();
    return items.filter(function (w) {
      if (opts.exact === true && (w.exact === false || !w.def)) return false; // a word the learner wrote is not a dictionary entry
      if (opts.exact === false && w.exact !== false) return false;
      if (opts.note === true && !w.note) return false;
      if (!q) return true;
      return [w.form, w.head, w.def, w.gloss, w.note].some(function (v) {
        return String(v || '').toLowerCase().indexOf(q) >= 0;
      });
    });
  }
  function store(storage) {
    storage = storage || root.localStorage;
    function list() {
      try {
        var v = JSON.parse(storage.getItem(KEY));
        // saved data is not trusted: the source address is checked again on every read, so an edited or old record can never put an outside link on the page
        return Array.isArray(v) ? v.filter(valid).map(function (w) { if (w.source) w.source = cleanSource(w.source); return w; }) : [];
      } catch (e) {
        return [];
      }
    }
    function write(items) {
      try {
        storage.setItem(KEY, JSON.stringify(items.slice(-MAX)));
        return true;
      } catch (e) {
        return false;
      }
    }
    function changed() {
      if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function')
        root.dispatchEvent(new root.CustomEvent('iyun:words'));
    }
    return {
      list: list,
      // false when it is already there (the same headword and the same tapped form), or there is nothing to save
      add: function (item, now) {
        var head = String((item && item.head) || '')
            .trim()
            .slice(0, 80),
          form = String((item && item.form) || '')
            .trim()
            .slice(0, 80),
          def = String((item && item.def) || '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 300),
          gloss = String((item && item.gloss) || '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 300);
        if (!head) return false;
        // the chosen meaning: the learner picks one dictionary entry, nothing is chosen for them; two meanings of the same spelling are two words
        var sense = String((item && item.sense) || '').slice(0, 40),
          items = list();
        if (
          items.some(function (w) {
            return w.head === head && w.form === form && (w.sense || '') === sense;
          })
        )
          return false;
        var at = now || Date.now(),
          word = {
            id: at.toString(36) + Math.floor(Math.random() * 1e6).toString(36),
            form: form,
            head: head,
            def: def,
            at: at,
            sense: sense,
            exact: !(item && item.exact === false),
            source: cleanSource(item && item.source),
            note: String((item && item.note) || '').slice(0, 500),
          };
        if (gloss) word.gloss = gloss;
        items.push(word);
        var ok = write(items);
        if (ok) changed();
        return ok;
      },
      has: function (head, form, sense) {
        return list().some(function (w) {
          return w.head === String(head || '').trim() && w.form === String(form || '').trim() && (sense == null || (w.sense || '') === String(sense));
        });
      },
      // the learner's own edits: a note and their own wording of the meaning, the dictionary text (def) is never changed, so it can always be shown beside theirs
      update: function (id, patch) {
        var items = list(),
          hit = items.filter(function (w) {
            return w.id === id;
          })[0];
        if (!hit || !patch) return false;
        if ('note' in patch) hit.note = String(patch.note || '').slice(0, 500);
        if ('gloss' in patch) hit.gloss = String(patch.gloss || '').replace(/\s+/g, ' ').trim().slice(0, 300);
        if (!write(items)) return false;
        changed();
        return true;
      },
      remove: function (id) {
        var items = list(),
          next = items.filter(function (w) {
            return w.id !== id;
          });
        if (next.length === items.length) return false;
        if (!write(next)) return false;
        changed();
        return true;
      },
    };
  }
  // a word or a short phrase picked on a page, saved as it stands there: the meaning is left for the learner to write. Null when the text is not a few hebrew words
  var PHRASE = 4;
  function picked(text) {
    var words = String(text || '')
      .replace(/[\u0591-\u05AF\u05BD\u05C0\u05C3]/g, '')
      .split(/[\s\u05BE]+/)
      .map(function (w) {
        return w.replace(/^[^\u05D0-\u05EA]+|[^\u05B0-\u05C7\u05D0-\u05EA'"\u05F3\u05F4]+$/g, '');
      })
      .filter(Boolean);
    return words.length && words.length <= PHRASE ? words.join(' ') : null;
  }
  // saves it and answers with what to tell the reader
  function savePicked(s, text, source) {
    var word = picked(text);
    if (!word) return 'Select one to ' + PHRASE + ' Hebrew words to save.';
    if (
      s.list().some(function (w) {
        return w.form === word;
      })
    )
      return 'Already in your words. They are in Word Lab.';
    if (s.list().length >= MAX) return 'Your word list is full (' + MAX + ' words). Remove one in Word Lab first.';
    return s.add({ head: word, form: word, source: source })
      ? 'Saved to your words. Write its meaning in Word Lab.'
      : 'Could not save. Browser storage is full or blocked.';
  }
  // a csv a spreadsheet can open: a leading quote on cells that start with = + - or @ so nothing runs as a formula
  function savedDate(at) {
    if (at == null || at === '') return '';
    var date = new Date(at);
    return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : '';
  }
  function csv(items) {
    var cell = function (v) {
      var t = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    return ['Word as seen', 'Headword', 'Dictionary meaning', 'My meaning', 'Note', 'Where I met it', 'Exact entry', 'Saved']
      .map(cell)
      .join(',')
      .concat(
        items
          .map(function (w) {
            return (
              '\r\n' +
              [w.form, w.head, w.def, w.gloss || '', w.note || '', (w.source && w.source.label) || '', w.exact === false ? 'closest match' : !w.def ? '' : 'exact', savedDate(w.at)].map(cell).join(',')
            );
          })
          .join('')
      );
  }
  // group only the learner's input, keep the original offsets for jumping back to the exact occurrence
  function passage(text, saved, normalize, roots) {
    if (typeof text !== 'string' || text.length > 6000) return null;
    var terms = new Map(), index = new Map();
    function add(key, entry) {
      if (!key) return;
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(entry);
    }
    saved.forEach(function (entry) {
      [entry.form, entry.head].forEach(function (form) {
        if (typeof form === 'string' && !/[a-z0-9]/i.test(form)) add(normalize(form), entry);
      });
    });
    var matches = Array.from(text.matchAll(/[א-תיִ-ﭏ][א-תיִ-ﭏ֑-ֽֿׁׂׄ-ׇ"'׳״‘’“”]*/gu));
    matches.forEach(function (start, i) {
      var key = '';
      for (var n = i; n < Math.min(i + PHRASE, matches.length); n++) {
        var part = matches[n], last = matches[n - 1];
        if (n > i && !/^[ \t־]+$/.test(text.slice(last.index + last[0].length, part.index))) break;
        var token = normalize(part[0]);
        if (!token) break;
        key += (key ? ' ' : '') + token;
        if (n !== i && !index.has(key)) continue;
        var end = part.index + part[0].length;
        var form = text.slice(start.index, end);
        var marked = /["'׳״‘’“”]/.test(form);
        var id = (marked ? 'marked:' : 'plain:') + key;
        if (!terms.has(id)) {
          var direct = Array.from(index.get(key) || []);
          var guesses = new Set();
          if (!direct.length && !marked && n === i && token.length <= 32 && roots) {
            roots.candidates(token).forEach(function (candidate) {
              if (index.has(candidate)) index.get(candidate).forEach(function (entry) {
                guesses.add(entry);
              });
            });
          }
          terms.set(id, {
            key: key, form: form, marked: marked, direct: direct,
            guesses: Array.from(guesses), locations: [],
          });
        }
        terms.get(id).locations.push([start.index, end]);
      }
    });
    return Array.from(terms.values()).sort(function (a, b) {
      return b.locations.length - a.locations.length || a.locations[0][0] - b.locations[0][0];
    });
  }
  var api = { passage: passage, KEY: KEY, MAX: MAX, store: store, csv: csv, search: search, senseId: senseId, picked: picked, savePicked: savePicked };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    var shared;
    try {
      shared = store(root.localStorage);
    } catch (e) {
      shared = store({
        getItem: function () {
          return null;
        },
        setItem: function () {
          throw new Error('no storage');
        },
      });
    }
    root.IYUN_WORDS = {
      passage: passage,
      list: shared.list,
      add: shared.add,
      has: shared.has,
      update: shared.update,
      remove: shared.remove,
      search: search,
      senseId: senseId,
      picked: picked,
      savePicked: function (text, source) {
        return savePicked(shared, text, source);
      },
      csv: csv,
      KEY: KEY,
      MAX: MAX,
      store: store,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
