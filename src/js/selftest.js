// test yourself (lrn-04): a short test drawn from the learner's own cards, the learner marks each answer for themself, nothing is auto graded, and it never changes the Chazarah review schedule, results stay on this device (iyun.tests.v1, in cloud.js LOCAL_PRIVATE), pure logic without the dom
(function (root) {
  'use strict';
  var KEY = 'iyun.tests.v1',
    MAX_RUNS = 50,
    MAX_MISSED = 40,
    MAX_Q = 30;

  // a fixed small shuffle so a test can be repeated in a unit test, rnd is a function returning [0, 1)
  function shuffle(list, rnd) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1)),
        t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }
  function usable(c) {
    return (
      !!c &&
      typeof c.id === 'string' &&
      typeof c.front === 'string' &&
      typeof c.back === 'string' &&
      c.front.trim() &&
      c.back.trim()
    );
  }
  function load(storage) {
    var list;
    try {
      list = JSON.parse(storage.getItem(KEY) || '[]');
    } catch (e) {
      list = [];
    }
    if (!Array.isArray(list)) return [];
    return list
      .filter(function (r) {
        return r && typeof r === 'object' && typeof r.id === 'string' && Array.isArray(r.missed);
      })
      .map(function (r) {
        return {
          id: String(r.id).slice(0, 40),
          at: Number(r.at) || 0,
          scope: String(r.scope || '').slice(0, 40),
          asked: Math.max(0, Math.floor(Number(r.asked) || 0)),
          known: Math.max(0, Math.floor(Number(r.known) || 0)),
          missed: r.missed
            .filter(function (x) {
              return typeof x === 'string';
            })
            .slice(0, MAX_MISSED),
          knownIds: (Array.isArray(r.knownIds) ? r.knownIds : [])
            .filter(function (x) {
              return typeof x === 'string';
            })
            .slice(0, MAX_MISSED),
        };
      })
      .slice(0, MAX_RUNS);
  }
  // cards missed in the most recent tests count as weak, a card known in a later test stops being weak
  function weakIds(history) {
    var weak = {},
      seen = {};
    history.forEach(function (r) {
      // history is newest first, so the first time a card shows up decides it
      r.missed.forEach(function (id) {
        if (!(id in seen)) {
          seen[id] = 1;
          weak[id] = 1;
        }
      });
      (r.knownIds || []).forEach(function (id) {
        if (!(id in seen)) seen[id] = 1;
      });
    });
    return weak;
  }
  // chooses up to n cards: weak cards first (so a test goes back to what was missed), then the rest shuffled
  function pick(cards, opts) {
    opts = opts || {};
    var n = Math.max(1, Math.min(MAX_Q, Math.floor(opts.n) || 10)),
      rnd = opts.rnd || Math.random,
      weak = opts.weak || {},
      pool = cards.filter(usable);
    if (opts.only) {
      var only = {};
      opts.only.forEach(function (id) {
        only[id] = 1;
      });
      pool = pool.filter(function (c) {
        return only[c.id];
      });
    }
    if (opts.kind)
      pool = pool.filter(function (c) {
        return c.kind === opts.kind;
      });
    var w = shuffle(
        pool.filter(function (c) {
          return weak[c.id];
        }),
        rnd
      ),
      rest = shuffle(
        pool.filter(function (c) {
          return !weak[c.id];
        }),
        rnd
      );
    return w.concat(rest).slice(0, n);
  }
  // one run in progress: ask in order, mark each as known or missed, finish gives the record to store
  function start(cards, scope, now) {
    var run = {
      items: cards.slice(),
      i: 0,
      known: [],
      missed: [],
      scope: scope || '',
      at: now || Date.now(),
    };
    return {
      current: function () {
        return run.i < run.items.length ? run.items[run.i] : null;
      },
      progress: function () {
        return { done: run.i, total: run.items.length };
      },
      mark: function (known) {
        var c = run.items[run.i];
        if (!c) return false;
        (known ? run.known : run.missed).push(c.id);
        run.i++;
        return true;
      },
      finished: function () {
        return run.i >= run.items.length;
      },
      result: function () {
        return {
          id: 't' + run.at.toString(36) + Math.random().toString(36).slice(2, 6),
          at: run.at,
          scope: run.scope,
          asked: run.known.length + run.missed.length,
          known: run.known.length,
          missed: run.missed.slice(0, MAX_MISSED),
          knownIds: run.known.slice(0, MAX_MISSED),
        };
      },
    };
  }
  function record(storage, result) {
    var list = load(storage);
    var keep = {
      id: result.id,
      at: result.at,
      scope: result.scope,
      asked: result.asked,
      known: result.known,
      missed: result.missed,
      knownIds: result.knownIds || [],
    };
    list.unshift(keep);
    storage.setItem(KEY, JSON.stringify(list.slice(0, MAX_RUNS)));
    return keep;
  }
  function clear(storage) {
    storage.setItem(KEY, '[]');
  }
  var api = {
    KEY: KEY,
    MAX_Q: MAX_Q,
    shuffle: shuffle,
    load: load,
    weakIds: weakIds,
    pick: pick,
    start: start,
    record: record,
    clear: clear,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_SELFTEST = api;
})(typeof window !== 'undefined' ? window : globalThis);
