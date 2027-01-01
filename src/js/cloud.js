// client for the optional sync server (server.js), it signs the user in, keeps this browser's iyun.* storage in step with the account, relays live events, and builds the group and discussion panels, on a static host every call fails quietly and the site runs on its own, locally, exposed as window.IYUN_CLOUD
(function () {
  'use strict';
  const cloud = {
    available: false,
    ai: false,
    classrooms: false,
    sheetQuestions: false,
    coTeachers: false,
    grades: false,
    user: null,
    events: null,
    ready: null,
    storageBlocked: false,
  };
  // how often a signed-in page pushes its changes and pulls everyone else's
  const SYNC_INTERVAL_MS = 8000;
  // set once the server has answered (or not) this session, so other pages can skip the probe
  const PROBE_KEY = 'iyun.cloud.probe';
  // the raw localStorage text we last saw on the server for each key, push() compares against it, so only changed keys are sent
  const snapshots = new Map();
  // a short fingerprint of what this device last saw on the server for each key, kept in localStorage so a reload still knows which local values changed after the last sync, a note deleted or a draft cleared just before a reload is sent up instead of being replaced by the older server copy (X04)
  const SYNCED_KEY = 'iyun.cloud.synced';
  // when this device and the server both changed a key, the server copy wins as before and this device's version is kept here so it is not lost
  const KEPT_KEY = 'iyun.cloud.kept';
  let syncedDirty = false;
  function fingerprint(raw) {
    let h = 0x811c9dc5;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return raw.length + ':' + h.toString(36);
  }
  // the same value can be stored as raw text here and as parsed json on the server, so both sides are compared in the form the server gives back
  function canonical(raw) {
    try {
      return JSON.stringify(JSON.parse(raw));
    } catch {
      return JSON.stringify(raw);
    }
  }
  function loadSynced(owner) {
    try {
      const data = JSON.parse(localStorage.getItem(SYNCED_KEY));
      return data && data.owner === owner && data.keys && typeof data.keys === 'object' ? data.keys : {};
    } catch {
      return {};
    }
  }
  function saveSynced() {
    syncedDirty = false;
    let owner = null;
    try {
      owner = localStorage.getItem('iyun.cloud.owner');
    } catch {}
    if (!owner || !snapshots.size) return;
    const keys = loadSynced(owner);
    for (const [k, raw] of snapshots) if (typeof raw === 'string') keys[k] = fingerprint(canonical(raw));
    try {
      localStorage.setItem(SYNCED_KEY, JSON.stringify({ owner, keys }));
    } catch {}
  }
  function setSnapshot(key, raw) {
    snapshots.set(key, raw);
    if (!syncedDirty) {
      syncedDirty = true;
      Promise.resolve().then(saveSynced);
    }
  }
  function keepLocalCopy(key, raw) {
    let kept = {};
    try {
      kept = JSON.parse(localStorage.getItem(KEPT_KEY)) || {};
    } catch {}
    kept[key] = { raw, at: Date.now() };
    const newest = Object.entries(kept).sort((a, b) => b[1].at - a[1].at).slice(0, 20);
    try {
      localStorage.setItem(KEPT_KEY, JSON.stringify(Object.fromEntries(newest)));
    } catch {}
    console.warn('Iyun kept this device\'s copy of ' + key + ' because the account copy also changed.');
  }
  // stored values that hold many small things (marks, collections, the sheet draft) are joined item by item (item-merge.js, docs/NOTES-SYNC.md): for each such key this device remembers the items it last saw on the server (b) and, while a save is out, the items it sent (s), so it can tell what changed here from what changed elsewhere
  const BASE_KEY = 'iyun.cloud.base';
  // items changed on two devices at once: [{ key, id, kept, other, at }], the version not used waits here until the reader has looked at it
  const CLASH_KEY = 'iyun.clashes.v1',
    MAX_CLASHES = 500;
  const M = () => window.IYUN_ITEMS;
  function itemValue(key, raw) {
    if (raw == null || !M() || !M().shapeOf(key)) return undefined;
    let v;
    try {
      v = JSON.parse(raw);
    } catch {
      return undefined;
    }
    return M().valid(key, v) ? v : undefined;
  }
  function loadBases() {
    try {
      const d = JSON.parse(localStorage.getItem(BASE_KEY));
      if (d && d.owner === localStorage.getItem('iyun.cloud.owner') && d.keys && typeof d.keys === 'object') return d.keys;
    } catch {}
    return {};
  }
  function setBase(key, entry) {
    const all = loadBases();
    if (JSON.stringify(all[key]) === JSON.stringify(entry)) return;
    all[key] = entry;
    try {
      localStorage.setItem(BASE_KEY, JSON.stringify({ owner: localStorage.getItem('iyun.cloud.owner'), keys: all }));
    } catch {
      // storage is full: an old record would make items that are new since then look untouched, no record at all only means both copies are joined
      try {
        delete all[key];
        localStorage.setItem(BASE_KEY, JSON.stringify({ owner: localStorage.getItem('iyun.cloud.owner'), keys: all }));
      } catch {
        localStorage.removeItem(BASE_KEY);
      }
    }
  }
  function loadClashes() {
    try {
      const l = JSON.parse(localStorage.getItem(CLASH_KEY));
      return Array.isArray(l) ? l.filter((c) => c && typeof c.key === 'string' && typeof c.id === 'string') : [];
    } catch {
      return [];
    }
  }
  function saveClashes(list) {
    if (list.length) localStorage.setItem(CLASH_KEY, JSON.stringify(list.slice(-MAX_CLASHES)));
    else localStorage.removeItem(CLASH_KEY);
    try {
      window.dispatchEvent(new CustomEvent('iyun:notesconflicts', { detail: {} }));
    } catch {}
  }
  // kept before anything on this device is replaced, so a full browser stops the merge instead of dropping a version
  function addClashes(key, found) {
    if (!found || !found.length) return;
    const list = loadClashes(),
      name = (c) => c.key + '\n' + c.id + '\n' + M().canon(c.other === undefined ? ['removed'] : c.other),
      have = new Set(list.map(name));
    for (const f of found) {
      const c = { key, id: f.id, kept: f.kept, at: Date.now() };
      if (f.other !== undefined) c.other = f.other;
      if (!have.has(name(c))) list.push(c);
      have.add(name(c));
    }
    saveClashes(list);
  }
  cloud.itemClashes = loadClashes;
  // the reader looked at a clash: take the version that was not used, or leave things as they are
  cloud.settleClash = async (shown, useOther) => {
    // found by what it is and not by its place, another tab may have settled one meanwhile
    const list = loadClashes(),
      index = list.findIndex((x) => JSON.stringify(x) === JSON.stringify(shown)),
      c = list[index];
    if (!c) return;
    if (useOther) {
      const now = itemValue(c.key, localStorage.getItem(c.key));
      if (now === undefined) throw Error('This item is no longer on this device.');
      M().save(c.key, JSON.stringify(M().put(c.key, now, c.id, c.other)));
      M().changed(c.key);
    }
    list.splice(index, 1);
    saveClashes(list);
    if (useOther && cloud.user) await cloud.sync();
  };
  // joins the server's copy into this device's, base is what this device last saw of it, returns true when the local copy changed
  function adoptItems(key, remote, base) {
    const raw = localStorage.getItem(key),
      local = itemValue(key, raw);
    if (raw != null && local === undefined) return false; // damaged here, the page that owns it offers a way out
    const m = raw == null ? { value: remote, clashes: [] } : M().merge(key, remote, local, base);
    const changed = raw == null || M().canon(m.value) !== M().canon(local);
    addClashes(key, m.clashes);
    if (changed) localStorage.setItem(key, JSON.stringify(m.value));
    setBase(key, { b: M().slim(key, remote) });
    setSnapshot(key, JSON.stringify(remote));
    if (changed) M().changed(key);
    return changed;
  }
  // a browser that synced before items were remembered: its old fingerprint still tells whether this copy or the server's is the one both started from
  function firstBase(key, raw, remote, user) {
    const last = loadSynced(user.id)[key];
    if (!last) return null;
    if (fingerprint(canonical(raw)) === last) return M().slim(key, itemValue(key, raw));
    if (remote !== undefined && fingerprint(JSON.stringify(remote)) === last) return M().slim(key, remote);
    return null;
  }
  const baseFor = (key, raw, remote, user) => {
    const ent = loadBases()[key];
    return ent ? M().settle(ent, M().slim(key, remote)) : firstBase(key, raw, remote, user);
  };
  // sends one such value with what changed in it, the server joins it with the saved copy and answers with the result, returns true when that brought something new here
  async function putItems(key, raw, user) {
    const value = itemValue(key, raw),
      ent = loadBases()[key],
      base = ent ? ent.b : firstBase(key, raw, undefined, user),
      delta = M().delta(key, value, base);
    if (!delta) {
      if (!ent) setBase(key, { b: base });
      return false;
    }
    assertSyncOwner(user);
    const sent = M().slim(key, value);
    setBase(key, { b: base, s: sent });
    const saved = await request('state', { method: 'PUT', body: JSON.stringify({ key, value, delta }) });
    assertSyncOwner(user);
    if (!saved || !saved.merged) {
      // a server from before this: it replaced its copy with this one
      setBase(key, { b: sent });
      setSnapshot(key, raw);
      return false;
    }
    addClashes(key, saved.clashes);
    return adoptItems(key, saved.value, sent);
  }
  // a save whose answer was lost (the connection dropped, the tab closed): look at what the server holds before sending more
  async function settlePending(user) {
    const waiting = Object.entries(loadBases()).filter(([, e]) => e && e.s);
    if (!waiting.length) return;
    const { items } = await request('state');
    assertSyncOwner(user);
    const remote = new Map(items.map((x) => [x.key, x.value]));
    for (const [k, e] of waiting) {
      const now = loadBases()[k];
      if (!now || JSON.stringify(now) !== JSON.stringify(e)) continue; // another tab has its answer by now
      const v = remote.get(k),
        raw = localStorage.getItem(k);
      if (v === undefined || !M() || !M().valid(k, v) || itemValue(k, raw) === undefined) setBase(k, { b: v === undefined ? null : e.b });
      else if (adoptItems(k, v, baseFor(k, raw, v, user))) stateChanged = true;
    }
  }
  let stateChanged = false;
  let probeInFlight = null, retryProbe = false, authBusy = false, timerStarted = false;
  function startSyncTimer() {
    if (timerStarted) return;
    timerStarted = true;
    setInterval(() => {
      if (authBusy || cloud.storageBlocked) return;
      if (retryProbe) probeConnection().catch(() => {});
      else if (cloud.user) cloud.sync().catch(() => {});
    }, SYNC_INTERVAL_MS);
    // a change made just before the tab is hidden or closed goes up right away instead of waiting for the next round
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && cloud.user && !authBusy && !cloud.storageBlocked) push().catch(() => {});
    });
  }
  async function duringAuth(fn) {
    if (authBusy) throw Error('An account change is already in progress.');
    authBusy = true;
    try {
      if (probeInFlight) await probeInFlight;
      if (syncing) await syncing.catch(() => {});
      return await fn();
    } finally { authBusy = false; }
  }

  // personal content kept on this device and never uploaded (ai conversations can be long and are private, words and scores are a learner's own), it belongs to one account, on sign-out or account change it is set aside under that account id (iyun.stash.<id>.<key>) and put back when the same account signs in again, nothing is lost and the next person on this browser never sees it (fnd-01)
  const LOCAL_PRIVATE = ['iyun.golem.v1', 'iyun.sets.v1', 'iyun.recent.clearedAt', 'iyun.words.v1', 'iyun.verbs.score.v1', 'iyun.plans.v1', 'iyun.chiddush.v1', 'iyun.tests.v1', 'iyun.worksheets.v1', 'iyun.lessons.v1', 'iyun.journal.v1', 'iyun.board.v1', 'iyun.board.sources.v1', 'iyun.boards.v1', 'iyun.bechina.v1', 'iyun.workspace.flow.v1', 'iyun.notesync.v1', 'iyun.clashes.v1'];
  const STASH = 'iyun.stash.';
  // every synced localStorage key, the local profile and the owner marker stay on this device
  function keys() {
    const result = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      // the place chosen for zmanim stays on this device, it is never synced
      if (
        k &&
        k.startsWith('iyun.') &&
        k !== 'iyun.localProfile' &&
        k !== 'iyun.cloud.owner' &&
        k !== 'iyun.zmanim.place' &&
        k !== 'iyun.calendar.region' &&
        k !== 'iyun.zmanim.candleMinutes' &&
        !k.startsWith(STASH) &&
        !LOCAL_PRIVATE.includes(k)
      )
        result.push(k);
    }
    return result;
  }
  // a browser holds one account's data at a time, if a different account signs in, the previous person's synced keys are removed before anything is pulled down
  // Preserve a previous recovery copy if it differs. A failed copy must not erase the live value.
  function stashKeys(owner, list) {
    try {
      const copies = list.map(k => [k, localStorage.getItem(k)]).filter(([, value]) => value != null);
      for (const [k, value] of copies) {
        const prior = localStorage.getItem(STASH + owner + '.' + k);
        if (prior != null && prior !== value) return false;
      }
      for (const [k, value] of copies) localStorage.setItem(STASH + owner + '.' + k, value);
      for (const [k, value] of copies) {
        if (localStorage.getItem(k) !== value) return false;
        localStorage.removeItem(k);
      }
      return true;
    } catch {
      return false;
    }
  }
  function stashPrivate(owner) {
    return stashKeys(owner, LOCAL_PRIVATE);
  }
  function storageError() {
    return Error('There is not enough browser storage to safely change accounts. Free some space and try again.');
  }
  // the session ended without a sign-out (cookie expired, ended on the server): the signed-in account's synced keys and private keys are set aside the same way, so the next person on this browser starts clean and the same account finds its unsynced work again at its next sign-in
  function stashAll(owner) {
    try {
      return stashKeys(owner, keys().concat(LOCAL_PRIVATE));
    } catch {
      return false;
    }
  }
  // A verified session transition failed. Keep the owner marker and refuse further cloud actions
  // until a fresh page can safely recover the data. The modal is a visible recovery boundary,
  // not a storage security boundary against scripts or browser developer tools.
  function blockStorage() {
    cloud.storageBlocked = true;
    cloud.user = null;
    cloud.events?.close();
    cloud.events = null;
    snapshots.clear();
    if (!document.body || !document.createElement) return;
    const dialog = document.createElement('dialog');
    if (!dialog.showModal) return;
    dialog.setAttribute('aria-label', 'Browser storage recovery');
    const message = document.createElement('p');
    message.textContent = 'Your saved study data could not be safely set aside. Keep this browser private, free storage space without deleting Iyun data, and reload to retry.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Reload and retry';
    retry.addEventListener('click', () => location.reload());
    dialog.append(message, retry);
    dialog.addEventListener('cancel', e => e.preventDefault());
    document.body.append(dialog);
    dialog.showModal();
  }
  // a copy that could not be joined goes to the first free place, <slot>.guest, then <slot>.2.guest and so on, a second clash must neither replace the first copy nor stop the sign-in
  function keepAside(slot, value) {
    for (let n = 1; ; n++) {
      const at = slot + (n > 1 ? '.' + n : '') + '.guest',
        had = localStorage.getItem(at);
      if (had === value) return;
      if (had == null) return localStorage.setItem(at, value);
    }
  }
  // whose set-aside copies may be shown: the signed-in account's, or a guest's when this browser belongs to nobody, when the two do not agree (session ended, another tab signed in) none are
  function asideOwner() {
    if (cloud.storageBlocked) return null;
    const marker = localStorage.getItem('iyun.cloud.owner');
    if (cloud.user) return marker === cloud.user.id ? cloud.user.id : null;
    return marker ? null : 'guest';
  }
  // kept for the sync itself, nothing a person made
  const NOT_SHOWN = ['iyun.recent.clearedAt', 'iyun.notesync.v1', 'iyun.clashes.v1'];
  cloud.setAside = function () {
    try {
      const owner = asideOwner(), out = [];
      if (!owner) return out;
      const pre = STASH + owner + '.';
      for (let i = 0; i < localStorage.length; i++) {
        const slot = localStorage.key(i);
        if (!slot || !slot.startsWith(pre)) continue;
        const key = slot.slice(pre.length).replace(/(\.\d+)?\.guest$/, '');
        // only the values that never leave this browser can be put back here, a synced one would be sent over the account's own copy
        if (!NOT_SHOWN.includes(key)) out.push({ slot, key, value: localStorage.getItem(slot), usable: LOCAL_PRIVATE.includes(key) });
      }
      return out.sort((a, b) => (a.slot < b.slot ? -1 : 1));
    } catch {
      return [];
    }
  };
  // still there, still the same and still this person's
  function asideCopy(copy) {
    return cloud.setAside().find((x) => copy && x.slot === copy.slot && x.value === copy.value);
  }
  // the copy and what is in use change places, so nothing is lost either way
  cloud.useSetAside = function (copy) {
    const c = asideCopy(copy);
    if (!c || !c.usable) return false;
    const live = localStorage.getItem(c.key);
    try {
      localStorage.setItem(c.key, c.value);
      if (live == null) localStorage.removeItem(c.slot);
      else localStorage.setItem(c.slot, live);
      return true;
    } catch {
      // the slot still holds the copy, what was in use fitted before
      try {
        if (live == null) localStorage.removeItem(c.key);
        else localStorage.setItem(c.key, live);
      } catch {}
      return false;
    }
  };
  cloud.dropSetAside = function (copy) {
    const c = asideCopy(copy);
    if (!c) return false;
    try {
      localStorage.removeItem(c.slot);
      return true;
    } catch {
      return false;
    }
  };
  // guest data kept aside because the person declined to add it to an account: merged with anything already set aside, never overwritten
  function setAsideGuest(k) {
    const v = localStorage.getItem(k),
      slot = STASH + 'guest.' + k;
    if (v == null) return true;
    try {
      const had = localStorage.getItem(slot);
      const merged = had == null || had === v ? { value: v } : mergePrivate(k, had, v);
      if (merged.spill != null) keepAside(slot, merged.spill);
      localStorage.setItem(slot, merged.value);
      localStorage.removeItem(k);
      return true;
    } catch {
      return false;
    }
  }
  // with no account signed in the guest's own data comes back to where the guest uses it
  function restoreGuest() {
    const pre = STASH + 'guest.',
      all = [];
    for (let i = 0; i < localStorage.length; i++) all.push(localStorage.key(i));
    all.forEach((s) => {
      if (!s || !s.startsWith(pre) || s.endsWith('.guest')) return;
      const k = s.slice(pre.length),
        mine = localStorage.getItem(s),
        live = localStorage.getItem(k);
      try {
        const merged = live == null || live === mine ? { value: mine } : mergePrivate(k, live, mine);
        if (merged.spill != null) return; // retain both conflicting copies
        localStorage.setItem(k, merged.value);
        localStorage.removeItem(s);
      } catch {}
    });
  }
  // joins what is already on this device (usually a guest's) with the account's own set-aside copy so neither is thrown away: lists are united without duplicates (words by id), plain objects are merged with the account's values winning, numbers keep the larger, anything else keeps the account's copy and the guest's goes to <key>.guest
  function mergePrivate(key, mine, guest) {
    let a, b;
    try {
      a = JSON.parse(mine);
      b = JSON.parse(guest);
    } catch {
      return { value: mine, spill: guest };
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      const id = (x) => (x && typeof x === 'object' && typeof x.id === 'string' ? 'id:' + x.id : JSON.stringify(x));
      const seen = new Set(a.map(id));
      const out = a.concat(b.filter((x) => !seen.has(id(x))));
      return { value: JSON.stringify(key === 'iyun.words.v1' ? out.slice(-500) : out.slice(-2000)) };
    }
    // chipus history: conversations are united by id and bounded like chipus-log.js bounds them (30 conversations, 40 turns each), newest first
    if (key === 'iyun.golem.v1' && a && b && Array.isArray(a.conversations) && Array.isArray(b.conversations)) {
      const seen = new Set(a.conversations.map((c) => c && c.id));
      const all = a.conversations.concat(b.conversations.filter((c) => c && !seen.has(c.id)));
      const conversations = all
        .filter((c) => c && typeof c === 'object')
        .sort((x, y) => (Number(y.created) || 0) - (Number(x.created) || 0))
        .slice(0, 30)
        .map((c) => (Array.isArray(c.turns) ? { ...c, turns: c.turns.slice(-40) } : c));
      return { value: JSON.stringify({ ...b, ...a, conversations }) };
    }
    if (typeof a === 'number' && typeof b === 'number') return { value: JSON.stringify(Math.max(a, b)) };
    const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
    // study sets are a list inside an object, joining only the object would keep one side's list and lose the other's
    if (key === 'iyun.sets.v1' && obj(a) && obj(b) && Array.isArray(a.sets) && Array.isArray(b.sets)) {
      const mineById = new Map(a.sets.map((x) => [x && x.id, JSON.stringify(x)]));
      const value = JSON.stringify({ ...b, ...a, sets: a.sets.concat(b.sets.filter((x) => x && !mineById.has(x.id))) });
      // the same set changed on both sides, the account's stays in use and the other copy is kept aside
      return b.sets.some((x) => x && mineById.has(x.id) && mineById.get(x.id) !== JSON.stringify(x)) ? { value, spill: guest } : { value };
    }
    // the teaching boards too, and the guest's list is kept aside when not all of them have room
    if (key === 'iyun.boards.v1' && obj(a) && obj(b) && Array.isArray(a.boards) && Array.isArray(b.boards)) {
      const mineById = new Map(a.boards.map((x) => [x && x.id, JSON.stringify(x)]));
      const all = a.boards.concat(b.boards.filter((x) => x && !mineById.has(x.id)));
      const value = JSON.stringify({ ...b, ...a, boards: all.slice(0, 19) });
      return all.length > 19 || b.boards.some((x) => x && mineById.has(x.id) && mineById.get(x.id) !== JSON.stringify(x)) ? { value, spill: guest } : { value };
    }
    if (obj(a) && obj(b)) {
      const value = JSON.stringify({ ...b, ...a });
      // two different charts of one passage cannot be joined, so the second is kept aside too
      const clash = key === 'iyun.workspace.flow.v1' && Object.keys(b).some((k) => k in a && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
      return clash ? { value, spill: guest } : { value };
    }
    return { value: mine, spill: guest };
  }
  function restorePrivate(owner) {
    // synced keys set aside by stashAll: put back only where nothing is there, the account's own server copy is merged in by the sync that follows
    const pre = STASH + owner + '.';
    const all = [];
    for (let i = 0; i < localStorage.length; i++) all.push(localStorage.key(i));
    all.forEach((s) => {
      if (!s || !s.startsWith(pre) || s.endsWith('.guest')) return;
      const k = s.slice(pre.length);
      if (LOCAL_PRIVATE.includes(k)) return;
      try {
        const mine = localStorage.getItem(s), live = localStorage.getItem(k);
        if (live != null && live !== mine) return; // keep the recovery copy until conflict resolution
        if (live == null) localStorage.setItem(k, mine);
        localStorage.removeItem(s);
      } catch {}
    });
    LOCAL_PRIVATE.forEach((k) => {
      const s = STASH + owner + '.' + k,
        mine = localStorage.getItem(s);
      if (mine == null) return;
      const live = localStorage.getItem(k);
      try {
        if (live == null || live === mine) localStorage.setItem(k, mine);
        else {
          const m = mergePrivate(k, mine, live);
          // write the conflicting copy before replacing the live value
          if (m.spill != null) keepAside(s, m.spill);
          localStorage.setItem(k, m.value);
        }
        localStorage.removeItem(s);
      } catch {
        // storage is full: the set-aside copy stays where it is and is tried again at the next sign-in
      }
    });
  }
  function prepareOwner(user) {
    const previous = localStorage.getItem('iyun.cloud.owner');
    if (previous && previous !== user.id) {
      if (!stashAll(previous)) {
        blockStorage();
        throw storageError();
      }
    }
    snapshots.clear();
    localStorage.setItem('iyun.cloud.owner', user.id);
    restorePrivate(user.id);
  }
  // account deletion: removes everything this browser holds for that account (live copies, set-aside copies) and the device profile, but leaves other accounts' set-aside copies alone
  cloud.forgetAccount = function (id) {
    const own = STASH + id + '.';
    const all = [];
    for (let i = 0; i < localStorage.length; i++) all.push(localStorage.key(i));
    all
      .filter((k) => k && k.startsWith('iyun.') && (!k.startsWith(STASH) || k.startsWith(own)))
      .forEach((k) => localStorage.removeItem(k));
    // saved offline tractates are public text, but the next person on this device starts without them
    try {
      if (window.caches) window.caches.delete('iyun-packs');
    } catch {}
  };
  // another tab signed in as someone else or out: this tab must not keep acting as the old account
  window.addEventListener('storage', (e) => {
    if (e.key === 'iyun.cloud.owner' && cloud.user && e.newValue !== cloud.user.id) {
      cloud.user = null;
      cloud.events?.close();
      location.reload();
    }
  });
  // a save is only sent while this browser still belongs to the signed-in account (another tab may have switched it)
  function assertSyncOwner(user) {
    if (!user || cloud.user !== user || localStorage.getItem('iyun.cloud.owner') !== user.id)
      throw new Error('The account on this browser changed. Reload the page.');
  }
  // calls the sync server and resolves with the parsed json, rejects with the server's error message, an empty or non-json body counts as an empty object
  async function request(route, options = {}) {
    if (cloud.storageBlocked) throw storageError();
    const r = await fetch('/api/' + route, {
      credentials: 'same-origin',
      // state requests say which account this tab believes it is, so a tab that was signed in as one account cannot write its data into another account after the other account signed in from a different tab (the server refuses a mismatch)
      headers: { 'content-type': 'application/json', ...((route.startsWith('state') || route.startsWith('notes')) && cloud.user ? { 'x-iyun-owner': cloud.user.id } : {}), ...(options.headers || {}) },
      ...options,
    });
    let data = {};
    try {
      data = await r.json();
    } catch {}
    if (!r.ok) throw Object.assign(Error(data.error || 'Request failed.'), { status: r.status });
    return data;
  }
  // progress (iyun.progress.*) gets merged by the server instead of replaced, so these keys always upload on the first sync and changes never need a reload b/c the pages read progress straight from storage
  function canSyncKey(k) {
    // notes sync one by one (notes-sync.js), not as whole stored values
    if (window.IYUN_NOTE_ITEMS && window.IYUN_NOTE_ITEMS.isNoteKey(k)) return false;
    return typeof k === 'string' && k.startsWith('iyun.') && k.length > 5 && k.length <= 150 &&
      !/[\x00-\x1f]/.test(k) && k !== 'iyun.stash' && !k.startsWith(STASH) &&
      k !== 'iyun.cloud' && !k.startsWith('iyun.cloud.') && !LOCAL_PRIVATE.includes(k) &&
      !['iyun.localProfile', 'iyun.zmanim.place', 'iyun.calendar.region', 'iyun.zmanim.candleMinutes'].includes(k);
  }
  function isProgressKey(k) {
    const P = window.IYUN_PROGRESS;
    return P && P.isMergedKey ? P.isMergedKey(k) : k.startsWith('iyun.progress.') || k === 'iyun.bm.state.v1' || k === 'iyun.reading-history.v1' || k === 'iyun.chazarah.v1' || k === 'iyun.daf.quiz.v1';
  }
  // bookmarks: the lists are rebuilt from the record of what was added and removed (see progress.js), before a sync so bookmarks from before the record existed are in it, and after one so another device's removals and additions show up
  function reconcileBookmarks() {
    const P = window.IYUN_PROGRESS;
    return !!(P && P.reconcileBookmarks && P.reconcileBookmarks(localStorage));
  }
  // uploads one key (values that are not json go up as plain strings) for a progress key the server sends back the merged value and that becomes the local copy, returns whatever the server kept
  async function putState(key, raw, user) {
    assertSyncOwner(user);
    let value;
    try {
      value = JSON.parse(raw);
    } catch {
      value = raw;
    }
    const saved = await request('state', { method: 'PUT', body: JSON.stringify({ key, value }) });
    assertSyncOwner(user);
    if (isProgressKey(key)) {
      if (!saved || saved.value == null) throw Error('The server did not return the merged study data. Local work has been kept.');
      adoptProgress(key, saved.value);
      return saved.value;
    }
    setSnapshot(key, raw);
    return value;
  }
  // true while the reader is typing or has an unsaved phrase note open, nothing reloads the page under them
  function editing() {
    const a = document.activeElement;
    if (a && (/^textarea$/i.test(a.tagName || '') || (/^input$/i.test(a.tagName || '') && !/^(checkbox|radio|button|submit|range|color|file)$/i.test(a.type || '')) || a.isContentEditable === true)) return true;
    return !!(document.querySelector && document.querySelector('.pn-card .pn-text'));
  }
  // notes: one by one, with both versions kept when two devices changed the same note (notes-sync.js, docs/NOTES-SYNC.md)
  let notesEngine = null,
    notesUser = null;
  function notes(user) {
    if (!window.IYUN_NOTES_SYNC || !window.IYUN_NOTE_ITEMS) return null;
    if (!notesEngine || notesUser !== user) {
      notesUser = user;
      notesEngine = window.IYUN_NOTES_SYNC.create({
        storage: localStorage,
        request,
        assertOwner: () => assertSyncOwner(user),
        locks: navigator.locks,
        editing,
      });
    }
    return notesEngine;
  }
  async function syncNotes(user) {
    const engine = notes(user);
    return engine ? engine.sync() : { changed: false };
  }
  cloud.noteConflicts = () => (cloud.user && notes(cloud.user) ? notes(cloud.user).conflicts() : []);
  cloud.resolveNote = async (id, choice) => {
    if (!cloud.user || !notes(cloud.user)) throw Error('Sign in to settle a note.');
    return notes(cloud.user).resolve(id, choice);
  };
  // keys the server refused for good (too big, not allowed), key -> the raw value it refused, they are skipped until the value changes so one bad key does not retry every round and does not hold up the others
  const rejected = new Map();
  function setProblems() {
    cloud.syncProblems = [...rejected.keys()];
    try {
      window.dispatchEvent(new CustomEvent('iyun:syncproblems', { detail: { keys: cloud.syncProblems } }));
    } catch {}
  }
  // a refusal that retrying cannot fix: 4xx except 429 (slow down), 408 and 409 (this browser is another account now, that must stop the round, not be set aside), anything else (no status, 5xx, 429) is a bad connection or a busy server and is worth another go
  const refusedForGood = (e) => !!e && e.status >= 400 && e.status < 500 && e.status !== 429 && e.status !== 408 && e.status !== 409;
  // sends every key whose local value differs from the last snapshot, a key the server refuses for good is set aside and the rest still go up, a bad connection stops the round and throws like before
  async function push(user = cloud.user) {
    if (!user) return;
    assertSyncOwner(user);
    reconcileBookmarks();
    await settlePending(user);
    const before = rejected.size;
    for (const k of keys().filter(canSyncKey)) {
      assertSyncOwner(user);
      const raw = localStorage.getItem(k),
        byItem = itemValue(k, raw) !== undefined;
      if (!byItem && snapshots.get(k) === raw) {
        rejected.delete(k);
        continue;
      }
      if (rejected.get(k) === raw) continue;
      try {
        if (!byItem) await putState(k, raw, user);
        else if (await putItems(k, raw, user)) stateChanged = true;
        rejected.delete(k);
      } catch (e) {
        if (!refusedForGood(e)) throw e;
        rejected.set(k, raw);
        console.warn('Iyun could not sync ' + k + ': ' + e.message);
      }
    }
    // keys that were deleted locally are no longer stuck
    for (const k of [...rejected.keys()]) if (localStorage.getItem(k) == null) rejected.delete(k);
    if (rejected.size || before) setProblems();
    // a note refused or still being decided never holds the rest back, but a network failure stops here like any other so sign-out waits for it
    const n = await syncNotes(user);
    if (n && n.changed) notesChanged = true;
  }
  let notesChanged = false;
  // writes one server value into localStorage, returns true when the local copy changed
  function adoptRemote(key, value) {
    const raw = JSON.stringify(value);
    const changed = localStorage.getItem(key) !== raw;
    if (changed) localStorage.setItem(key, raw);
    setSnapshot(key, raw);
    return changed;
  }
  // a progress value from the server gets merged into the local copy instead of replacing it, b/c the reader may have marked an amud while the request was out, the snapshot stays at the server's value so a mark it has not seen yet goes up on the next push
  function adoptProgress(key, value) {
    const P = window.IYUN_PROGRESS;
    let local = null;
    try {
      local = JSON.parse(localStorage.getItem(key));
    } catch {}
    const merged = P && local ? P.mergeStateValue(key, value, local) : value;
    const raw = JSON.stringify(merged);
    const changed = localStorage.getItem(key) !== raw;
    if (changed) localStorage.setItem(key, raw);
    setSnapshot(key, JSON.stringify(value));
    return changed;
  }
  // downloads the account's state, with reload set, the page reloads when something changed so the open page shows the new data
  async function pull(reload, user) {
    assertSyncOwner(user);
    const basesBefore = loadBases();
    const { items } = await request('state');
    assertSyncOwner(user);
    let changed = false,
      progressChanged = false;
    for (const item of items) {
      if (!canSyncKey(item.key)) continue;
      if (isProgressKey(item.key)) {
        if (adoptProgress(item.key, item.value)) progressChanged = true;
      } else {
        const local = localStorage.getItem(item.key);
        if (M() && M().valid(item.key, item.value) && itemValue(item.key, local) !== undefined) {
          // another tab synced this key while the answer was on its way, so the answer may be the older one, the next round has it
          if (JSON.stringify(loadBases()[item.key]) !== JSON.stringify(basesBefore[item.key])) continue;
          if (adoptItems(item.key, item.value, baseFor(item.key, local, item.value, user))) changed = true;
          continue;
        }
        // A local edit made while the pull was in flight belongs to the next push.
        if ((snapshots.has(item.key) && local !== snapshots.get(item.key)) || (!snapshots.has(item.key) && local != null)) continue;
        if (adoptRemote(item.key, item.value)) changed = true;
      }
    }
    if (reconcileBookmarks()) changed = true;
    if (progressChanged) window.dispatchEvent(new CustomEvent('iyun:progress', { detail: {} }));
    if (notesChanged) {
      notesChanged = false;
      changed = true;
    }
    if (stateChanged) {
      stateChanged = false;
      changed = true;
    }
    if (changed) reloadDue = true;
    // the page reloads to show what came in, but not under someone who is typing, then it waits for a later round
    if (reload && reloadDue && !editing()) {
      reloadDue = false;
      location.reload();
    }
  }
  let reloadDue = false;
  // the first sync after sign-in uploads keys the server has never seen, then the server wins for the rest, after that, every few seconds we push our changes and pull anyone else's
  async function sync(initial) {
    const user = cloud.user;
    if (!user) return;
    if (initial) await firstSync(user);
    else {
      await push(user);
      await pull(true, user);
    }
  }
  async function firstSync(user) {
    assertSyncOwner(user);
    reconcileBookmarks();
    const firstNotes = await syncNotes(user);
    const { items } = await request('state');
    assertSyncOwner(user);
    const remote = new Map(items.filter((x) => canSyncKey(x.key)).map((x) => [x.key, x.value]));
    const synced = loadSynced(user.id);
    let changed = false;
    for (const k of keys().filter(canSyncKey)) {
      assertSyncOwner(user);
      const raw = localStorage.getItem(k);
      if (itemValue(k, raw) !== undefined && (!remote.has(k) || M().valid(k, remote.get(k)))) {
        if (remote.has(k)) {
          if (adoptItems(k, remote.get(k), baseFor(k, raw, remote.get(k), user))) changed = true;
          remote.delete(k);
        } else setBase(k, { b: null });
        try {
          if (await putItems(k, localStorage.getItem(k), user)) changed = true;
        } catch (e) {
          if (!refusedForGood(e)) throw e;
          rejected.set(k, localStorage.getItem(k));
          setProblems();
        }
      } else if (isProgressKey(k)) remote.set(k, await putState(k, raw, user));
      else if (!remote.has(k)) await putState(k, raw, user);
      else if (synced[k] && fingerprint(canonical(raw)) !== synced[k]) {
        // changed on this device after its last sync: if the server still holds what this device last saw, the local change goes up, otherwise both changed, the server copy wins and this device's version is kept aside
        if (fingerprint(JSON.stringify(remote.get(k))) === synced[k]) {
          await putState(k, raw, user);
          remote.delete(k);
        } else keepLocalCopy(k, raw);
      }
    }
    assertSyncOwner(user);
    for (const [k, v] of remote) {
      if (isProgressKey(k)) adoptProgress(k, v);
      else {
        if (adoptRemote(k, v)) changed = true;
        if (M() && M().valid(k, v)) setBase(k, { b: M().slim(k, v) });
      }
    }
    if (reconcileBookmarks()) changed = true;
    if (firstNotes && firstNotes.changed) changed = true;
    window.dispatchEvent(new CustomEvent('iyun:progress', { detail: {} }));
    // reload once so the page picks up the pulled data, the flag in sessionStorage stops a reload loop
    if (changed && sessionStorage.getItem('iyun.cloud.reloaded') !== '1') {
      sessionStorage.setItem('iyun.cloud.reloaded', '1');
      location.reload();
    } else sessionStorage.removeItem('iyun.cloud.reloaded');
  }
  // opens the event stream and re-dispatches server events as window events, so page scripts can listen without knowing about the connection
  function connectEvents() {
    if (cloud.events) cloud.events.close();
    cloud.events = new EventSource('/api/events');
    // `inspect` can return false to drop an event
    function relay(serverEvent, windowEvent, inspect) {
      cloud.events.addEventListener(serverEvent, (e) => {
        try {
          const detail = JSON.parse(e.data);
          if (inspect && inspect(detail) === false) return;
          window.dispatchEvent(new CustomEvent(windowEvent, { detail }));
        } catch {}
      });
    }
    // live updates for a group this tab does not follow are ignored
    relay('live', 'iyun:cloudlive', (d) => !(d.roomId && d.roomId !== cloud.liveRoom()));
    relay('presence', 'iyun:cloudpresence');
    relay('roomchange', 'iyun:roomchange');
    relay('roomgone', 'iyun:roomgone', (d) => {
      if (d.roomId === cloud.liveRoom()) cloud.setLiveRoom('');
    });
    relay('message', 'iyun:cloudmessage');
    // shiur room events (pointer, questions, assignments) only matter for the group the page is open on
    relay('pointer', 'iyun:cloudpointer', (d) => d.roomId === cloud.liveRoom());
    relay('question', 'iyun:cloudquestion');
    relay('assignment', 'iyun:cloudassignment');
  }
  cloud.request = request;
  // pushes this browser changes and pulls the account, a sync that is still running gets reused so a slow request never has two pushes of the same key in flight
  let syncing = null;
  cloud.sync = function () {
    if (authBusy || retryProbe || cloud.storageBlocked) return Promise.resolve();
    syncing ||= sync(false).finally(() => {
      syncing = null;
    });
    return syncing;
  };
  // the group this tab uses for live, it is kept per tab in sessionStorage, so tabs can differ
  cloud.liveRoom = function () {
    try {
      return sessionStorage.getItem('iyun.liveRoom') || '';
    } catch {
      return '';
    }
  };
  cloud.setLiveRoom = function (id) {
    try {
      if (id) sessionStorage.setItem('iyun.liveRoom', id);
      else sessionStorage.removeItem('iyun.liveRoom');
    } catch {}
  };
  // per-tab live mode: 'off', 'follow' (move when the leader moves) or 'lead' (share my place with the selected group)
  cloud.liveMode = function () {
    try {
      return sessionStorage.getItem('iyun.liveMode') || 'off';
    } catch {
      return 'off';
    }
  };
  cloud.setLiveMode = function (mode) {
    try {
      if (mode === 'off') sessionStorage.removeItem('iyun.liveMode');
      else sessionStorage.setItem('iyun.liveMode', mode);
    } catch {}
    window.dispatchEvent(new CustomEvent('iyun:livemode', { detail: { mode } }));
  };
  // the live endpoint: the group's own route when this tab has a group, otherwise the global one
  cloud.liveRoute = function () {
    const id = cloud.liveRoom();
    return id ? 'rooms/' + id + '/live' : 'live';
  };
  // asked before guest data joins an account; a page may replace it with its own dialog, the default is the browser's confirm
  cloud.confirmAdopt = async function (count) {
    return window.confirm('This browser has ' + count + ' saved study item' + (count === 1 ? '' : 's') + ' from before you signed in. Add them to this account? Choose Cancel to keep them aside on this device only.');
  };
  // set private data aside before the request changes the server session
  async function authenticate(route, body) {
    if (cloud.storageBlocked) throw storageError();
    const owner = localStorage.getItem('iyun.cloud.owner');
    let declined = false;
    if (owner) {
      if (cloud.user) await push();
      if (!(cloud.user ? stashPrivate(owner) : stashAll(owner))) {
        restorePrivate(owner);
        throw storageError();
      }
    } else {
      const guest = keys().concat(LOCAL_PRIVATE).filter((k) => localStorage.getItem(k) != null && !/^(iyun\.(theme|font|size)|iyun\.cloud\.)/.test(k));
      if (guest.length) {
        let yes;
        try {
          yes = await cloud.confirmAdopt(guest.length);
        } catch {
          yes = false;
        }
        declined = !yes;
        if (declined && !guest.every(setAsideGuest)) {
          restoreGuest();
          throw storageError();
        }
      }
    }
    let data;
    try {
      data = await request(route, { method: 'POST', body: JSON.stringify(body) });
    } catch (e) {
      if (owner) restorePrivate(owner);
      else if (declined) restoreGuest();
      throw e;
    }
    prepareOwner(data.user);
    cloud.user = data.user;
    await sync(true);
    retryProbe = false;
    cloud.available = true;
    markCloudState(true);
    connectEvents();
    startSyncTimer();
    labelAccountLinks();
    return data.user;
  }
  cloud.signIn = function (email, password) {
    return duringAuth(() => authenticate('auth/signin', { email, password }));
  };
  cloud.signUp = function (name, email, password, ageConfirmed) {
    return duringAuth(() => authenticate('auth/signup', { name, email, password, ageConfirmed: ageConfirmed === true }));
  };
  // pushes any unsaved changes, ends the session, then clears this browser's synced data so the next person starts clean, reloads so the page forgets the old data
  cloud.signOut = function () { return duringAuth(signOut); };
  async function signOut() {
    await push();
    const owner = cloud.user?.id || localStorage.getItem('iyun.cloud.owner');
    if (owner && !stashPrivate(owner)) {
      restorePrivate(owner);
      throw storageError();
    }
    try {
      await request('auth/signout', { method: 'POST', body: '{}' });
    } catch (e) {
      if (owner) restorePrivate(owner);
      throw e;
    }
    cloud.user = null;
    cloud.events?.close();
    cloud.events = null;
    retryProbe = false;
    if (owner && !stashPrivate(owner)) throw storageError();
    // a key the server refused for good was never saved to the account, so it goes in the stash with the private keys and the same account finds it again, it is not wiped with the rest
    const stuck = [...rejected.keys()].filter((k) => localStorage.getItem(k) != null);
    if (owner && stuck.length && !stashKeys(owner, stuck)) throw storageError();
    rejected.clear();
    // what was last synced goes before the data itself, or a half-cleared browser would look like one where everything was deleted
    localStorage.removeItem(BASE_KEY);
    keys().forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem('iyun.cloud.owner');
    localStorage.removeItem('iyun-ui-user');
    // half-typed cards of this tab
    Object.keys(sessionStorage).filter((k) => k.startsWith('iyun.draft.')).forEach((k) => sessionStorage.removeItem(k));
    restoreGuest();
    location.reload();
  }

  // small dom helpers for the panels below, text always goes in with textContent
  function node(tag, text) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  }
  function button(root, label, fn) {
    const el = node('button', label);
    el.type = 'button';
    el.addEventListener('click', fn);
    root.append(el);
    return el;
  }
  // coteacher is the stored role name, the page shows it as co-teacher
  function roomSummary(room) {
    return (
      (room.role === 'coteacher' ? 'co-teacher' : room.role) +
      ' · ' +
      room.members +
      ' member' +
      (room.members === 1 ? '' : 's') +
      ' · Invite code: ' +
      room.code
    );
  }
  // opens or closes the member list of a group, owners get a remove button beside every other member
  async function toggleMembers(room, members, ui) {
    members.hidden = !members.hidden;
    if (members.hidden) return;
    try {
      const m = await request('rooms/' + room.id + '/members');
      members.replaceChildren();
      const owner = room.role === 'owner',
        teacher = owner || room.role === 'coteacher';
      m.members.forEach((x) => {
        const row = node(
          'p',
          x.name + (x.role === 'owner' ? ' (owner)' : x.role === 'coteacher' ? ' (co-teacher)' : '')
        );
        // a teacher removes students, only the owner removes a co-teacher
        if (x.role !== 'owner' && (owner || (teacher && x.role === 'member')))
          button(row, 'Remove', () =>
            ui.act(
              () => request('rooms/' + room.id + '/members/' + x.id, { method: 'DELETE' }),
              'Removed ' + x.name + '.'
            )
          );
        // the owner of a closed classroom can make a member a co-teacher (where the site allows it) or a plain member again
        if (
          owner &&
          m.mode === 'class' &&
          x.role !== 'owner' &&
          (x.role === 'coteacher' || cloud.coTeachers)
        )
          button(row, x.role === 'coteacher' ? 'Make a plain member' : 'Make co-teacher', () =>
            ui.act(
              () =>
                request('rooms/' + room.id + '/members/' + x.id + '/role', {
                  method: 'POST',
                  body: JSON.stringify({ role: x.role === 'coteacher' ? 'member' : 'coteacher' }),
                }),
              x.role === 'coteacher'
                ? x.name + ' is a plain member again.'
                : x.name + ' is now a co-teacher.'
            )
          );
        members.append(row);
      });
      // the roster: names, roles and join dates as a csv file (no email addresses), for teachers of a closed classroom
      if (teacher && m.mode === 'class')
        button(members, 'Download roster (CSV)', () => downloadRoster(room, m.members));
    } catch (e) {
      ui.status.textContent = e.message;
    }
  }
  // a csv the teacher can open in a spreadsheet, cells that start with = + - or @ get a leading quote so a spreadsheet never runs them as a formula
  function downloadRoster(room, list) {
    const cell = (v) => {
      let t = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const lines = [['Name', 'Role', 'Joined'].map(cell).join(',')].concat(
      list.map((x) =>
        [x.name, x.role === 'coteacher' ? 'co-teacher' : x.role, x.joinedAt || '']
          .map(cell)
          .join(',')
      )
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' }));
    a.download = 'roster-' + room.name.replace(/[^\w\u0590-\u05ff-]+/g, '-').slice(0, 40) + '.csv';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function renameRoom(room, ui) {
    const n = prompt('New group name', room.name);
    if (n && n.trim())
      ui.act(
        () =>
          request('rooms/' + room.id, {
            method: 'PATCH',
            body: JSON.stringify({ name: n.trim() }),
          }),
        'Renamed.'
      );
  }
  // one row of the group list, `live` is the group this tab uses for live, `ui` gives access to act, show and the status line of the panel
  function roomItem(room, live, ui) {
    const item = node('div');
    item.style.cssText = 'border-top:1px solid #ddd;padding:10px 0';
    item.append(node('strong', room.name), node('p', roomSummary(room)));
    const members = node('div');
    members.hidden = true;
    button(item, 'Members', () => toggleMembers(room, members, ui));
    button(item, live === room.id ? 'Live: following this group (stop)' : 'Use for Live', () => {
      cloud.setLiveRoom(live === room.id ? '' : room.id);
      ui.show();
    });
    if (room.role === 'owner') {
      button(item, 'Rename', () => renameRoom(room, ui));
      button(item, 'Delete group', () => {
        if (confirm('Delete "' + room.name + '" and all its messages?'))
          ui.act(() => request('rooms/' + room.id, { method: 'DELETE' }), 'Group deleted.');
      });
    } else {
      button(item, 'Leave', () => {
        if (confirm('Leave "' + room.name + '"?'))
          ui.act(
            () => request('rooms/' + room.id + '/members/' + cloud.user.id, { method: 'DELETE' }),
            'You left the group.'
          );
      });
    }
    item.append(members);
    return item;
  }
  // group management panel: create, join, rename, remove members, pick the group to use for live
  cloud.mountNetworks = async function (root) {
    await cloud.ready;
    if (!root.isConnected) return;
    root.replaceChildren();
    if (!cloud.available) {
      root.append(
        node(
          'p',
          'Shared groups are not available right now. Local groups above work without them.'
        )
      );
      return;
    }
    if (!cloud.user) {
      root.append(node('p', 'Sign in from the home page to create and join shared groups.'));
      return;
    }
    root.append(
      node(
        'p',
        'Create a private group or join with an invite code. The owner can rename, remove members, or delete the group. Members can discuss passages and follow each other live.'
      )
    );
    const groupName = node('input');
    groupName.placeholder = 'Group name';
    root.append(groupName);
    const inviteCode = node('input');
    inviteCode.placeholder = 'Invite code';
    root.append(inviteCode);
    const status = node('p'),
      list = node('div');
    root.append(status, list);
    // runs one change, on success shows msg and redraws the list, on failure shows the error instead
    async function act(fn, msg) {
      try {
        await fn();
        if (msg) status.textContent = msg;
        await show();
      } catch (e) {
        status.textContent = e.message;
      }
    }
    async function show() {
      try {
        const data = await request('rooms');
        list.replaceChildren();
        const live = cloud.liveRoom();
        for (const room of data.rooms) list.append(roomItem(room, live, { act, show, status }));
        if (!data.rooms.length) list.append(node('p', 'No groups yet.'));
      } catch (e) {
        status.textContent = e.message;
      }
    }
    button(root, 'Create group', () => {
      if (groupName.value.trim())
        act(async () => {
          await request('rooms', {
            method: 'POST',
            body: JSON.stringify({ name: groupName.value.trim() }),
          });
          groupName.value = '';
        }, 'Group created.');
    });
    button(root, 'Join group', () => {
      if (inviteCode.value.trim())
        act(async () => {
          await request('rooms/join', {
            method: 'POST',
            body: JSON.stringify({ code: inviteCode.value.trim() }),
          });
          inviteCode.value = '';
        }, 'Joined group.');
    });
    // redraw when a group this user belongs to goes away
    const gone = () => {
      if (root.isConnected) show();
    };
    window.addEventListener('iyun:roomgone', gone);
    show();
  };
  // per-passage discussion thread for one group, refreshed when a message arrives, messages are fetched per group and filtered to this passage (ref) on the client
  cloud.mountDiscussion = async function (root, ref) {
    await cloud.ready;
    if (!root.isConnected) return;
    root.replaceChildren();
    if (!cloud.available) {
      root.append(
        node(
          'p',
          'Shared discussion is not available right now. Your private draft above is saved in this browser.'
        )
      );
      return;
    }
    if (!cloud.user) {
      root.append(node('p', 'Sign in from the home page to discuss this passage with a group.'));
      return;
    }
    root.append(node('p', 'Shared discussion for ' + ref));
    const select = node('select'),
      list = node('div'),
      message = node('textarea'),
      status = node('p');
    message.rows = 3;
    message.placeholder = 'Your thought or question…';
    root.append(select, list, message, status);
    // the servers keep the first 160 characters of a place
    const place = ref.slice(0, 160);
    let asked = 0;
    async function show() {
      const mine = ++asked;
      if (!select.value) return list.replaceChildren();
      try {
        // asked for by place, the newest 100 of the whole group can all be about other passages
        const data = await request('rooms/' + select.value + '/messages?ref=' + encodeURIComponent(place));
        if (mine !== asked) return; // another group was chosen meanwhile
        list.replaceChildren();
        status.textContent = '';
        data.messages.forEach((item) => {
          const p = node('p');
          p.append(node('strong', item.name + ': '), document.createTextNode(item.body));
          list.append(p);
        });
        if (!list.children.length) list.append(node('p', 'No messages on this passage yet.'));
      } catch (e) {
        if (mine === asked) status.textContent = e.message;
      }
    }
    try {
      const data = await request('rooms');
      data.rooms.forEach((room) => {
        const opt = node('option', room.name);
        opt.value = room.id;
        select.append(opt);
      });
      if (!data.rooms.length) {
        select.hidden = true;
        status.textContent = 'Create or join a group in Networks first.';
      } else show();
    } catch (e) {
      status.textContent = e.message;
    }
    // what one group wrote never stays under the name of another, however slow or broken the connection is
    select.onchange = () => {
      list.replaceChildren();
      status.textContent = '';
      show();
    };
    button(root, 'Post to group', async () => {
      try {
        if (!select.value || !message.value.trim()) return;
        await request('rooms/' + select.value + '/messages', {
          method: 'POST',
          body: JSON.stringify({ ref, body: message.value.trim() }),
        });
        message.value = '';
        show();
      } catch (e) {
        status.textContent = e.message;
      }
    });
    // refresh when a message arrives for the group and passage shown, the cleanup hook is called by study-tools.js and book.js when the panel is torn down
    const listener = (e) => {
      if (e.detail.roomId === select.value && e.detail.message.ref === place && root.isConnected)
        show();
    };
    window.addEventListener('iyun:cloudmessage', listener);
    root._cleanup = () => window.removeEventListener('iyun:cloudmessage', listener);
  };
  // asks the server's ai helper about a passage, rejects with the server's error message on failure, options.signal lets the caller cancel a question that is taking too long
  cloud.askAI = async function (question, passage, options = {}) {
    await cloud.ready;
    const data = await request('ai', {
      method: 'POST',
      body: JSON.stringify({ question, passage }),
      signal: options.signal,
    });
    return data.answer;
  };
  // toggles the cloud-on and cloud-off classes on the root element
  function markCloudState(on) {
    const root = document.documentElement;
    root.classList.toggle('cloud-off', !on);
    root.classList.toggle('cloud-on', on);
  }
  // puts the signed-in name into every account link on the page
  function labelAccountLinks() {
    // the name is kept for the next page (shell.js shows it before the account service answers) and forgotten once the service says nobody is signed in
    try {
      if (cloud.user) localStorage.setItem('iyun-ui-user', cloud.user.name || 'Account');
      else if (cloud.available) localStorage.removeItem('iyun-ui-user');
    } catch {}
    document.documentElement.classList.remove('iy-known-user');
    document.querySelectorAll('[data-account-link]').forEach((a) => {
      if (cloud.user) {
        a.removeAttribute('data-i18n');
        a.textContent = cloud.user.name;
        // a signed-in name opens the account page, not the sign-in form
        if (/#signin$/.test(a.getAttribute('href') || '')) a.setAttribute('href', 'account.html');
      } else if (!a.hasAttribute('data-i18n')) {
        a.setAttribute('data-i18n', 'nav.signin');
        a.textContent = window.IYUN_I18N?.t('nav.signin', 'Sign in') || 'Sign in';
      }
    });
    // "name | sign up" made no sense: what is only for someone who is not signed in goes
    document.querySelectorAll('[data-signed-out-only]').forEach((e) => {
      e.style.display = cloud.user ? 'none' : '';
    });
  }
  function resolveCloud() {
    labelAccountLinks();
    return cloud;
  }
  // resolves to the cloud object once we know whether a server and a signed-in user exist
  async function probe() {
    if (/\/gemara(\.html)?$/.test(location.pathname || '') && /(?:^|[?&])tour=1(?:&|$)/.test(location.search || '')) return resolveCloud();
    // opened from disk there is no server to ask
    if (location.protocol === 'file:') {
      markCloudState(false);
      return resolveCloud();
    }
    try {
      const status = await request('status');
      if (!status.server) {
        retryProbe = false;
        markCloudState(false);
        return resolveCloud();
      }
      cloud.available = true;
      cloud.ai = !!status.ai;
      cloud.classrooms = !!status.classrooms;
      cloud.sheetQuestions = !!status.sheetQuestions;
      cloud.coTeachers = !!status.coTeachers;
      cloud.grades = !!status.grades;
      markCloudState(true);
      try {
        sessionStorage.setItem(PROBE_KEY, 'on');
      } catch {}
      const previous = localStorage.getItem('iyun.cloud.owner');
      const me = await request('auth/me');
      if (localStorage.getItem('iyun.cloud.owner') !== previous) {
        location.reload();
        return resolveCloud();
      }
      if (!Object.prototype.hasOwnProperty.call(me, 'user') || (me.user && !me.user.id)) throw Error('Invalid session response.');
      cloud.user = me.user;
      if (!cloud.user) {
        const gone = localStorage.getItem('iyun.cloud.owner');
        if (gone) {
          if (!stashAll(gone)) {
            blockStorage();
            return resolveCloud();
          }
          localStorage.removeItem('iyun.cloud.owner');
          // A corrupt or inaccessible store may report a value even after removal.
          // Do not enter an endless reload loop or restore guest data in that case.
          if (localStorage.getItem('iyun.cloud.owner') !== null) {
            blockStorage();
            return resolveCloud();
          }
        }
        restoreGuest();
        if (gone) location.reload();
      }
      if (cloud.user) {
        prepareOwner(cloud.user);
        // who is signed in is known now, the saved work can take a few seconds more
        labelAccountLinks();
        await sync(true);
        connectEvents();
        startSyncTimer();
      }
      retryProbe = false;
    } catch {
      cloud.available = false;
      cloud.user = null;
      cloud.events?.close();
      cloud.events = null;
      markCloudState(false);
      try { sessionStorage.removeItem(PROBE_KEY); } catch {}
      retryProbe = !cloud.storageBlocked;
      if (retryProbe) startSyncTimer();
    }
    return resolveCloud();
  }
  function probeConnection() {
    if (cloud.storageBlocked) return Promise.resolve(cloud);
    if (probeInFlight) return probeInFlight;
    probeInFlight = probe().finally(() => { probeInFlight = null; });
    return probeInFlight;
  }
  window.addEventListener('online', () => {
    if (retryProbe && !authBusy && !cloud.storageBlocked) probeConnection().catch(() => {});
  });
  cloud.ready = probeConnection();
  window.IYUN_CLOUD = cloud;
})();
