// worksheet and test builder (tch-02): the teacher or learner writes the questions and the answer key, the page lays them out to print, nothing is generated and nothing is copied from a text, kept on this device (iyun.worksheets.v1, in cloud.js LOCAL_PRIVATE), pure logic without the dom
(function (root) {
  'use strict';
  var KEY = 'iyun.worksheets.v1',
    MAX_SHEETS = 40,
    MAX_Q = 60,
    MAX_OPTIONS = 5,
    TYPES = ['open', 'choice', 'blank'],
    L = { title: 120, intro: 1000, text: 1000, option: 200, answer: 1000, source: 200 };

  function str(v, n) {
    return typeof v === 'string' ? v.slice(0, n) : '';
  }
  function cleanQuestion(q) {
    if (!q || typeof q !== 'object' || Array.isArray(q)) return null;
    var type = TYPES.indexOf(q.type) >= 0 ? q.type : 'open',
      out = {
        type: type,
        text: str(q.text, L.text),
        answer: str(q.answer, L.answer),
        source: str(q.source, L.source),
      };
    if (type === 'choice') {
      var opts = [], c = Number(q.correct), correct = -1;
      (Array.isArray(q.options) ? q.options : []).forEach(function (o, i) {
        if (typeof o !== 'string' || !o.trim() || opts.length >= MAX_OPTIONS) return;
        if (q.correct != null && q.correct !== '' && Number.isInteger(c) && i === c) correct = opts.length;
        opts.push(o.slice(0, L.option));
      });
      out.options = opts;
      out.correct = correct;
    }
    // lines to leave for a written answer, only used for open questions
    if (type === 'open') {
      var lines = Math.floor(Number(q.lines));
      out.lines = lines >= 1 && lines <= 12 ? lines : 3;
    }
    return out;
  }
  function clean(w) {
    if (!w || typeof w !== 'object' || Array.isArray(w)) return null;
    if (typeof w.id !== 'string' || !w.id || w.id.length > 40) return null;
    return {
      id: w.id,
      title: str(w.title, L.title),
      intro: str(w.intro, L.intro),
      questions: (Array.isArray(w.questions) ? w.questions : [])
        .map(cleanQuestion)
        .filter(function (q) {
          return q && q.text.trim();
        })
        .slice(0, MAX_Q),
      at: Number.isFinite(Number(w.at)) ? Number(w.at) : 0,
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
  function save(storage, w, now) {
    var c = clean(w);
    if (!c || (!c.title.trim() && !c.questions.length)) return null;
    c.at = now || Date.now();
    var existing = load(storage);
    if (existing.length >= MAX_SHEETS && !existing.some(function (x) { return x.id === c.id; })) return null;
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
  // questions made from the learner's own cards, the front is the question and the back is the answer
  function fromCards(cards, n) {
    return (cards || [])
      .filter(function (c) {
        return (
          c &&
          typeof c.front === 'string' &&
          typeof c.back === 'string' &&
          c.front.trim() &&
          c.back.trim()
        );
      })
      .slice(0, Math.max(0, Math.min(MAX_Q, n || 10)))
      .map(function (c) {
        return cleanQuestion({
          type: 'open',
          text: c.front,
          answer: c.back,
          source: c.source && c.source.label ? c.source.label : '',
        });
      });
  }
  function letter(i) {
    return String.fromCharCode(65 + i);
  }
  // the answer for one question as a line of text for the key
  function answerLine(q) {
    if (q.type === 'choice')
      return q.correct >= 0 ? letter(q.correct) + '. ' + q.options[q.correct] : 'No answer chosen';
    return q.answer.trim() || 'No answer written';
  }
  // problems the teacher should fix before printing, a choice question needs two options and a marked answer
  function problems(w) {
    var c = clean(w),
      out = [];
    if (!c) return ['The worksheet is not complete.'];
    if (!c.questions.length) out.push('Add at least one question.');
    c.questions.forEach(function (q, i) {
      if (q.type === 'choice') {
        if (q.options.length < 2) out.push('Question ' + (i + 1) + ' needs at least two options.');
        else if (q.correct < 0) out.push('Question ' + (i + 1) + ' has no correct option marked.');
      }
      if (q.type === 'blank' && !q.text.includes('___'))
        out.push('Question ' + (i + 1) + ' needs ___ where the blank goes.');
    });
    return out;
  }
  function toText(w, withKey) {
    var c = clean(w),
      out = [];
    if (!c) return '';
    out.push(c.title || 'Worksheet', 'Name: ______________   Date: ____________');
    if (c.intro) out.push('', c.intro);
    c.questions.forEach(function (q, i) {
      out.push('', i + 1 + '. ' + q.text + (q.source ? ' (' + q.source + ')' : ''));
      if (q.type === 'choice')
        q.options.forEach(function (o, j) {
          out.push('   ' + letter(j) + '. ' + o);
        });
    });
    if (withKey) {
      out.push('', 'Answer key');
      c.questions.forEach(function (q, i) {
        out.push(i + 1 + '. ' + answerLine(q));
      });
    }
    return out.join('\n');
  }
  var api = {
    KEY: KEY,
    TYPES: TYPES,
    MAX_Q: MAX_Q,
    MAX_OPTIONS: MAX_OPTIONS,
    LIMITS: L,
    clean: clean,
    cleanQuestion: cleanQuestion,
    load: load,
    save: save,
    remove: remove,
    fromCards: fromCards,
    answerLine: answerLine,
    problems: problems,
    toText: toText,
    letter: letter,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_WORKSHEET = api;
})(typeof window !== 'undefined' ? window : globalThis);
