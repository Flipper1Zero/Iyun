// shiur builder (tch-01): an ordered lesson of source, teacher note, question and activity blocks with time estimates, a teacher view and a student copy that never carries the teacher only parts, kept on this device (iyun.lessons.v1, in cloud.js LOCAL_PRIVATE), pure logic without the dom
(function (root) {
  'use strict';
  var KEY = 'iyun.lessons.v1',
    MAX_LESSONS = 40,
    MAX_BLOCKS = 60,
    TYPES = ['source', 'note', 'question', 'activity'],
    L = { title: 120, text: 4000, ref: 200, attribution: 300, answer: 2000, minutes: 240 };

  function str(v, n) {
    return typeof v === 'string' ? v.slice(0, n) : '';
  }
  function cleanBlock(b) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
    var type = TYPES.indexOf(b.type) >= 0 ? b.type : null;
    if (!type) return null;
    var m = Math.floor(Number(b.minutes));
    return {
      type: type,
      title: str(b.title, L.title),
      text: str(b.text, L.text),
      // a reference and a link to the reader, only for sources, the link must stay on this site
      ref: type === 'source' ? str(b.ref, L.ref) : '',
      url:
        type === 'source' && typeof b.url === 'string' && /^(gemara|book)\.html\?/.test(b.url)
          ? b.url.slice(0, 400)
          : '',
      attribution: type === 'source' ? str(b.attribution, L.attribution) : '',
      // the answer to a question, teacher only
      answer: type === 'question' ? str(b.answer, L.answer) : '',
      minutes: m >= 0 && m <= L.minutes ? m : 0,
    };
  }
  function clean(l) {
    if (!l || typeof l !== 'object' || Array.isArray(l)) return null;
    if (typeof l.id !== 'string' || !l.id || l.id.length > 40) return null;
    return {
      id: l.id,
      title: str(l.title, L.title),
      blocks: (Array.isArray(l.blocks) ? l.blocks : [])
        .map(cleanBlock)
        .filter(function (b) {
          return b && (b.text.trim() || b.title.trim() || b.ref.trim());
        })
        .slice(0, MAX_BLOCKS),
      at: Number.isFinite(Number(l.at)) ? Number(l.at) : 0,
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
  function save(storage, l, now) {
    var c = clean(l);
    if (!c || (!c.title.trim() && !c.blocks.length)) return null;
    c.at = now || Date.now();
    var existing = load(storage);
    if (existing.length >= MAX_LESSONS && !existing.some(function (x) { return x.id === c.id; })) return null;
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
  // puts back a lesson that was just deleted, in its old place and with its old date
  function restore(storage, l, index) {
    var c = clean(l),
      list = load(storage);
    if (!c) return false;
    if (list.some(function (x) { return x.id === c.id; })) return true;
    if (list.length >= MAX_LESSONS) return false;
    list.splice(Math.max(0, Math.min(index, list.length)), 0, c);
    storage.setItem(KEY, JSON.stringify(list));
    return true;
  }
  // a copy to reuse as a template, new id and a title that says it is a copy
  function duplicate(l, id) {
    var c = clean(l);
    if (!c) return null;
    c.id = id;
    c.title = ('Copy of ' + (c.title || 'lesson')).slice(0, L.title);
    return c;
  }
  // moves one block up or down, a move past either end changes nothing
  function move(blocks, i, dir) {
    var j = i + dir;
    if (i < 0 || i >= blocks.length || j < 0 || j >= blocks.length) return blocks.slice();
    var out = blocks.slice(),
      t = out[i];
    out[i] = out[j];
    out[j] = t;
    return out;
  }
  function totalMinutes(l) {
    return ((clean(l) || { blocks: [] }).blocks || []).reduce(function (n, b) {
      return n + b.minutes;
    }, 0);
  }
  // the student copy: sources and questions only, notes, answers and the time plan are left out, activities are shown without their notes
  function studentCopy(l) {
    var c = clean(l);
    if (!c) return null;
    return {
      title: c.title,
      blocks: c.blocks
        .filter(function (b) {
          return b.type !== 'note';
        })
        .map(function (b) {
          return {
            type: b.type,
            title: b.title,
            text: b.type === 'activity' ? b.title || b.text.split('\n')[0] : b.text,
            ref: b.ref,
            url: b.url,
            attribution: b.attribution,
          };
        }),
    };
  }
  function problems(l) {
    var c = clean(l),
      out = [];
    if (!c) return ['The lesson is not complete.'];
    if (!c.blocks.length) out.push('Add at least one block.');
    c.blocks.forEach(function (b, i) {
      if (b.type === 'source' && b.text.trim() && !b.attribution.trim())
        out.push('Block ' + (i + 1) + ' quotes text but names no source or edition.');
      if (b.type === 'source' && !b.text.trim() && !b.ref.trim())
        out.push('Block ' + (i + 1) + ' has no reference or text.');
    });
    return out;
  }
  function toText(l, teacher) {
    var c = clean(l),
      out = [];
    if (!c) return '';
    var view = teacher ? c : studentCopy(c);
    out.push(view.title || 'Lesson');
    if (teacher) out.push('Planned time: ' + totalMinutes(c) + ' minutes');
    view.blocks.forEach(function (b, i) {
      var head =
        i +
        1 +
        '. ' +
        (b.type === 'source'
          ? 'Source'
          : b.type === 'note'
            ? 'Teacher note'
            : b.type === 'question'
              ? 'Question'
              : 'Activity');
      if (teacher && b.minutes) head += ' (' + b.minutes + ' min)';
      out.push('', head + (b.title ? ': ' + b.title : ''));
      if (b.ref) out.push('Reference: ' + b.ref);
      if (b.text && b.text !== b.title) out.push(b.text);
      if (b.attribution) out.push('From: ' + b.attribution);
      if (teacher && b.answer) out.push('Answer: ' + b.answer);
    });
    return out.join('\n');
  }
  var api = {
    KEY: KEY,
    TYPES: TYPES,
    MAX_BLOCKS: MAX_BLOCKS,
    LIMITS: L,
    clean: clean,
    cleanBlock: cleanBlock,
    load: load,
    save: save,
    remove: remove,
    restore: restore,
    duplicate: duplicate,
    move: move,
    totalMinutes: totalMinutes,
    studentCopy: studentCopy,
    problems: problems,
    toText: toText,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_LESSON = api;
})(typeof window !== 'undefined' ? window : globalThis);
