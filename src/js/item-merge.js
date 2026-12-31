// item-level merge for stored values that hold many small things (highlighted words, marks, punctuation, collections, the sheet draft), see docs/NOTES-SYNC.md, a stored value is split into items, two copies are joined against what both started from, and only a real clash (the same item changed in both) is reported so both versions can be kept, the pages, server.js and the worker all use this file, the merge has no dom and no storage, the field and save helpers at the end are only for pages
(function (root) {
  'use strict';
  var BOOK = /^iyun\.book\..+\.[^.]+\.(marks|punctuation|collections|media|networks|chavruta)$/;
  // what one item is in each key: map2 { a: { b: value } }, map1 { a: value }, list [value], lists { a: [value] }, text (one string), one (the whole value is a single item)
  var SHAPES = {
    'iyun.daf.highlights.v1': 'map2',
    'iyun.daf.marks.v4': 'map2',
    'iyun.daf.punctuation.v1': 'map2',
    'iyun.marks.v1': 'map2',
    'iyun.learned.chapters.v1': 'map2',
    'iyun.notes.organize.v1': 'map1',
    'iyun.daf.collections.v1': 'list',
    'iyun.daf.media.v1': 'list',
    'iyun.sheet.draft': 'list',
    'iyun.daf.threads.v1': 'lists',
    'iyun.daf.networks.v1': 'lists',
    'iyun.sheet.title': 'text',
    'iyun.write.doc': 'one',
  };
  var BOOK_SHAPES = { marks: 'map1', punctuation: 'map1', collections: 'list', media: 'list', networks: 'list', chavruta: 'text' };
  var SEP = '\n'; // between the two halves of an item id, never part of a stored key

  function shapeOf(key) {
    if (typeof key !== 'string') return null;
    if (Object.prototype.hasOwnProperty.call(SHAPES, key)) return SHAPES[key];
    var m = BOOK.exec(key);
    return m ? BOOK_SHAPES[m[1]] : null;
  }
  function plain(o) {
    return !!o && typeof o === 'object' && !Array.isArray(o);
  }
  // bookmarks reach the account through their own record (progress.js), here they are only joined between tabs
  var TAB_SHAPES = { 'iyun.daf.bm': 'list', 'iyun.book.bookmarks': 'list', 'iyun.bm.state.v1': 'map1' };
  function kind(key) {
    return shapeOf(key) || (Object.prototype.hasOwnProperty.call(TAB_SHAPES, key) ? TAB_SHAPES[key] : null);
  }
  // true when the value has the shape its key should have, anything else is left to the plain whole-value path so nothing in it is dropped
  function valid(key, v) {
    var s = kind(key);
    if (s === 'list') return Array.isArray(v);
    if (s === 'text') return typeof v === 'string';
    if (s === 'one') return v !== null && v !== undefined;
    if (!s || !plain(v)) return false;
    return Object.keys(v).every(function (a) {
      if (a.indexOf(SEP) >= 0) return false;
      return s === 'map1' || (s === 'map2' ? plain(v[a]) : Array.isArray(v[a]));
    });
  }
  // json with sorted keys, so equal values compare equal whatever order their keys came in
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (plain(v)) return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  // short values stand for themselves, long ones get a fingerprint, so remembering what was last synced stays small
  function print(v) {
    var s = canon(v);
    if (s.length <= 14) return '=' + s;
    var h = 0x811c9dc5, g = 5381;
    for (var i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
      g = (Math.imul(g, 33) + s.charCodeAt(i)) >>> 0;
    }
    return s.length + ':' + h.toString(36) + g.toString(36);
  }
  // a stored value as a Map id -> { v, f }, in order, a list entry is known by its content (the second copy of the same entry is #1), so two devices that add different entries never clash
  function items(key, value) {
    var out = new Map(), s = kind(key);
    if (!valid(key, value)) return out;
    function list(prefix, arr) {
      var seen = Object.create(null);
      arr.forEach(function (x) {
        var f = print(x), n = (seen[f] = (seen[f] || 0) + 1) - 1;
        out.set(prefix + f + '#' + n, { v: x, f: f });
      });
    }
    if (s === 'list') list('', value);
    else if (s === 'text') {
      if (value) out.set('', { v: value, f: print(value) });
    } else if (s === 'one') out.set('', { v: value, f: print(value) });
    else
      Object.keys(value).forEach(function (a) {
        if (s === 'map1') out.set(a, { v: value[a], f: print(value[a]) });
        else if (s === 'map2') Object.keys(value[a]).forEach(function (b) { out.set(a + SEP + b, { v: value[a][b], f: print(value[a][b]) }); });
        else {
          out.set(a + SEP, { v: null, f: '' }); // the group itself, so an empty one is kept
          list(a + SEP, value[a]);
        }
      });
    return out;
  }
  // items back into the stored value
  function build(key, map) {
    var s = kind(key), out;
    if (s === 'text') return map.has('') ? map.get('').v : '';
    if (s === 'one') return map.has('') ? map.get('').v : null;
    if (s === 'list') return Array.from(map.values(), function (x) { return x.v; });
    out = Object.create(null);
    map.forEach(function (x, id) {
      if (s === 'map1') return void (out[id] = x.v);
      var i = id.indexOf(SEP), a = id.slice(0, i), b = id.slice(i + 1);
      if (s === 'map2') (out[a] = out[a] || Object.create(null))[b] = x.v;
      else {
        out[a] = out[a] || [];
        if (b) out[a].push(x.v);
      }
    });
    return out;
  }
  // what a device remembers about a value it has synced: { id: fingerprint }
  function slim(key, value) {
    var out = Object.create(null);
    items(key, value).forEach(function (x, id) { out[id] = x.f; });
    return out;
  }
  function isList(key) {
    var s = kind(key);
    return s === 'list' || s === 'lists';
  }
  // did the entries both sides know end up in another order
  function moved(ids, baseIds) {
    var inBase = new Set(baseIds), here = new Set(ids);
    return ids.filter(function (x) { return inBase.has(x); }).join('\r') !== baseIds.filter(function (x) { return here.has(x); }).join('\r');
  }
  // what changed here since base, small enough to send with a save: c lists every changed, added (null) or removed item with the fingerprint it had, o says the order changed, all means this device has no record of an earlier sync
  function delta(key, value, base) {
    if (!base) return { all: 1 };
    var now = items(key, value), c = Object.create(null), n = 0;
    now.forEach(function (x, id) {
      if (base[id] !== x.f) {
        c[id] = base[id] === undefined ? null : base[id];
        n++;
      }
    });
    Object.keys(base).forEach(function (id) {
      if (!now.has(id)) {
        c[id] = base[id];
        n++;
      }
    });
    var o = isList(key) && moved(Array.from(now.keys()), Object.keys(base)) ? 1 : 0;
    return n || o ? { c: c, o: o } : null;
  }
  // the other way round: what the sender started from
  function baseOf(key, value, d) {
    var out = Object.create(null);
    if (!d || !plain(d.c)) return out;
    items(key, value).forEach(function (x, id) {
      var was = Object.prototype.hasOwnProperty.call(d.c, id) ? d.c[id] : x.f;
      if (typeof was === 'string') out[id] = was;
    });
    Object.keys(d.c).forEach(function (id) { if (typeof d.c[id] === 'string') out[id] = d.c[id]; });
    return out;
  }
  // puts the kept entries in order: one side's order is the frame and an entry only the other side has goes after the entry it followed there, an edited entry takes the place of the one it was before, entries added on both sides go one after the other
  // the entries are a chain (each one knows the next), so a very long list does not take the square of its length
  function order(keep, frame, other, base) {
    var next = new Map(), have = new Set(frame), theirs = new Set(other), first = {}, prev = first, last = first, out = [];
    frame.forEach(function (id) {
      next.set(last, id);
      last = id;
    });
    function removed(id) { return id !== undefined && !theirs.has(id) && base[id] !== undefined; }
    function added(id) { return id !== undefined && !theirs.has(id) && base[id] === undefined; }
    other.forEach(function (id) {
      if (!have.has(id)) {
        if (!keep.has(id)) return;
        var skip = removed(next.get(prev)) ? removed : added;
        while (skip(next.get(prev))) prev = next.get(prev);
        next.set(id, next.get(prev));
        next.set(prev, id);
        have.add(id);
      }
      prev = id;
    });
    for (var id = next.get(first); id !== undefined; id = next.get(id)) if (keep.has(id)) out.push(id);
    return out;
  }
  // joins two copies, saved is the one already stored, mine the one being added, base ({ id: fingerprint } or null) what mine started from, an item only one side touched takes that side, when both touched it differently the saved one stays (opts.mine: mine stays), an edit beats a removal, and the version not used is returned in clashes: [{ id, kept, other }], other is missing when that side had removed it
  function merge(key, saved, mine, base, opts) {
    opts = opts || {};
    base = base || Object.create(null);
    var S = items(key, saved), M = items(key, mine), keep = new Map(), clashes = [];
    new Set(Array.from(S.keys()).concat(Array.from(M.keys()))).forEach(function (id) {
      var s = S.get(id), m = M.get(id), b = base[id], sf = s && s.f, mf = m && m.f;
      if (sf === mf || mf === b) return void (s && keep.set(id, s));
      if (sf === b) return void (m && keep.set(id, m));
      var win = !s ? m : !m ? s : opts.mine ? m : s, lose = win === s ? m : s, c = { id: id, kept: win.v };
      if (lose) c.other = lose.v;
      keep.set(id, win);
      if (!/(^|\n)__/.test(id)) clashes.push(c); // names starting with __ are the reader's own bookkeeping, not something a person made
    });
    if (isList(key)) {
      var si = Array.from(S.keys()), mi = Array.from(M.keys()), mineMoved = opts.moved === undefined ? moved(mi, Object.keys(base)) : opts.moved;
      // the saved order stays unless only this side moved things
      var ids = mineMoved && (opts.moved || !moved(si, Object.keys(base))) ? order(keep, mi, si, base) : order(keep, si, mi, base);
      keep = new Map(ids.map(function (id) { return [id, keep.get(id)]; }));
    }
    return { value: build(key, keep), clashes: clashes };
  }
  // a save as the servers do it: what is stored, what came in, and the delta that came with it, null when this key or these values are not merged item by item
  function mergeSave(key, saved, incoming, d) {
    if (!plain(d) || !shapeOf(key) || !valid(key, incoming)) return null;
    if (saved === null || saved === undefined || !valid(key, saved)) return { value: incoming, clashes: [] };
    return merge(key, saved, incoming, d.all ? null : baseOf(key, incoming, d), { moved: !d.all && d.o === 1 });
  }
  // a save whose answer never arrived may or may not have been stored: item by item, what the server holds says which
  function settle(entry, remote) {
    var b = Object.assign(Object.create(null), entry && entry.b), s = entry && entry.s;
    if (!s) return entry && entry.b ? b : null;
    Object.keys(Object.assign({}, b, s)).forEach(function (id) {
      if (remote[id] !== s[id]) return;
      if (s[id] === undefined) delete b[id];
      else b[id] = s[id];
    });
    return b;
  }
  // sets (or with undefined removes) one item
  function put(key, value, id, v) {
    var map = items(key, value);
    if (v === undefined) map.delete(id);
    else map.set(id, { v: v });
    return build(key, map);
  }

  // text typed in one place while the same text was changed in another: changes in different parts are joined, changes to the same part are both kept one under the other
  var DIVIDER = '\n\n— other version —\n';
  function edges(a, b) {
    var p = 0, s = 0, max = Math.min(a.length, b.length);
    while (p < max && a[p] === b[p]) p++;
    while (s < max - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    return [p, s];
  }
  function mergeText(base, mine, theirs) {
    if (mine === theirs || theirs === base) return mine;
    if (mine === base) return theirs;
    if (!theirs.trim() || mine.indexOf(theirs) >= 0) return mine;
    if (!mine.trim() || theirs.indexOf(mine) >= 0) return theirs;
    var m = edges(base, mine), t = edges(base, theirs), n = base.length;
    // [start, end) of the changed part of the base on each side
    if (n - m[1] < t[0]) return mine.slice(0, mine.length - m[1]) + theirs.slice(n - m[1]);
    if (n - t[1] < m[0]) return theirs.slice(0, theirs.length - t[1]) + mine.slice(n - t[1]);
    return mine + DIVIDER + theirs;
  }
  // tells every field on this page that a stored value was written here (the storage event only reaches other tabs)
  function changed(key) {
    if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('iyun:stored', { detail: { key: key } }));
  }
  // keeps a text field and its stored text in step with other tabs, everything typed is stored at once, so what another tab stores can be shown straight away, and if both changed it in the same moment both versions stay in the text, key() names the stored key, get() reads the text, set(text) stores it
  function field(area, o) {
    var seen = '', composing = false;
    function show(text) {
      var old = area.value;
      if (old === text) return;
      var a = area.selectionStart, b = area.selectionEnd, e = edges(old, text), active = area.ownerDocument.activeElement === area;
      function at(i) {
        return i <= e[0] ? i : Math.max(e[0], text.length - (old.length - i));
      }
      area.value = text;
      if (active) area.setSelectionRange(at(a), at(b));
    }
    function store(text) {
      o.set(text);
      if (o.get() === text) {
        seen = text;
        changed(o.key());
      }
    }
    function load() {
      seen = o.get();
      show(seen);
    }
    function refresh() {
      if (!area.isConnected) return stop();
      if (composing) return;
      var now = o.get();
      if (now === seen) return;
      if (area.value === seen) {
        seen = now;
        show(now);
      } else typed(); // text that could not be stored yet
    }
    function typed() {
      var now = o.get();
      // the text under an open composition cannot be replaced, so joining waits for its end
      if (composing && now !== seen) return;
      var text = now === seen ? area.value : mergeText(seen, area.value, now);
      store(text);
      if (!composing) show(text);
    }
    function onStorage(e) {
      if (e.key === null || e.key === o.key()) refresh();
    }
    function onStored(e) {
      if (e.detail && e.detail.key === o.key()) refresh();
    }
    function onStart() { composing = true; }
    function onEnd() {
      composing = false;
      typed();
    }
    function stop() {
      root.removeEventListener('storage', onStorage);
      root.removeEventListener('iyun:stored', onStored);
      root.removeEventListener('pageshow', refresh);
    }
    area.addEventListener('input', typed);
    area.addEventListener('focus', refresh);
    area.addEventListener('compositionstart', onStart);
    area.addEventListener('compositionend', onEnd);
    root.addEventListener('storage', onStorage);
    root.addEventListener('iyun:stored', onStored);
    root.addEventListener('pageshow', refresh);
    load();
    return { load: load, refresh: refresh };
  }

  // two tabs that save in the same instant: a tab may not see the other's write yet, so the whole value it stores puts the other's change back to how it was, so each save also tells the other tabs what it started from and what it wrote, and once storage has settled every tab checks that all of those changes are in it
  var KEEP = 10000, // how long a save is remembered, in ms
    QUIET = 80, // no save for this long means storage has had time to reach every tab
    AGAIN = 500,
    OLD = 2000; // every tab has heard of a save by now
  var log = Object.create(null), timers = Object.create(null), me = Math.random().toString(36).slice(2), lastAt = 0, channel;
  function joined(key) {
    return /^(list|lists|map1|map2)$/.test(kind(key) || '');
  }
  function owner() {
    return root.localStorage.getItem('iyun.cloud.owner');
  }
  function parse(key, raw) {
    try {
      var v = JSON.parse(raw);
      return valid(key, v) ? v : undefined;
    } catch (e) {
      return undefined;
    }
  }
  // the saves in the order they were made
  function remember(e) {
    var list = (log[e.key] = log[e.key] || []), i = list.length;
    e.got = Date.now();
    while (i && (list[i - 1].at > e.at || (list[i - 1].at === e.at && list[i - 1].by > e.by))) i--;
    list.splice(i, 0, e);
    if (isList(e.key)) for (i = list.length - 1; i > 0; i--) if (e.got - list[i].got > OLD) fold(e.key, list, i);
  }
  // long typing in one block becomes one save, only once nothing made in between can still arrive, the joined save keeps what was removed on the way b/c another tab may have stored that step
  function fold(key, list, i) {
    var a = list[i - 1], b = list[i];
    if (a.by !== b.by || a.owner !== b.owner) return;
    var was = slim(key, a.value), now = slim(key, b.value), base = Object.assign(Object.create(null), a.base);
    if (canon(was) !== canon(b.base)) return;
    Object.keys(was).forEach(function (id) { if (now[id] === undefined) base[id] = was[id]; });
    Object.keys(now).forEach(function (id) { if (was[id] === undefined) delete base[id]; });
    b.base = base;
    list.splice(i - 1, 1);
  }
  function later(key, ms) {
    if (!timers[key]) timers[key] = root.setTimeout(function () {
      timers[key] = 0;
      check(key);
    }, ms);
  }
  function forget(key) {
    delete log[key];
  }
  function check(key) {
    if (!log[key]) return;
    var now = Date.now(), who = owner(), raw = root.localStorage.getItem(key), stored = raw === null ? undefined : parse(key, raw);
    // a value that was taken away (sign-out, account change, delete my data) is never brought back
    if (stored === undefined) return forget(key);
    var list = (log[key] = log[key].filter(function (e) { return e.owner === who; }));
    // forgotten oldest first: a removal must not be forgotten before the save that added the item
    while (list.length && now - list[0].got >= KEEP) list.shift();
    if (!list.some(function (e) { return e.by !== list[0].by; })) {
      if (!list.length) forget(key);
      return;
    }
    if (list.some(function (e) { return now - e.got < QUIET; })) return later(key, QUIET);
    var want = list.reduce(function (v, e) { return merge(key, v, e.value, e.base, { mine: true }).value; }, stored);
    if (canon(slim(key, want)) !== canon(slim(key, stored))) {
      try {
        root.localStorage.setItem(key, JSON.stringify(want));
      } catch (e) {
        return;
      }
      // the page shows it the way it shows any change from another tab
      root.dispatchEvent(new root.StorageEvent('storage', { key: key, oldValue: raw, newValue: JSON.stringify(want), storageArea: root.localStorage }));
    }
    later(key, AGAIN);
  }
  function listen() {
    if (channel !== undefined) return;
    channel = null;
    try {
      channel = new root.BroadcastChannel('iyun.saves');
      channel.onmessage = function (m) {
        var e = m.data;
        if (!e || !joined(e.key) || !valid(e.key, e.value) || !plain(e.base) || typeof e.at !== 'number') return;
        lastAt = Math.max(lastAt, e.at); // a save made after hearing of this one counts as later
        remember(e);
        later(e.key, QUIET);
      };
      root.addEventListener('storage', function (ev) {
        if (ev.key === null) log = Object.create(null);
        else if (ev.newValue === null) forget(ev.key);
        else if (log[ev.key]) later(ev.key, QUIET);
      });
    } catch (e) {} // without the channel a save works as before, only this check is missing
  }
  // stores a value a page has just read and changed, throws when storage is full or blocked like setItem does
  function save(key, text) {
    var store = root.localStorage;
    if (!joined(key)) return store.setItem(key, text);
    var was = store.getItem(key);
    store.setItem(key, text);
    listen();
    if (!channel || was === text) return;
    var value = parse(key, text), old = was === null ? undefined : parse(key, was);
    // what was there could not be read, so there is nothing to compare with
    if (value === undefined || (was !== null && old === undefined)) return forget(key);
    var base = slim(key, old);
    if (!isList(key)) {
      // a map is as large as everything ever marked, only what changed is sent
      var d = delta(key, value, base), now = items(key, value), part = new Map();
      if (!d) return;
      base = Object.create(null);
      Object.keys(d.c).forEach(function (id) {
        if (d.c[id] !== null) base[id] = d.c[id];
        if (now.has(id)) part.set(id, now.get(id));
      });
      value = build(key, part);
    }
    lastAt = Math.max(Date.now(), lastAt + 1);
    var e = { key: key, at: lastAt, by: me, owner: owner(), base: base, value: value };
    remember(e);
    try {
      channel.postMessage({ key: key, at: e.at, by: me, owner: e.owner, base: base, value: value });
    } catch (err) {}
    later(key, QUIET);
  }
  if (root.document && root.BroadcastChannel) listen();

  var api = {
    shapeOf: shapeOf, valid: valid, canon: canon, items: items, build: build, slim: slim, delta: delta, merge: merge, mergeSave: mergeSave, settle: settle, put: put,
    mergeText: mergeText, DIVIDER: DIVIDER, field: field, changed: changed, save: save,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_ITEMS = api;
})(typeof window !== 'undefined' ? window : globalThis);
