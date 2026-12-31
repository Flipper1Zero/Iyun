// the browser side of per-note sync (docs/NOTES-SYNC.md): looks at every note on this device, sends the ones that changed, takes the ones other devices changed, and when two devices changed the same note it keeps both versions until the reader chooses, cloud.js runs it as part of every sync, the editors keep writing localStorage the way they always did, so nothing about typing a note changed
(function (root) {
  'use strict';
  var N = typeof module !== 'undefined' && module.exports ? require('./notes-items.js') : root.IYUN_NOTE_ITEMS;
  // device-only bookkeeping: for each note the revision this device last saw and what the saved value looked like then, plus the notes waiting for a decision, it is set aside per account like other private data (cloud.js LOCAL_PRIVATE), so one account's open conflicts never show for another
  var SIDE = 'iyun.notesync.v1';
  var BATCH = 40;

  var fp = N.fp;
  function uuid(c) {
    return c && c.randomUUID ? c.randomUUID() : 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }

  // deps: storage (localStorage), request(route, options) -> parsed json, throws on a failed request w/ .status, assertOwner() throws when the account on this browser changed, locks (navigator.locks, optional), editing() true while the reader is typing in a field, now()
  function create(deps) {
    var storage = deps.storage,
      now = deps.now || Date.now;

    function readJSON(key, fallback) {
      try {
        var v = JSON.parse(storage.getItem(key));
        return v == null ? fallback : v;
      } catch (e) {
        return fallback;
      }
    }
    function load() {
      var s = readJSON(SIDE, null);
      if (!s || typeof s !== 'object' || s.v !== 1) s = { v: 1 };
      s.items = s.items && typeof s.items === 'object' ? s.items : {};
      s.conflicts = s.conflicts && typeof s.conflicts === 'object' ? s.conflicts : {};
      s.refused = s.refused && typeof s.refused === 'object' ? s.refused : {};
      if (!s.writer) s.writer = uuid(root.crypto);
      return s;
    }
    function save(s) {
      // a failed request can also return after sign out
      deps.assertOwner();
      try {
        storage.setItem(SIDE, JSON.stringify(s));
        return true;
      } catch (e) {
        return false;
      }
    }

    // every note on this device as a Map id -> value
    function localItems() {
      var out = new Map(),
        keys = [],
        i;
      for (i = 0; i < storage.length; i++) keys.push(storage.key(i));
      keys.forEach(function (key) {
        if (!N.isNoteKey(key)) return;
        N.explode(key, readJSON(key, null)).forEach(function (it) {
          out.set(it.id, it.value);
        });
      });
      return out;
    }
    // puts one note (value) on this device, or takes it off (null), always starting from what is stored right now so a note another tab changed a moment ago is not overwritten by an old in-memory copy
    function setLocal(id, value) {
      var kind = N.kindOfId(id),
        key = N.keyOfItem(id),
        cur,
        d;
      if (kind === 'bk') {
        if (value == null) storage.removeItem(key);
        else storage.setItem(key, JSON.stringify(value));
        return;
      }
      cur = readJSON(key, {});
      if (!cur || typeof cur !== 'object' || Array.isArray(cur)) cur = {};
      if (kind === 'daf') {
        d = id.slice(4);
        if (value == null) delete cur[d];
        else cur[d] = value;
      } else {
        var nid = id.slice(3);
        Object.keys(cur).forEach(function (day) {
          if (!Array.isArray(cur[day])) return;
          cur[day] = cur[day].filter(function (n) {
            return !(n && n.id === nid);
          });
          if (!cur[day].length) delete cur[day];
        });
        if (value != null) (cur[value.dafId] = cur[value.dafId] || []).push(value);
      }
      if (Object.keys(cur).length) storage.setItem(key, JSON.stringify(cur));
      else storage.removeItem(key);
    }

    function track(s, it) {
      s.items[it.id] = { rev: it.rev, sv: it.deleted ? 'del' : fp(it.value) };
    }
    function holdConflict(s, it, local) {
      s.conflicts[it.id] = { rev: it.rev, saved: { value: it.deleted ? null : it.value, deleted: !!it.deleted }, alts: it.alts || [], at: now() };
      // this device's own version is among the ones the server keeps, so it counts as seen, if the reader settles it somewhere else this copy is then replaced like any other note that did not change here
      s.items[it.id] = { rev: it.rev, sv: local === undefined ? 'del' : fp(local) };
    }
    function liveConflicts(s) {
      return Object.keys(s.conflicts);
    }
    function fire(s, before) {
      var n = liveConflicts(s).length;
      if (n !== before && root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('iyun:notesconflicts', { detail: { count: n } }));
    }

    // one pass: ask for the account's notes, take what other devices changed, send what this one did, returns { changed } (true when notes on this device were replaced by newer ones)
    async function cycle() {
      var s = load(),
        before = liveConflicts(s).length,
        changed = false;
      deps.assertOwner();
      var reply = await deps.request('notes');
      deps.assertOwner();
      var server = new Map((reply.items || []).map(function (x) { return [x.id, x]; })),
        local = localItems(),
        ids = new Set([...server.keys(), ...local.keys(), ...Object.keys(s.items)]),
        typing = deps.editing ? deps.editing() : false,
        ops = [];
      ids.forEach(function (id) {
        var R = server.get(id),
          T = s.items[id],
          L = local.get(id),
          lfp = L === undefined ? 'del' : fp(L);
        if (R && R.alts && R.alts.length) {
          // two versions are waiting for a decision: nothing here is replaced until the reader picks, a version only this device has (typed here, or never sent) still goes up so it is kept with the others
          var known = [R.deleted ? 'del' : fp(R.value)].concat(R.alts.map(function (a) { return a.deleted ? 'del' : fp(a.value); }));
          if (known.indexOf(lfp) < 0 && !(T && T.sv === lfp)) ops.push({ id: id, base: T ? T.rev : 0, value: L, deleted: L === undefined });
          else holdConflict(s, R, L);
          return;
        }
        if (s.conflicts[id]) delete s.conflicts[id];
        var dirty = T ? lfp !== T.sv : L !== undefined,
          refused = s.refused[id];
        if (refused && refused.fp !== lfp) delete s.refused[id];
        else if (refused) return;
        if (!R) {
          // the server holds no such note: forget what we knew, and send a note that is only here
          if (T) delete s.items[id];
          if (L !== undefined) ops.push({ id: id, base: 0, value: L });
          return;
        }
        var rsv = R.deleted ? 'del' : fp(R.value);
        if (!dirty || lfp === rsv) {
          if (!T || R.rev !== T.rev || T.sv !== rsv) {
            if (lfp !== rsv) {
              // newer on the server, nothing here changed since this device last saw it
              if (typing) return;
              setLocal(id, R.deleted ? null : R.value);
              changed = true;
            }
          }
          track(s, R);
          return;
        }
        ops.push({ id: id, base: T ? T.rev : 0, value: L, deleted: L === undefined });
      });
      var sent = ops.map(function (o) { return o.id; });
      for (var i = 0; i < ops.length; i += BATCH) {
        var part = ops.slice(i, i + BATCH);
        var res;
        try {
          res = await deps.request('notes', {
            method: 'POST',
            body: JSON.stringify({ ops: part.map(function (o) { return Object.assign({ writer: s.writer }, o); }) }),
          });
        } catch (e) {
          save(s);
          fire(s, before);
          throw e;
        }
        deps.assertOwner();
        (res.results || []).forEach(function (r, j) {
          var o = part[j];
          if (!o) return;
          if (r.status === 'ok' || r.status === 'noop') {
            if (r.item) track(s, r.item);
            if (s.conflicts[o.id] && r.item && !(r.item.alts || []).length) delete s.conflicts[o.id];
          } else if (r.status === 'conflict') {
            holdConflict(s, r.item, o.deleted ? undefined : o.value);
          } else if (r.status === 'full' && r.item) {
            holdConflict(s, r.item, o.deleted ? undefined : o.value);
          } else if (r.status === 'invalid' || r.status === 'limit') {
            s.refused[o.id] = { fp: o.deleted ? 'del' : fp(o.value), msg: r.error || 'The server refused this note.' };
          }
        });
      }
      save(s);
      fire(s, before);
      return { changed: changed, sent: sent };
    }

    function run() {
      var go = function () {
        return cycle();
      };
      // one pass at a time across tabs, a tab that cannot get the lock just skips this round
      if (deps.locks && deps.locks.request) return deps.locks.request('iyun-notes-sync', { ifAvailable: true }, function (lock) { return lock ? go() : { changed: false, sent: [] }; });
      return go();
    }

    // the notes waiting for a decision, for the page that shows them: every version side by side, this device's copy included
    function conflicts() {
      var s = load(),
        local = localItems();
      return liveConflicts(s).map(function (id) {
        var c = s.conflicts[id],
          versions = [],
          seen = {};
        function add(label, v, deleted, at) {
          var k = deleted ? 'del' : fp(v);
          if (seen[k]) return;
          seen[k] = 1;
          versions.push({ label: label, value: deleted ? null : v, deleted: !!deleted, at: at || 0 });
        }
        var mine = local.get(id);
        add('This device', mine, mine === undefined, 0);
        add('Saved in your account', c.saved.value, c.saved.deleted, 0);
        c.alts.forEach(function (a) {
          add('Another device', a.value, a.deleted, a.at);
        });
        return { id: id, kind: N.kindOfId(id), rev: c.rev, versions: versions };
      });
    }
    // the reader's choice: value (string, or a note object for phrase notes) to keep, or deleted:true, sent against the revision they were looking at, only after the account has it is anything on this device replaced and the other versions let go
    function stale(message) {
      return Object.assign(new Error(message), { stale: true });
    }
    function resolve(id, choice) {
      function apply() { return settle(id, choice); }
      if (deps.locks && deps.locks.request) return deps.locks.request('iyun-notes-sync', apply);
      return apply();
    }
    async function settle(id, choice) {
      deps.assertOwner();
      var s = load(),
        c = s.conflicts[id];
      if (!c) throw stale('This note no longer needs a decision.');
      var original = N.canon(localItems().get(id));
      if (choice && choice.shown && (choice.shown.rev !== c.rev ||
          N.canon(choice.shown.local) !== original)) {
        throw stale('This note changed again. Check the new versions before deciding.');
      }
      var del = !!(choice && choice.deleted);
      if (!del) {
        var bad = N.check(id, choice.value);
        if (bad) throw new Error(bad);
      }
      deps.assertOwner();
      // use a separate writer so typing during the request cannot count as a retry of the resolution
      var res = await deps.request('notes', {
        method: 'POST',
        body: JSON.stringify({ ops: [{ id: id, base: c.rev, value: del ? undefined : choice.value, deleted: del, resolve: true, writer: uuid(root.crypto) }] }),
      });
      deps.assertOwner();
      // reload the side record to retain unrelated changes on browsers without web locks
      s = load();
      if (!s.conflicts[id] || s.conflicts[id].rev !== c.rev ||
          N.canon(localItems().get(id)) !== original) {
        throw stale('This device changed during the save. Sync again to compare the latest versions.');
      }
      var r = (res.results || [])[0] || {};
      if (r.status === 'stale') {
        // it changed again since the reader looked, show the newest versions instead of applying an old choice
        if (r.item) holdConflict(s, r.item, localItems().get(id));
        save(s);
        throw stale('This note changed again. Look at the versions once more.');
      }
      if (r.status !== 'ok' || !r.item) throw new Error(r.error || 'The note could not be saved. Nothing was changed.');
      var before = liveConflicts(s).length;
      setLocal(id, del ? null : choice.value);
      delete s.conflicts[id];
      track(s, r.item);
      save(s);
      fire(s, before);
      return true;
    }
    return { sync: run, conflicts: conflicts, resolve: resolve, _local: localItems, _state: load };
  }

  var api = { create: create, SIDE: SIDE, fp: fp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_NOTES_SYNC = api;
})(typeof window !== 'undefined' ? window : globalThis);
