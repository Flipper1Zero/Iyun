// teaching board (tch-03): freehand strokes and short text labels on one blank board, kept on this device (iyun.board.v1, in cloud.js LOCAL_PRIVATE), pure logic without the dom, no library text is copied onto it
(function (root) {
  'use strict';
  var KEY = 'iyun.board.v1',
    W = 1280,
    H = 720,
    MAX_ITEMS = 400,
    MAX_POINTS = 1500,
    COLORS = ['#ffffff', '#ffd166', '#8ecae6', '#ef476f'],
    WIDTHS = [3, 6, 12],
    MAX_LABEL = 120,
    SKEY = 'iyun.board.sources.v1',
    MAX_SOURCES = 20,
    BKEY = 'iyun.boards.v1',
    FIRST = '1',
    MAX_BOARDS = 20,
    MAX_NAME = 60,
    LINK = /^(gemara|book)\.html\?[A-Za-z0-9=&%._+\-]{1,200}$/;

  function num(v, lo, hi, d) {
    v = Number(v);
    return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  }
  function cleanItem(it) {
    if (!it || typeof it !== 'object') return null;
    var color = COLORS.indexOf(it.color) >= 0 ? it.color : COLORS[0];
    if (it.type === 'label') {
      var t = typeof it.text === 'string' ? it.text.slice(0, MAX_LABEL) : '';
      if (!t.trim()) return null;
      return {
        type: 'label',
        text: t,
        x: num(it.x, 0, W, 0),
        y: num(it.y, 0, H, 0),
        size: num(it.size, 16, 96, 36),
        color: color,
      };
    }
    if (it.type === 'stroke' && Array.isArray(it.points)) {
      var pts = [];
      for (var i = 0; i < it.points.length && pts.length < MAX_POINTS; i++) {
        var p = it.points[i];
        if (Array.isArray(p) && p.length >= 2)
          pts.push([Math.round(num(p[0], 0, W, 0)), Math.round(num(p[1], 0, H, 0))]);
      }
      if (!pts.length) return null;
      return {
        type: 'stroke',
        points: pts,
        width: WIDTHS.indexOf(it.width) >= 0 ? it.width : WIDTHS[0],
        color: color,
        erase: it.erase === true,
      };
    }
    return null;
  }
  function clean(list) {
    return (Array.isArray(list) ? list : []).map(cleanItem).filter(Boolean).slice(-MAX_ITEMS);
  }
  function load(storage) {
    try {
      return clean(JSON.parse(storage.getItem(KEY) || '[]'));
    } catch (e) {
      return [];
    }
  }
  function save(storage, list) {
    storage.setItem(KEY, JSON.stringify(clean(list)));
  }
  // adds an item and returns the new list, the oldest item goes when the board is full
  function add(list, item) {
    var c = cleanItem(item);
    return c ? clean(list.concat([c])) : clean(list);
  }
  function undo(list) {
    return list.slice(0, -1);
  }
  // drops points closer than one pixel to the last kept one, so saved boards stay small
  function thin(points) {
    var out = [];
    points.forEach(function (p) {
      var l = out[out.length - 1];
      if (!l || Math.abs(l[0] - p[0]) + Math.abs(l[1] - p[1]) >= 2) out.push(p);
    });
    return out.length ? out : points.slice(0, 1);
  }
  // sources the teacher has pinned beside the board, each a label and a link to a reader page of this site
  function cleanSources(list) {
    var seen = {};
    return (Array.isArray(list) ? list : [])
      .map(function (s) {
        if (!s || typeof s.label !== 'string' || typeof s.url !== 'string') return null;
        var label = s.label.trim().slice(0, 80);
        if (!label || !LINK.test(s.url) || seen[s.url]) return null;
        seen[s.url] = 1;
        return { label: label, url: s.url };
      })
      .filter(Boolean)
      .slice(0, MAX_SOURCES);
  }
  function loadSources(storage) {
    try {
      return cleanSources(JSON.parse(storage.getItem(SKEY) || '[]'));
    } catch (e) {
      return [];
    }
  }
  function saveSources(storage, list) {
    storage.setItem(SKEY, JSON.stringify(cleanSources(list)));
  }
  // the first board stays where the one board always was, so nothing is moved and an older page still opens it. the others are in a list of their own
  function cleanName(v) {
    return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
  }
  function cleanBoards(list) {
    var seen = {};
    return (Array.isArray(list) ? list : [])
      .map(function (b) {
        if (!b || typeof b.id !== 'string' || !/^b[a-z0-9]{1,30}$/.test(b.id) || seen[b.id]) return null;
        seen[b.id] = 1;
        return { id: b.id, name: cleanName(b.name) || 'Board', items: clean(b.items), sources: cleanSources(b.sources) };
      })
      .filter(Boolean)
      .slice(0, MAX_BOARDS - 1);
  }
  function readMore(storage) {
    var v = null;
    try {
      v = JSON.parse(storage.getItem(BKEY) || 'null');
    } catch (e) {}
    return { first: cleanName(v && v.first) || 'Board 1', gone: !!(v && v.gone), boards: cleanBoards(v && v.boards) };
  }
  function writeMore(storage, more) {
    storage.setItem(BKEY, JSON.stringify(Object.assign({ first: more.first }, more.gone ? { gone: true } : {}, { boards: cleanBoards(more.boards) })));
  }
  function find(more, id) {
    return more.boards.filter(function (b) {
      return b.id === id;
    })[0];
  }
  // the first board was deleted, it shows again when an older page or a backup puts something on it, or when it is the only one
  function hidden(storage, more) {
    return more.gone && more.boards.length > 0 && !load(storage).length && !loadSources(storage).length;
  }
  function boards(storage) {
    var more = readMore(storage);
    return (hidden(storage, more) ? [] : [{ id: FIRST, name: more.first }]).concat(
      more.boards.map(function (b) {
        return { id: b.id, name: b.name };
      })
    );
  }
  function loadOf(storage, id) {
    var more = readMore(storage);
    if (id === FIRST) return hidden(storage, more) ? null : { items: load(storage), sources: loadSources(storage) };
    var b = find(more, id);
    return b ? { items: b.items, sources: b.sources } : null;
  }
  // part is items or sources. false when the board was deleted in another tab
  function saveOf(storage, id, part, list) {
    if (id === FIRST) {
      if (part === 'items') save(storage, list);
      else saveSources(storage, list);
      return true;
    }
    var more = readMore(storage), b = find(more, id);
    if (!b) return false;
    b[part] = list;
    writeMore(storage, more);
    return true;
  }
  function addBoard(storage, name) {
    var more = readMore(storage);
    if (more.boards.length >= MAX_BOARDS - 1) {
      if (!hidden(storage, more)) return '';
      // the deleted first board is the one place left
      more.gone = false;
      more.first = cleanName(name) || 'Board 1';
      writeMore(storage, more);
      return FIRST;
    }
    var id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    more.boards.push({ id: id, name: cleanName(name) || 'Board ' + (more.boards.length + 2), items: [], sources: [] });
    writeMore(storage, more);
    return id;
  }
  function renameBoard(storage, id, name) {
    var more = readMore(storage), b = find(more, id);
    name = cleanName(name);
    if (!name || (id !== FIRST && !b)) return false;
    if (b) b.name = name;
    else more.first = name;
    writeMore(storage, more);
    return true;
  }
  // gives the board to open next, or nothing when it is the only one. no other board is moved, a second tab may be drawing on it
  function removeBoard(storage, id) {
    var more = readMore(storage);
    if (boards(storage).length < 2) return '';
    if (id === FIRST) {
      // emptied before the list is written, which makes the room for it on a full device
      save(storage, []);
      saveSources(storage, []);
      more.gone = true;
      more.first = '';
    } else
      more.boards = more.boards.filter(function (b) {
        return b.id !== id;
      });
    writeMore(storage, more);
    return boards(storage)[0].id;
  }
  var api = {
    BKEY: BKEY,
    FIRST: FIRST,
    MAX_BOARDS: MAX_BOARDS,
    cleanBoards: cleanBoards,
    boards: boards,
    loadOf: loadOf,
    saveOf: saveOf,
    addBoard: addBoard,
    renameBoard: renameBoard,
    removeBoard: removeBoard,
    SKEY: SKEY,
    MAX_SOURCES: MAX_SOURCES,
    cleanSources: cleanSources,
    loadSources: loadSources,
    saveSources: saveSources,
    KEY: KEY,
    W: W,
    H: H,
    COLORS: COLORS,
    WIDTHS: WIDTHS,
    MAX_ITEMS: MAX_ITEMS,
    MAX_POINTS: MAX_POINTS,
    MAX_LABEL: MAX_LABEL,
    clean: clean,
    load: load,
    save: save,
    add: add,
    undo: undo,
    thin: thin,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_BOARD = api;
})(typeof window !== 'undefined' ? window : globalThis);
