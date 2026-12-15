// chiddush builder (lrn-06): the learner's own write up of a question, the answers considered and a new idea, kept on this device (iyun.chiddush.v1, in cloud.js LOCAL_PRIVATE), pure logic without the dom, it never writes Torah for the learner and never calls a model
(function (root) {
  'use strict';
  var KEY = 'iyun.chiddush.v1',
    MAX_ENTRIES = 200,
    MAX_ANSWERS = 8,
    LIMITS = {
      title: 120,
      place: 120,
      question: 2000,
      text: 2000,
      source: 200,
      idea: 4000,
      objection: 2000,
    };

  function str(v, n) {
    return typeof v === 'string' ? v.slice(0, n) : '';
  }
  function clean(e) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
    if (typeof e.id !== 'string' || !e.id || e.id.length > 40) return null;
    var answers = Array.isArray(e.answers) ? e.answers : [];
    return {
      id: e.id,
      title: str(e.title, LIMITS.title),
      place: str(e.place, LIMITS.place),
      url:
        typeof e.url === 'string' && /^(gemara|book)\.html\?/.test(e.url)
          ? e.url.slice(0, 400)
          : '',
      question: str(e.question, LIMITS.question),
      answers: answers
        .filter(function (a) {
          return a && typeof a === 'object';
        })
        .slice(0, MAX_ANSWERS)
        .map(function (a) {
          return { text: str(a.text, LIMITS.text), source: str(a.source, LIMITS.source) };
        }),
      idea: str(e.idea, LIMITS.idea),
      objection: str(e.objection, LIMITS.objection),
      status: e.status === 'ready' ? 'ready' : 'draft',
      at: Number.isFinite(Number(e.at)) ? Number(e.at) : 0,
    };
  }
  function load(storage) {
    var list;
    try {
      list = JSON.parse(storage.getItem(KEY) || '[]');
    } catch (e) {
      list = [];
    }
    if (!Array.isArray(list)) return [];
    return list.map(clean).filter(Boolean);
  }
  // saves one entry, replaces the one with the same id, newest first, returns the stored entry or null when it is not usable
  function save(storage, entry, now) {
    var c = clean(entry);
    if (!c) return null;
    if (!c.title.trim() && !c.question.trim() && !c.idea.trim()) return null;
    c.at = now || Date.now();
    var existing = load(storage);
    if (existing.length >= MAX_ENTRIES && !existing.some(function (x) { return x.id === c.id; })) return null;
    var list = existing.filter(function (x) {
      return x.id !== c.id;
    });
    list.unshift(c);
    storage.setItem(KEY, JSON.stringify(list));
    return c;
  }
  function remove(storage, id) {
    storage.setItem(
      KEY,
      JSON.stringify(
        load(storage).filter(function (x) {
          return x.id !== id;
        })
      )
    );
  }
  // plain text for copying or downloading, empty parts are left out
  function toText(e) {
    var c = clean(e),
      out = [];
    if (!c) return '';
    out.push(c.title || 'Untitled');
    if (c.place) out.push('Where: ' + c.place);
    if (c.question) out.push('', 'The question', c.question);
    if (
      c.answers.some(function (a) {
        return a.text || a.source;
      })
    ) {
      out.push('', 'Answers considered');
      c.answers.forEach(function (a, i) {
        if (a.text || a.source)
          out.push(i + 1 + '. ' + a.text + (a.source ? ' (' + a.source + ')' : ''));
      });
    }
    if (c.idea) out.push('', 'My own idea', c.idea);
    if (c.objection) out.push('', 'What could be said against it', c.objection);
    out.push('', 'Written by the learner. Not checked by a teacher.');
    return out.join('\n');
  }
  // Use note blocks, never quote or certify the learner's own writing as Torah text.
  function toSheetNotes(e) {
    var c = clean(e);
    if (!c || (!c.title.trim() && !c.question.trim() && !c.idea.trim())) return [];
    var text = toText(c), blocks = [], part = '';
    for (var ch of text) {
      if (part.length + ch.length > 4000) { blocks.push(part); part = ''; }
      part += ch;
    }
    if (part) blocks.push(part);
    return blocks;
  }
  var api = {
    KEY: KEY,
    MAX_ANSWERS: MAX_ANSWERS,
    LIMITS: LIMITS,
    clean: clean,
    load: load,
    save: save,
    remove: remove,
    toText: toText,
    toSheetNotes: toSheetNotes,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_CHIDDUSH = api;
})(typeof window !== 'undefined' ? window : globalThis);
