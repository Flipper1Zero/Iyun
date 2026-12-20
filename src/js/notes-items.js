// notes are synced one item at a time (see docs/NOTES-SYNC.md), this file holds what the browser and both servers must agree on: which stored values are notes, how a stored value splits into items w/ stable ids, how items go back into the stored shape, and the one function that decides what a write does to the saved copy, no dom, no storage, so it runs in the page, in node and in the worker
(function (root) {
  'use strict';
  var DAF_KEY = 'iyun.daf.notes', // { dafId: text }
    PN_KEY = 'iyun.daf.pnotes.v1', // { dafId: [ { id, dafId, ... } ] }
    BOOK_KEY = /^iyun\.book\.(.+)\.([^.]+)\.(notes|writer)$/; // one string per key
  var MAX_ID = 220,
    MAX_TEXT = 60000, // a note body, same order as what the editors allow
    MAX_ALTS = 8, // unresolved versions kept per note
    MAX_ITEMS = 6000; // notes per account

  // which kind of note a stored key holds, or null
  function kindOfKey(key) {
    if (key === DAF_KEY) return 'daf';
    if (key === PN_KEY) return 'pn';
    if (typeof key === 'string' && key.length <= 150 && BOOK_KEY.test(key)) return 'bk';
    return null;
  }
  function isNoteKey(key) {
    return kindOfKey(key) !== null;
  }
  // ids are plain strings, the prefix says what shape the value has: daf:<dafId> (text), pn:<noteId> (object), bk:<storage key> (text)
  function kindOfId(id) {
    if (typeof id !== 'string' || id.length < 4 || id.length > MAX_ID || /[\x00-\x1f]/.test(id)) return null;
    var k = id.slice(0, id.indexOf(':'));
    return k === 'daf' || k === 'pn' || k === 'bk' ? k : null;
  }
  function plain(o) {
    return o && typeof o === 'object' && !Array.isArray(o);
  }
  var BAD = { __proto__: 1, constructor: 1, prototype: 1 };
  // a stored value as items [{id, value}], blank notes are no items, a value of the wrong shape gives none
  function explode(key, stored) {
    var kind = kindOfKey(key),
      out = [];
    if (kind === 'bk') {
      if (typeof stored === 'string' && stored.trim()) out.push({ id: 'bk:' + key, value: stored });
    } else if (kind === 'daf') {
      if (!plain(stored)) return out;
      Object.keys(stored).forEach(function (d) {
        if (BAD[d] || typeof stored[d] !== 'string' || !stored[d].trim() || ('daf:' + d).length > MAX_ID) return;
        out.push({ id: 'daf:' + d, value: stored[d] });
      });
    } else if (kind === 'pn') {
      if (!plain(stored)) return out;
      Object.keys(stored).forEach(function (d) {
        if (BAD[d] || !Array.isArray(stored[d])) return;
        stored[d].forEach(function (n) {
          if (!plain(n) || typeof n.id !== 'string' || !n.id || ('pn:' + n.id).length > MAX_ID) return;
          // the note carries its daf, so a note kept under the wrong key still lands on its own daf
          out.push({ id: 'pn:' + n.id, value: Object.assign({}, n, { dafId: typeof n.dafId === 'string' && n.dafId ? n.dafId : d }) });
        });
      });
    }
    return out;
  }
  // the stored key an item lives under
  function keyOfItem(id, value) {
    var kind = kindOfId(id);
    if (kind === 'daf') return DAF_KEY;
    if (kind === 'pn') return PN_KEY;
    if (kind === 'bk') return id.slice(3);
    return null;
  }
  // items (live ones only) back into the stored value of one key
  function assemble(key, items) {
    var kind = kindOfKey(key);
    if (kind === 'bk') {
      var it = items.filter(function (x) { return x.id === 'bk:' + key; })[0];
      return it ? it.value : null;
    }
    var out = {};
    if (kind === 'daf') {
      items.forEach(function (x) {
        if (x.id.indexOf('daf:') === 0) out[x.id.slice(4)] = x.value;
      });
    } else if (kind === 'pn') {
      items.forEach(function (x) {
        if (x.id.indexOf('pn:') !== 0 || !plain(x.value)) return;
        var d = x.value.dafId;
        (out[d] = out[d] || []).push(x.value);
      });
      Object.keys(out).forEach(function (d) {
        out[d].sort(function (a, b) {
          return String(a.created || '') < String(b.created || '') ? -1 : String(a.created || '') > String(b.created || '') ? 1 : a.id < b.id ? -1 : 1;
        });
      });
    }
    return out;
  }
  // json with sorted keys, so two equal values compare equal whatever order their keys came in
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (plain(v))
      return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  // an item's value is acceptable when it has the shape its id says and stays under the size limit, returns an error message or null
  function check(id, value) {
    var kind = kindOfId(id);
    if (!kind) return 'Invalid note id.';
    if (kind === 'pn') {
      if (!plain(value) || typeof value.id !== 'string' || 'pn:' + value.id !== id || typeof value.dafId !== 'string' || !value.dafId)
        return 'Invalid note.';
    } else if (typeof value !== 'string' || !value.trim()) return 'Invalid note.';
    if (canon(value).length > MAX_TEXT) return 'This note is too long to sync.';
    return null;
  }
  // a short fingerprint of a value, two equal values give the same one whatever the order of their keys
  function fp(value) {
    var s = canon(value),
      h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return s.length + ':' + h.toString(36);
  }
  function same(a, b) {
    return !!a.deleted === !!b.deleted && (a.deleted || canon(a.value) === canon(b.value));
  }

  // the one rule for a write, cur is what the server holds (null when it holds nothing), w is {base, value, deleted, resolve, writer}: base is the revision the writer last saw, writers never pick revisions, the server counts them, results:
  //   ok       the write applied (next is the new saved copy)
  //   noop     the saved copy already says this (a retry, or two devices that typed the same), nothing changes
  //   conflict the writer was behind and the saved copy differs: the saved copy stays, the write is kept next to it as an unresolved version
  //   stale    a resolution that was made against an older revision, nothing changes, the writer must look again
  //   full     too many unresolved versions to keep another
  function decide(cur, w, now) {
    var del = !!w.deleted,
      val = del ? null : w.value;
    if (!cur) return { status: 'ok', next: { rev: 1, value: val, deleted: del, alts: [], writer: w.writer || '', wbase: w.base | 0, updatedAt: now } };
    var alts = cur.alts || [];
    if (w.resolve) {
      if ((w.base | 0) !== cur.rev) return { status: 'stale', next: cur };
      return { status: 'ok', next: { rev: cur.rev + 1, value: val, deleted: del, alts: [], writer: w.writer || '', wbase: w.base | 0, updatedAt: now } };
    }
    if (same(cur, { value: val, deleted: del })) return { status: 'noop', next: cur };
    // the writer's own earlier write got through but its answer was lost: it is still building on the same base, so this is the next step of one line of edits, not a second device
    var ownRetry = w.writer && cur.writer === w.writer && (w.base | 0) === (cur.wbase | 0) && (w.base | 0) < cur.rev;
    if ((w.base | 0) === cur.rev || ownRetry)
      return { status: 'ok', next: { rev: cur.rev + 1, value: val, deleted: del, alts: alts, writer: w.writer || '', wbase: ownRetry ? cur.wbase : w.base | 0, updatedAt: now } };
    for (var i = 0; i < alts.length; i++) if (same(alts[i], { value: val, deleted: del })) return { status: 'noop', next: cur };
    // a device keeps one open version, typing on after a clash replaces its own earlier version instead of piling up more
    var mine = -1;
    if (w.writer) for (var j = 0; j < alts.length; j++) if (alts[j].writer === w.writer) mine = j;
    if (mine < 0 && alts.length >= MAX_ALTS) return { status: 'full', next: cur };
    var entry = { value: val, deleted: del, base: w.base | 0, at: now, writer: w.writer || '' };
    var kept = mine < 0 ? alts.concat([entry]) : alts.map(function (a, k) { return k === mine ? entry : a; });
    return { status: 'conflict', next: { rev: cur.rev + 1, value: cur.value, deleted: cur.deleted, alts: kept, writer: cur.writer, wbase: cur.wbase, updatedAt: now } };
  }

  var api = {
    DAF_KEY: DAF_KEY, PN_KEY: PN_KEY, BOOK_KEY: BOOK_KEY, MAX_ALTS: MAX_ALTS, MAX_ITEMS: MAX_ITEMS, MAX_TEXT: MAX_TEXT,
    kindOfKey: kindOfKey, isNoteKey: isNoteKey, kindOfId: kindOfId, explode: explode, keyOfItem: keyOfItem, assemble: assemble,
    canon: canon, fp: fp, check: check, same: same, decide: decide,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_NOTE_ITEMS = api;
})(typeof window !== 'undefined' ? window : globalThis);
