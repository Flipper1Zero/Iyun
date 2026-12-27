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

  // Phase 1: continue writing legacy arrays, never replace an unrecognised record.
  // Check the exact bytes rendered by the editor before a write (or account change).
  // This is an optimistic guard, not a transaction with older uncoordinated tabs.
  var OWNER = 'iyun.cloud.owner';
  function snapshot(storage, key) {
    var owner;
    try {
      owner = storage.getItem(OWNER);
      var raw = storage.getItem(key),
        parsed = JSON.parse(raw === null ? '[]' : raw);
      if ((key !== KEY && key !== SKEY) || !Array.isArray(parsed) || storage.getItem(OWNER) !== owner)
        return { valid: false, owner: owner, items: [] };
      return { valid: true, key: key, raw: raw, owner: owner, items: key === KEY ? clean(parsed) : cleanSources(parsed) };
    } catch (e) {
      return { valid: false, owner: owner, items: [] };
    }
  }
  function saveIfCurrent(storage, key, expected, list) {
    if (!expected || !expected.valid || expected.key !== key) return 'unreadable';
    if (key !== KEY && key !== SKEY) return 'unreadable';
    try {
      if (storage.getItem(OWNER) !== expected.owner) return 'owner';
      var value = JSON.stringify(key === KEY ? clean(list) : cleanSources(list));
      if (storage.getItem(key) !== expected.raw) return 'changed';
      if (storage.getItem(OWNER) !== expected.owner) return 'owner';
      storage.setItem(key, value);
      return 'saved';
    } catch (e) {
      return 'storage';
    }
  }
  var api = {
    OWNER: OWNER,
    snapshot: snapshot,
    saveIfCurrent: saveIfCurrent,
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
