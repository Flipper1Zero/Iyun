// teaching board (tch-03): freehand strokes and short text labels on saved boards, kept on this device (iyun.board.v1, a v2 store in cloud.js LOCAL_PRIVATE), pure logic without the dom, no library text is copied onto it
// legacy single-board data (an array in iyun.board.v1) and its pinned sources (iyun.board.sources.v1) migrate into the first board without loss
(function (root) {
  'use strict';
  var KEY = 'iyun.board.v1',
    SKEY = 'iyun.board.sources.v1',
    STORE_VERSION = 2,
    W = 1280,
    H = 720,
    MAX_ITEMS = 400,
    MAX_POINTS = 1500,
    COLORS = ['#ffffff', '#ffd166', '#8ecae6', '#ef476f'],
    WIDTHS = [3, 6, 12],
    MAX_LABEL = 120,
    MAX_SOURCES = 20,
    MAX_BOARDS = 20,
    MAX_NAME = 60,
    DEFAULT_ID = 'board-1',
    DEFAULT_NAME = 'Board 1',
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
  function cleanName(v, fallback) {
    var t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME) : '';
    return t || (typeof fallback === 'string' ? fallback : '');
  }
  function cleanBoard(b, index) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
    var id = typeof b.id === 'string' && /^[a-z0-9-]{1,40}$/.test(b.id) ? b.id : '';
    if (!id) return null;
    return {
      id: id,
      name: cleanName(b.name, 'Board ' + (index + 1)),
      items: clean(b.items),
      sources: cleanSources(b.sources),
      updated: num(b.updated, 0, Number.MAX_SAFE_INTEGER, 0),
    };
  }
  function defaultState() {
    return {
      v: STORE_VERSION,
      activeId: DEFAULT_ID,
      boards: [{ id: DEFAULT_ID, name: DEFAULT_NAME, items: [], sources: [], updated: 0 }],
    };
  }
  // keeps only valid v2 state, unique board ids, and an active id that exists
  function normState(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v) || v.v !== STORE_VERSION) return null;
    if (!Array.isArray(v.boards)) return null;
    var seen = {},
      boards = [];
    v.boards.forEach(function (raw) {
      var b = cleanBoard(raw, boards.length);
      if (!b || seen[b.id]) return;
      seen[b.id] = 1;
      boards.push(b);
    });
    if (!boards.length) return null;
    var activeId =
      typeof v.activeId === 'string' && seen[v.activeId] ? v.activeId : boards[0].id;
    return { v: STORE_VERSION, activeId: activeId, boards: boards };
  }
  function legacySources(storage) {
    try {
      return cleanSources(JSON.parse(storage.getItem(SKEY) || '[]'));
    } catch (e) {
      return [];
    }
  }
  function hasLegacy(storage) {
    var raw = storage.getItem(KEY);
    if (raw == null) return storage.getItem(SKEY) != null;
    try {
      return Array.isArray(JSON.parse(raw));
    } catch (e) {
      return false;
    }
  }
  // reads the board store; an old array in iyun.board.v1 becomes the Board 1 items, and old pinned sources become its sources
  function loadStore(storage) {
    var raw = storage.getItem(KEY),
      parsed = null;
    try {
      parsed = raw == null ? null : JSON.parse(raw);
    } catch (e) {}
    if (Array.isArray(parsed)) {
      return {
        v: STORE_VERSION,
        activeId: DEFAULT_ID,
        boards: [
          {
            id: DEFAULT_ID,
            name: DEFAULT_NAME,
            items: clean(parsed),
            sources: legacySources(storage),
            updated: 0,
          },
        ],
      };
    }
    var state = normState(parsed);
    if (state) return state;
    return {
      v: STORE_VERSION,
      activeId: DEFAULT_ID,
      boards: [
        {
          id: DEFAULT_ID,
          name: DEFAULT_NAME,
          items: [],
          sources: raw == null ? legacySources(storage) : [],
          updated: 0,
        },
      ],
    };
  }
  // writes the v2 store and removes the old sources key once its values are safely in the store
  function saveStore(storage, state) {
    var cleanState = normState(state) || defaultState();
    storage.setItem(KEY, JSON.stringify(cleanState));
    try {
      if (storage.removeItem) storage.removeItem(SKEY);
    } catch (e) {}
    return cleanState;
  }
  // called when the page opens: writes migrated data once, so the old keys do not stay as a second copy
  function migrate(storage) {
    var legacy = hasLegacy(storage),
      state = loadStore(storage);
    if (legacy) saveStore(storage, state);
    return state;
  }
  function activeBoard(state) {
    var cleanState = normState(state) || defaultState(),
      found = cleanState.boards.filter(function (b) {
        return b.id === cleanState.activeId;
      })[0];
    return found || cleanState.boards[0];
  }
  function freshBoard(id, name, now) {
    return {
      id: id,
      name: name,
      items: [],
      sources: [],
      updated: num(now, 0, Number.MAX_SAFE_INTEGER, 0),
    };
  }
  function setActive(state, id) {
    var s = normState(state) || defaultState();
    if (
      typeof id !== 'string' ||
      !s.boards.some(function (b) {
        return b.id === id;
      })
    )
      return s;
    return { v: STORE_VERSION, activeId: id, boards: s.boards };
  }
  // adds a blank board and makes it active; returns { state, board } with board null when the limit is reached
  function addBoard(state, name, id, now) {
    var s = normState(state) || defaultState();
    if (s.boards.length >= MAX_BOARDS) return { state: s, board: null };
    var used = {};
    s.boards.forEach(function (b) {
      used[b.id] = 1;
    });
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id) || used[id]) {
      var n = s.boards.length + 1;
      do {
        id = 'board-' + n++;
      } while (used[id]);
    }
    var board = freshBoard(
      id,
      cleanName(name, 'Board ' + (s.boards.length + 1)),
      now
    );
    return {
      state: { v: STORE_VERSION, activeId: id, boards: s.boards.concat([board]) },
      board: board,
    };
  }
  function renameBoard(state, id, name) {
    var s = normState(state) || defaultState(),
      found = false;
    var boards = s.boards.map(function (b) {
      if (b.id !== id) return b;
      found = true;
      var n = cleanName(name, b.name);
      if (n === b.name) return b;
      return {
        id: b.id,
        name: n,
        items: b.items,
        sources: b.sources,
        updated: b.updated,
      };
    });
    if (!found) return s;
    return { v: STORE_VERSION, activeId: s.activeId, boards: boards };
  }
  // removes a board and its drawing; the last board stays
  function deleteBoard(state, id) {
    var s = normState(state) || defaultState();
    if (s.boards.length <= 1) return s;
    var index = -1;
    s.boards.forEach(function (b, i) {
      if (b.id === id) index = i;
    });
    if (index < 0) return s;
    var boards = s.boards.filter(function (b) {
      return b.id !== id;
    });
    var activeId =
      s.activeId === id ? boards[Math.min(index, boards.length - 1)].id : s.activeId;
    return { v: STORE_VERSION, activeId: activeId, boards: boards };
  }
  function setItems(state, id, list, now) {
    var s = normState(state) || defaultState(),
      found = false;
    var boards = s.boards.map(function (b) {
      if (b.id !== id) return b;
      found = true;
      return {
        id: b.id,
        name: b.name,
        items: clean(list),
        sources: b.sources,
        updated:
          now == null ? b.updated : num(now, 0, Number.MAX_SAFE_INTEGER, b.updated),
      };
    });
    if (!found) return s;
    return { v: STORE_VERSION, activeId: s.activeId, boards: boards };
  }
  function setSources(state, id, list) {
    var s = normState(state) || defaultState(),
      found = false;
    var boards = s.boards.map(function (b) {
      if (b.id !== id) return b;
      found = true;
      return {
        id: b.id,
        name: b.name,
        items: b.items,
        sources: cleanSources(list),
        updated: b.updated,
      };
    });
    if (!found) return s;
    return { v: STORE_VERSION, activeId: s.activeId, boards: boards };
  }
  // the single-board helpers stay for older callers and work on the active board
  function load(storage) {
    return activeBoard(loadStore(storage)).items;
  }
  function save(storage, list) {
    var state = loadStore(storage);
    state = setItems(state, state.activeId, list);
    saveStore(storage, state);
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
  function loadSources(storage) {
    return activeBoard(loadStore(storage)).sources;
  }
  function saveSources(storage, list) {
    var state = loadStore(storage);
    state = setSources(state, state.activeId, list);
    saveStore(storage, state);
  }
  var api = {
    KEY: KEY,
    SKEY: SKEY,
    STORE_VERSION: STORE_VERSION,
    MAX_SOURCES: MAX_SOURCES,
    MAX_BOARDS: MAX_BOARDS,
    MAX_NAME: MAX_NAME,
    DEFAULT_ID: DEFAULT_ID,
    DEFAULT_NAME: DEFAULT_NAME,
    W: W,
    H: H,
    COLORS: COLORS,
    WIDTHS: WIDTHS,
    MAX_ITEMS: MAX_ITEMS,
    MAX_POINTS: MAX_POINTS,
    MAX_LABEL: MAX_LABEL,
    cleanName: cleanName,
    cleanSources: cleanSources,
    loadStore: loadStore,
    saveStore: saveStore,
    migrate: migrate,
    activeBoard: activeBoard,
    setActive: setActive,
    addBoard: addBoard,
    renameBoard: renameBoard,
    deleteBoard: deleteBoard,
    setItems: setItems,
    setSources: setSources,
    clean: clean,
    load: load,
    save: save,
    add: add,
    undo: undo,
    thin: thin,
    loadSources: loadSources,
    saveSources: saveSources,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_BOARD = api;
})(typeof window !== 'undefined' ? window : globalThis);
