// one file with the study work that lives only in this browser (cloud.js LOCAL_PRIVATE), so it can be kept or moved to another device, restoring only ever adds: an item that is already here stays as it is, b/c the file may be older, pure logic without the dom so node can test it
(function (root) {
  'use strict';
  var FORMAT = 'iyun-backup',
    VERSION = 1,
    MAX_BYTES = 40 * 1024 * 1024;

  function obj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function str(v, n) {
    return typeof v === 'string' ? v.slice(0, n) : '';
  }
  function same(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  // each tool drops what it cannot use when it reads its list, reading the file through the same code means a damaged or hostile entry never reaches storage
  function through(load) {
    return function (value) {
      return load({ getItem: function () { return JSON.stringify(value); }, setItem: function () {} });
    };
  }
  // words are read as they stand by the tool, so each field is checked here
  function cleanWords(list) {
    return list
      .filter(function (w) { return w.id && w.id.length <= 80; })
      .map(function (w) {
        var out = { id: w.id, form: str(w.form, 80), head: str(w.head, 80), def: str(w.def, 300), gloss: str(w.gloss, 300), sense: str(w.sense, 40), exact: w.exact !== false, at: Number.isFinite(w.at) ? w.at : 0 };
        if (typeof w.note === 'string' && w.note) out.note = w.note.slice(0, 500);
        if (w.source) out.source = w.source;
        return out;
      });
  }
  function newest(field) {
    return function (a, b) { return (Number(b && b[field]) || 0) - (Number(a && a[field]) || 0); };
  }
  function cleanSets(value, sets) {
    return (obj(value) && Array.isArray(value.sets) ? value.sets : [])
      .map(function (s) {
        if (!obj(s) || typeof s.id !== 'string' || !s.id || s.id.length > 40 || !Array.isArray(s.cards)) return null;
        var seen = Object.create(null);
        var cards = s.cards
          .filter(function (c) {
            if (!obj(c) || typeof c.id !== 'string' || !c.id || c.id.length > 60 || seen[c.id]) return false;
            seen[c.id] = 1;
            return !!str(c.t, 300).trim() && !!str(c.d, 1000).trim();
          })
          .slice(0, sets.MAX_CARDS)
          .map(function (c) {
            return { id: c.id, t: str(c.t, 300), d: str(c.d, 1000), star: c.star === true };
          });
        return cards.length ? { id: s.id, title: str(s.title, 120) || 'My set', updated: str(s.updated, 40), cards: cards } : null;
      })
      .filter(Boolean);
  }
  function cleanTalks(value) {
    return (obj(value) && Array.isArray(value.conversations) ? value.conversations : [])
      .map(function (c) {
        if (!obj(c) || typeof c.id !== 'string' || !c.id || c.id.length > 80 || typeof c.ref !== 'string' || !Array.isArray(c.turns)) return null;
        var turns = c.turns
          .filter(function (t) { return obj(t) && typeof t.q === 'string' && typeof t.a === 'string'; })
          .slice(-40)
          .map(function (t) { return { q: t.q.slice(0, 1000), a: t.a.slice(0, 4000), at: Number(t.at) || 0 }; });
        return turns.length ? { id: c.id, ref: str(c.ref, 120), label: str(c.label || c.ref, 120), created: Number(c.created) || 0, turns: turns } : null;
      })
      .filter(Boolean);
  }
  function cleanScores(value) {
    var out = {};
    Object.keys(obj(value) ? value : {}).forEach(function (k) {
      var s = value[k];
      if (k.length <= 120 && k !== '__proto__' && obj(s) && Number.isSafeInteger(s.right) && Number.isSafeInteger(s.total) && s.right >= 0 && s.right <= s.total)
        out[k] = { right: s.right, total: s.total };
    });
    return out;
  }
  function cleanCharts(value, charts) {
    var out = {};
    Object.keys(obj(value) ? value : {}).forEach(function (ref) {
      if (!charts.parseRef(ref) || !Array.isArray(value[ref])) return;
      var nodes = value[ref]
        .filter(function (n) { return obj(n) && typeof n.id === 'string' && n.id && n.id.length < 80 && typeof n.label === 'string'; })
        .slice(0, 60)
        .map(function (n) {
          return {
            id: n.id,
            segment: Number.isSafeInteger(n.segment) && n.segment >= 0 ? n.segment : null,
            role: str(n.role, 40),
            label: n.label.slice(0, 160),
            parent: typeof n.parent === 'string' ? n.parent : null,
            x: Number.isFinite(n.x) ? Math.round(n.x) : null,
            y: Number.isFinite(n.y) ? Math.round(n.y) : null,
          };
        });
      if (nodes.length) out[ref] = nodes;
    });
    return out;
  }

  // kind: list joins by id up to max, wrap is a list inside an object, map joins by key, whole is one piece of work that cannot be joined
  function tools(m) {
    return [
      { key: 'iyun.words.v1', name: 'My words', kind: 'list', max: m.words.MAX, clean: through(function (s) { return cleanWords(m.words.store(s).list()); }), twin: function (w) { return JSON.stringify([w.head, w.form, w.sense || '']); } },
      { key: 'iyun.sets.v1', name: 'Study sets', kind: 'wrap', field: 'sets', base: { v: 1 }, max: m.sets.MAX_SETS, clean: function (v) { return cleanSets(v, m.sets); } },
      { key: 'iyun.lessons.v1', name: 'Lessons', kind: 'list', max: 40, clean: through(m.lesson.load) },
      { key: 'iyun.worksheets.v1', name: 'Worksheets', kind: 'list', max: 40, clean: through(m.worksheet.load) },
      { key: 'iyun.chiddush.v1', name: 'Chiddushim', kind: 'list', max: 200, clean: through(m.chiddush.load) },
      { key: 'iyun.journal.v1', name: 'Journal entries', kind: 'list', max: m.journal.MAX_ENTRIES, clean: through(m.journal.load) },
      { key: 'iyun.plans.v1', name: 'Learning plans', kind: 'list', max: 20, clean: through(m.plans.load) },
      { key: 'iyun.bechina.v1', name: 'Test preparation', kind: 'list', max: 30, clean: through(m.bechina.load) },
      { key: 'iyun.tests.v1', name: 'Test yourself results', kind: 'list', max: 50, clean: through(m.selftest.load), order: newest('at') },
      { key: 'iyun.verbs.score.v1', name: 'Verb practice scores', kind: 'map', clean: cleanScores },
      { key: 'iyun.workspace.flow.v1', name: 'Flowcharts', kind: 'map', clean: function (v) { return cleanCharts(v, m.flowchart); } },
      { key: 'iyun.board.v1', name: 'Teaching board', kind: 'whole', clean: through(m.board.load) },
      { key: 'iyun.board.sources.v1', name: 'Sources beside the board', kind: 'whole', clean: through(m.board.loadSources) },
      { key: 'iyun.boards.v1', name: 'More teaching boards', kind: 'wrap', field: 'boards', base: {}, carry: function (v) { return v && typeof v.first === 'string' ? { first: v.first.slice(0, 60) } : {}; }, max: m.board.MAX_BOARDS - 1, clean: function (v) { return m.board.cleanBoards(v && v.boards); } },
      { key: 'iyun.golem.v1', name: 'Saved conversations', kind: 'wrap', field: 'conversations', base: {}, max: 30, clean: cleanTalks, order: newest('created') },
    ];
  }

  function count(t, value) {
    if (t.kind === 'list') return Array.isArray(value) ? value.length : 0;
    if (t.kind === 'wrap') return obj(value) && Array.isArray(value[t.field]) ? value[t.field].length : 0;
    // a chart whose steps were all removed is stored as an empty list
    if (t.kind === 'map') return obj(value) ? Object.keys(value).filter(function (k) { return !Array.isArray(value[k]) || value[k].length; }).length : 0;
    return Array.isArray(value) && value.length ? 1 : 0;
  }

  // data of a shape this page does not know is never written over and never called empty, an old or newer page may still read it
  function known(t, value) {
    if (t.kind === 'list' || t.kind === 'whole') return Array.isArray(value);
    return obj(value) && (t.kind === 'map' || !Object.keys(value).length || Array.isArray(value[t.field]));
  }

  // unreadable names the tools whose saved data is damaged, the file cannot hold them and the page has to say so
  function make(storage, modules, now) {
    var file = { format: FORMAT, version: VERSION, created: new Date(now).toISOString(), keys: {} },
      saved = [],
      unreadable = [];
    tools(modules).forEach(function (t) {
      var raw = storage.getItem(t.key), value;
      if (raw == null) return;
      try {
        value = JSON.parse(raw);
      } catch (e) {
        value = undefined;
      }
      if (value === null) return;
      if (!known(t, value)) return void unreadable.push(t.name);
      var n = count(t, value);
      if (!n) return;
      file.keys[t.key] = value;
      saved.push({ name: t.name, n: n });
    });
    return { file: file, saved: saved, unreadable: unreadable };
  }

  function parse(text) {
    var file;
    if (typeof text !== 'string' || text.length > MAX_BYTES) throw new Error('That file is too large to be a study backup.');
    try {
      file = JSON.parse(text);
    } catch (e) {
      throw new Error('That file is damaged or is not a study backup.');
    }
    if (obj(file) && file.app === 'torah-study-notes') throw new Error('That is a notes export. Bring it back with Import at the top of this page.');
    if (!obj(file) || file.format !== FORMAT || !obj(file.keys)) throw new Error('That file is not a study backup from this site.');
    if (file.version !== VERSION) throw new Error('That backup was made by a newer version of the site. Reload the page and try again.');
    return file;
  }

  // what a restore would do, nothing is written here, the numbers are: added, same (already here), kept (here in another form, the one here stays), full (no room left)
  function plan(storage, modules, file) {
    var writes = [], report = [];
    tools(modules).forEach(function (t) {
      if (!Object.prototype.hasOwnProperty.call(file.keys, t.key)) return;
      var offered = count(t, file.keys[t.key]),
        incoming = t.clean(file.keys[t.key]),
        raw = storage.getItem(t.key),
        r = { name: t.name, added: 0, same: 0, kept: 0, full: 0, bad: 0, blocked: false },
        here = null;
      if (raw != null) {
        try {
          here = JSON.parse(raw);
        } catch (e) {
          r.blocked = true;
        }
        if (here !== null && !known(t, here)) r.blocked = true;
      }
      if (r.blocked) return void report.push(r);
      if (t.kind === 'whole') {
        var held = t.clean(here || []);
        if (!held.length && here && here.length) r.blocked = true;
        else if (!incoming.length) r.bad = offered;
        else if (!held.length) {
          r.added = 1;
          writes.push([t.key, JSON.stringify(incoming), raw]);
        } else if (same(held, incoming)) r.same = 1;
        else r.kept = 1;
        return void report.push(r);
      }
      if (t.kind === 'map') {
        var map = Object.assign({}, here || {});
        var clean = t.clean(here || {});
        Object.keys(incoming).forEach(function (k) {
          if (!Object.prototype.hasOwnProperty.call(map, k)) {
            map[k] = incoming[k];
            r.added++;
          } else if (same(clean[k], incoming[k])) r.same++;
          else r.kept++;
        });
        r.bad = offered - Object.keys(incoming).length;
        if (r.added) writes.push([t.key, JSON.stringify(map), raw]);
        return void report.push(r);
      }
      var list = (t.kind === 'wrap' ? here && here[t.field] : here) || [],
        cleaned = Object.create(null),
        ids = Object.create(null),
        twins = Object.create(null),
        extra = [];
      t.clean(here || (t.kind === 'wrap' ? {} : [])).forEach(function (x) { cleaned[x.id] = x; });
      list.forEach(function (x) {
        if (!obj(x)) return;
        ids[x.id] = 1;
        if (t.twin) twins[t.twin(x)] = x.id;
      });
      incoming.forEach(function (x) {
        // the same word saved on two devices has two ids and is still one word
        var twin = t.twin && twins[t.twin(x)];
        if (ids[x.id] || twin) {
          if (same(Object.assign({}, cleaned[ids[x.id] ? x.id : twin], { id: 0, at: 0 }), Object.assign({}, x, { id: 0, at: 0 }))) r.same++;
          else r.kept++;
        } else if (list.length + extra.length >= t.max) r.full++;
        else {
          ids[x.id] = 1;
          extra.push(x);
          r.added++;
        }
      });
      r.bad = Math.max(0, offered - incoming.length);
      if (extra.length) {
        // words keeps its newest at the end and cuts from the front, the other lists start with the newest
        var joined = t.key === 'iyun.words.v1' ? extra.concat(list) : list.concat(extra);
        if (t.order) joined = joined.slice().sort(t.order);
        var value = t.kind === 'wrap' ? Object.assign({}, t.base, t.carry ? t.carry(file.keys[t.key]) : {}, here || {}) : joined;
        if (t.kind === 'wrap') value[t.field] = joined;
        writes.push([t.key, JSON.stringify(value), raw]);
      }
      report.push(r);
    });
    return { writes: writes, report: report };
  }

  // all or nothing, when the browser runs out of room the lists already written are put back
  function restore(storage, modules, file) {
    var p = plan(storage, modules, file), done = [];
    try {
      p.writes.forEach(function (w) {
        done.push(w);
        storage.setItem(w[0], w[1]);
        if (storage.getItem(w[0]) !== w[1]) throw new Error('not saved');
      });
    } catch (e) {
      // an old value is never longer than the one it replaces, so putting it back always fits
      done.forEach(function (w) {
        if (w[2] == null) storage.removeItem(w[0]);
        else storage.setItem(w[0], w[2]);
      });
      throw new Error('There is not enough room in this browser. Nothing was changed.');
    }
    return p.report;
  }

  var api = { FORMAT: FORMAT, VERSION: VERSION, MAX_BYTES: MAX_BYTES, make: make, parse: parse, plan: plan, restore: restore, keys: function (m) { return tools(m).map(function (t) { return t.key; }); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_BACKUP = api;
})(typeof window !== 'undefined' ? window : globalThis);
