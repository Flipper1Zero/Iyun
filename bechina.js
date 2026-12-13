// test preparation planner (lrn-07): an exam date, a list of topics the learner names and how ready each one feels, and a plan that puts the least ready topics first, kept on this device (iyun.bechina.v1, in cloud.js LOCAL_PRIVATE), pure logic without the dom, it writes no questions and sets no marks
(function (root) {
  'use strict';
  var KEY = 'iyun.bechina.v1',
    MAX_EXAMS = 30,
    MAX_TOPICS = 60,
    LIMITS = { name: 120, topic: 120 },
    READY = ['Not started', 'Shaky', 'Fairly sure', 'Ready'];

  function str(v, n) {
    return typeof v === 'string' ? v.slice(0, n) : '';
  }
  function validDate(d) {
    if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    var t = new Date(d + 'T00:00:00Z');
    return !isNaN(t) && t.toISOString().slice(0, 10) === d;
  }
  function dayNum(d) {
    return Math.round(new Date(d + 'T00:00:00Z').getTime() / 86400000);
  }
  function clean(e) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
    if (typeof e.id !== 'string' || !e.id || e.id.length > 40 || !validDate(e.date)) return null;
    var seen = {},
      topics = (Array.isArray(e.topics) ? e.topics : [])
        .map(function (t, i) {
          if (!t || typeof t !== 'object') return null;
          var name = str(t.name, LIMITS.topic).trim();
          if (!name) return null;
          var r = Number(t.ready);
          return { name: name, ready: r >= 0 && r <= 3 ? Math.floor(r) : 0 };
        })
        .filter(function (t) {
          if (!t || seen[t.name.toLowerCase()]) return false;
          seen[t.name.toLowerCase()] = 1;
          return true;
        })
        .slice(0, MAX_TOPICS);
    return { id: e.id, name: str(e.name, LIMITS.name), date: e.date, topics: topics };
  }
  function load(storage) {
    var list;
    try {
      list = JSON.parse(storage.getItem(KEY) || '[]');
    } catch (x) {
      list = [];
    }
    if (!Array.isArray(list)) return [];
    return list.map(clean).filter(Boolean).slice(0, MAX_EXAMS);
  }
  function save(storage, exam) {
    var c = clean(exam);
    if (!c || !c.name.trim()) return null;
    var list = load(storage).filter(function (x) {
      return x.id !== c.id;
    });
    list.push(c);
    list.sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
    storage.setItem(KEY, JSON.stringify(list.slice(0, MAX_EXAMS)));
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
  // whole days from today to the exam, negative once it has passed
  function daysLeft(exam, today) {
    return dayNum(exam.date) - dayNum(today);
  }
  // share of topics marked ready, as a whole percent
  function readiness(exam) {
    if (!exam.topics.length) return 0;
    var n = exam.topics.filter(function (t) {
      return t.ready === 3;
    }).length;
    return Math.round((n / exam.topics.length) * 100);
  }
  // topics not yet ready, least ready first and in the learner's own order within a level, spread over the days left including today, with the last day kept free for a read through when there is more than one day
  function plan(exam, today) {
    var left = daysLeft(exam, today);
    if (left < 0) return [];
    var days = left > 1 ? left : 1,
      queue = exam.topics
        .map(function (t, i) {
          return { name: t.name, ready: t.ready, i: i };
        })
        .filter(function (t) {
          return t.ready < 3;
        })
        .sort(function (a, b) {
          return a.ready - b.ready || a.i - b.i;
        }),
      out = [],
      d;
    for (d = 0; d < days; d++)
      out.push({ date: addDays(today, d), topics: [], review: left > 1 && d === days - 1 });
    var work = left > 1 ? days - 1 : 1;
    queue.forEach(function (t, k) {
      out[k % work].topics.push(t.name);
    });
    return out;
  }
  function addDays(d, n) {
    var t = new Date(d + 'T00:00:00Z');
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
  }
  function toText(exam, today) {
    var lines = [exam.name + ', ' + exam.date];
    exam.topics.forEach(function (t) {
      lines.push('- ' + t.name + ': ' + READY[t.ready]);
    });
    var p = plan(exam, today).filter(function (d) {
      return d.topics.length || d.review;
    });
    if (p.length) lines.push('', 'Plan');
    p.forEach(function (d) {
      lines.push(d.date + ': ' + (d.review ? 'read through everything' : d.topics.join(', ')));
    });
    return lines.join('\n');
  }
  var api = {
    KEY: KEY,
    READY: READY,
    LIMITS: LIMITS,
    MAX_TOPICS: MAX_TOPICS,
    MAX_EXAMS: MAX_EXAMS,
    validDate: validDate,
    clean: clean,
    load: load,
    save: save,
    remove: remove,
    daysLeft: daysLeft,
    readiness: readiness,
    plan: plan,
    addDays: addDays,
    toText: toText,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_BECHINA = api;
})(typeof window !== 'undefined' ? window : globalThis);
