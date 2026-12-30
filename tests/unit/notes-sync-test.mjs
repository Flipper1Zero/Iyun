// per-note sync: the server rules (worker/notes-store.js) and the browser engine (src/js/notes-sync.js) together, with an in-memory database and several fake devices, run: node tests/unit/notes-sync-test.mjs
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const N = require(path.join(root, 'src/js/notes-items.js'));
const S = require(path.join(root, 'src/js/notes-sync.js'));
const store = require(path.join(root, 'worker/notes-store.js'));

let failed = 0,
  total = 0;
const ok = (name, cond, detail = '') => {
  total++;
  if (!cond) failed++;
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? ' → ' + detail : ''));
};

import { makeServer } from './lib/notes-fake-server.mjs';
// a fake browser: storage, a network that can be cut, and the engine wired to one account on one server
function device(srv, uid, opts = {}) {
  const m = new Map();
  const storage = {
    get length() {
      return m.size;
    },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (x) => (m.has(x) ? m.get(x) : null),
    setItem: (x, v) => m.set(x, String(v)),
    removeItem: (x) => m.delete(x),
  };
  const d = { storage, offline: false, uid, owner: uid, typing: false, calls: [] };
  d.engine = S.create({
    storage,
    assertOwner: () => {
      if (d.owner !== uid) throw Error('The account on this browser changed.');
    },
    editing: () => d.typing,
    request: async (route, o = {}) => {
      if (d.offline) throw Object.assign(Error('offline'), { status: 0 });
      if (srv.log.fail && o.method === 'POST') throw Object.assign(Error('boom'), { status: 500 });
      if (route !== 'notes') throw Error('unexpected route ' + route);
      if (o.method === 'POST') {
        srv.log.posts++;
        const ops = JSON.parse(o.body).ops;
        d.calls.push(ops);
        // a hook lets a test run another device's save between this device's read and its write
        if (srv.log.hold) await srv.log.hold();
        return { results: JSON.parse(JSON.stringify(await store.apply(srv.db, uid, ops))) };
      }
      return JSON.parse(JSON.stringify({ items: await store.list(srv.db, uid) }));
    },
  });
  d.set = (key, value) => storage.setItem(key, JSON.stringify(value));
  d.get = (key) => {
    const v = storage.getItem(key);
    return v == null ? null : JSON.parse(v);
  };
  d.sync = () => d.engine.sync();
  return d;
}
const DAF = 'iyun.daf.notes',
  PN = 'iyun.daf.pnotes.v1',
  BK = 'iyun.book.Genesis.1.notes';
const pn = (id, text, daf = '2a', updated = 1) => ({ id, dafId: daf, start: 'a', end: 'b', quote: 'q', text, created: 1, updated });

console.log('items: ids, shapes, limits');
{
  ok('daf notes split by daf, blank ones skipped', JSON.stringify(N.explode(DAF, { '2a': 'x', '3b': '  ', '4a': 5 })) === '[{"id":"daf:2a","value":"x"}]');
  ok('phrase notes keep their own id', N.explode(PN, { '2a': [pn('u1', 't')] })[0].id === 'pn:u1');
  ok('a book note is one item named by its key', N.explode(BK, 'hello')[0].id === 'bk:' + BK);
  ok('a key that is not a note gives nothing', N.explode('iyun.sets.v1', { a: 'b' }).length === 0);
  ok('prototype keys are never ids', N.explode(DAF, JSON.parse('{"__proto__":"x","2a":"y"}')).length === 1);
  ok('a phrase note must match its id', N.check('pn:a', { id: 'b', dafId: '2a' }) !== null);
  ok('an oversized note is refused', N.check('daf:2a', 'x'.repeat(70000)) !== null);
  ok('assemble puts phrase notes back under their daf', N.assemble(PN, [{ id: 'pn:u1', value: pn('u1', 't') }])['2a'].length === 1);
}

console.log('decide: the one rule for a write');
{
  const cur = { rev: 3, value: 'a', deleted: false, alts: [], writer: 'A', wbase: 2 };
  ok('a write built on the saved revision applies', N.decide(cur, { base: 3, value: 'b', writer: 'B' }, 1).next.rev === 4);
  ok('a stale write that differs is kept as a version, saved copy untouched', (() => {
    const r = N.decide(cur, { base: 1, value: 'b', writer: 'B' }, 1);
    return r.status === 'conflict' && r.next.value === 'a' && r.next.alts[0].value === 'b' && r.next.rev === 4;
  })());
  ok('a retry of the same write changes nothing', N.decide(cur, { base: 1, value: 'a', writer: 'B' }, 1).status === 'noop');
  ok('the same conflicting write twice is kept once', (() => {
    const r1 = N.decide(cur, { base: 1, value: 'b', writer: 'B' }, 1).next;
    return N.decide(r1, { base: 1, value: 'b', writer: 'B' }, 2).status === 'noop';
  })());
  ok('a lost answer is not a conflict with yourself', N.decide(cur, { base: 2, value: 'c', writer: 'A' }, 1).status === 'ok');
  ok('a resolution against an old revision is refused', N.decide(cur, { base: 2, value: 'z', resolve: true }, 1).status === 'stale');
  ok('a resolution clears the versions', N.decide({ ...cur, alts: [{ value: 'b' }] }, { base: 3, value: 'z', resolve: true }, 1).next.alts.length === 0);
  ok('too many open versions are refused, not dropped', N.decide({ ...cur, alts: Array.from({ length: 8 }, (_, i) => ({ value: 'v' + i, deleted: false })) }, { base: 1, value: 'new' }, 1).status === 'full');
}

console.log('two devices, different notes');
{
  const srv = makeServer(),
    a = device(srv, 'u1'),
    b = device(srv, 'u1');
  a.set(DAF, { '2a': 'from A' });
  await a.sync();
  b.set(DAF, { '3b': 'from B' });
  await b.sync();
  await a.sync();
  ok('each device ends with both notes', N.canon(a.get(DAF)) === N.canon(b.get(DAF)) && Object.keys(a.get(DAF)).length === 2, JSON.stringify([a.get(DAF), b.get(DAF)]));
  ok('no conflict was created', a.engine.conflicts().length === 0 && b.engine.conflicts().length === 0);
  // edits to different notes while both are offline
  a.offline = b.offline = true;
  a.set(DAF, { ...a.get(DAF), '2a': 'A edit' });
  b.set(DAF, { ...b.get(DAF), '3b': 'B edit' });
  a.offline = b.offline = false;
  await a.sync();
  await b.sync();
  await a.sync();
  ok('offline edits to different notes both land', a.get(DAF)['2a'] === 'A edit' && a.get(DAF)['3b'] === 'B edit' && b.get(DAF)['2a'] === 'A edit', JSON.stringify(a.get(DAF)));
  ok('still no conflict', a.engine.conflicts().length + b.engine.conflicts().length === 0);
}

console.log('the same note changed on two devices');
{
  const srv = makeServer(),
    a = device(srv, 'u1'),
    b = device(srv, 'u1');
  a.set(DAF, { '2a': 'first' });
  await a.sync();
  await b.sync();
  a.set(DAF, { '2a': 'A says' });
  b.set(DAF, { '2a': 'B says' });
  await a.sync();
  await b.sync();
  const cb = b.engine.conflicts();
  ok('the device that was behind sees a conflict', cb.length === 1 && cb[0].id === 'daf:2a');
  ok('both versions are shown', cb[0].versions.map((v) => v.value).sort().join('|') === 'A says|B says', JSON.stringify(cb[0].versions));
  ok('B did not lose its own text while it waits', b.get(DAF)['2a'] === 'B says');
  await a.sync();
  ok('A sees the conflict too and its text stays', a.engine.conflicts().length === 1 && a.get(DAF)['2a'] === 'A says');
  const before = srv.log.posts;
  await a.sync();
  await b.sync();
  ok('waiting for a decision sends nothing more', srv.log.posts === before);
  // the reader combines on B
  await b.engine.resolve('daf:2a', { value: 'A says + B says' });
  ok('B has the combined text', b.get(DAF)['2a'] === 'A says + B says' && b.engine.conflicts().length === 0);
  await a.sync();
  ok('A takes the resolution and the conflict is gone', a.get(DAF)['2a'] === 'A says + B says' && a.engine.conflicts().length === 0, JSON.stringify([a.get(DAF), a.engine.conflicts()]));
}

console.log('a failed resolution loses nothing');
{
  const srv = makeServer(),
    a = device(srv, 'u1'),
    b = device(srv, 'u1');
  a.set(DAF, { '2a': 'one' });
  await a.sync();
  await b.sync();
  a.set(DAF, { '2a': 'A' });
  b.set(DAF, { '2a': 'B' });
  await a.sync();
  await b.sync();
  b.offline = true;
  let err = null;
  try {
    await b.engine.resolve('daf:2a', { value: 'B' });
  } catch (e) {
    err = e;
  }
  ok('offline resolution is refused', !!err);
  ok('the conflict and every version are still there', b.engine.conflicts().length === 1 && b.engine.conflicts()[0].versions.length === 2 && b.get(DAF)['2a'] === 'B');
  b.offline = false;
  srv.log.fail = true;
  err = null;
  try {
    await b.engine.resolve('daf:2a', { value: 'B' });
  } catch (e) {
    err = e;
  }
  srv.log.fail = false;
  ok('a server error keeps the conflict too', !!err && b.engine.conflicts().length === 1);
  // a third device adds another version while the reader is deciding
  const c = device(srv, 'u1');
  c.set(DAF, { '2a': 'C' });
  await c.sync();
  let stale = null;
  try {
    await b.engine.resolve('daf:2a', { value: 'B' });
  } catch (e) {
    stale = e;
  }
  ok('a choice made on old information is refused, not applied', stale && stale.stale === true, String(stale));
  ok('and the newer version is now listed', b.engine.conflicts()[0].versions.some((v) => v.value === 'C'), JSON.stringify(b.engine.conflicts()));
  await b.engine.resolve('daf:2a', { value: 'B' });
  ok('deciding again with the new list works', b.engine.conflicts().length === 0);
}

console.log('deleting');
{
  const srv = makeServer(),
    a = device(srv, 'u1'),
    b = device(srv, 'u1');
  a.set(DAF, { '2a': 'keep', '3b': 'delete me' });
  await a.sync();
  await b.sync();
  a.set(DAF, { '2a': 'keep' });
  await a.sync();
  await b.sync();
  ok('a delete reaches the other device', !('3b' in b.get(DAF)));
  const c = device(srv, 'u1');
  await c.sync();
  ok('a new device does not get the deleted note back', !c.get(DAF) || !('3b' in c.get(DAF)));
  // an old device that never saw the delete
  const old = device(srv, 'u1');
  old.set(DAF, { '2a': 'keep', '3b': 'delete me' });
  await old.sync();
  ok('a device that still has the deleted note is told, not trusted: a conflict', old.engine.conflicts().length === 1 && old.engine.conflicts()[0].versions.some((v) => v.deleted));
  ok('and the note stays deleted for everyone else', !('3b' in (a.get(DAF) || {})) || (await a.sync(), !('3b' in a.get(DAF))));
  // delete on one device, edit on another
  const x = device(srv, 'u2'),
    y = device(srv, 'u2');
  x.set(DAF, { '5a': 'text' });
  await x.sync();
  await y.sync();
  x.set(DAF, {});
  y.set(DAF, { '5a': 'text, edited' });
  await x.sync();
  await y.sync();
  const cy = y.engine.conflicts();
  ok('edit against delete is a conflict showing both', cy.length === 1 && cy[0].versions.some((v) => v.deleted) && cy[0].versions.some((v) => v.value === 'text, edited'), JSON.stringify(cy));
  ok('the edit is still on the device that made it', y.get(DAF)['5a'] === 'text, edited');
  await y.engine.resolve('daf:5a', { deleted: true });
  await x.sync();
  ok('choosing delete settles it everywhere', !y.get(DAF) && (!x.get(DAF) || !('5a' in x.get(DAF))) && y.engine.conflicts().length === 0);
  // and the other way: keep the edit
  const p = device(srv, 'u3'),
    q = device(srv, 'u3');
  p.set(DAF, { '6a': 'one' });
  await p.sync();
  await q.sync();
  p.set(DAF, {});
  q.set(DAF, { '6a': 'one!' });
  await p.sync();
  await q.sync();
  await q.engine.resolve('daf:6a', { value: 'one!' });
  await p.sync();
  ok('choosing the edit brings the note back on the device that deleted it', p.get(DAF)['6a'] === 'one!');
}

{
  const srv = makeServer(), a = device(srv, 'u1'), b = device(srv, 'u1');
  a.set(DAF, { '2a': 'first' });
  await a.sync();
  await b.sync();
  a.set(DAF, { '2a': 'one' });
  b.set(DAF, { '2a': 'two' });
  await a.sync();
  await b.sync();
  const rev = b.engine.conflicts()[0].rev;
  const posts = srv.log.posts;
  async function refused(shown) {
    try {
      await b.engine.resolve('daf:2a', { value: 'combined', shown });
    } catch (e) { return e.stale; }
    return false;
  }
  ok('a stale screen cannot silently settle a newer revision',
    await refused({ rev: rev - 1, local: 'two' }) && srv.log.posts === posts);
  ok('the same revision with a different local version also needs review',
    await refused({ rev, local: 'older' }) && srv.log.posts === posts);
  srv.log.hold = async () => {
    b.set(DAF, { '2a': 'still typing' });
    const state = b.get(S.SIDE);
    state.items['daf:5b'] = { rev: 9, sv: 'del' };
    b.set(S.SIDE, state);
  };
  ok('typing during the request survives the acknowledgement',
    await refused({ rev, local: 'two' }) && b.get(DAF)['2a'] === 'still typing' &&
      b.get(S.SIDE).items['daf:5b'].rev === 9);
  srv.log.hold = null;
  await b.sync();
  const versions = b.engine.conflicts()[0]?.versions.map((v) => v.value) || [];
  ok('the next sync keeps the combined and the newer local text for a fresh decision',
    versions.includes('combined') && versions.includes('still typing'));
}
{
  const srv = makeServer(), a = device(srv, 'first');
  a.set(DAF, { '2a': 'old account only' });
  srv.log.hold = async () => {
    a.owner = 'next';
    a.storage.removeItem(DAF);
    a.storage.removeItem(S.SIDE);
    throw Error('connection dropped');
  };
  let error;
  try { await a.sync(); } catch (e) { error = e; }
  ok('a failed write after account change cannot restore the previous side record',
    error && !a.storage.getItem(S.SIDE) && !a.storage.getItem(DAF));
}
console.log('offline, retries, stale responses, duplicates');
{
  const srv = makeServer(),
    a = device(srv, 'u1');
  a.set(PN, { '2a': [pn('p1', 'one')] });
  a.offline = true;
  let e = null;
  try {
    await a.sync();
  } catch (x) {
    e = x;
  }
  ok('offline sync fails without touching notes', !!e && a.get(PN)['2a'][0].text === 'one');
  a.set(PN, { '2a': [pn('p1', 'one edited', '2a', 2), pn('p2', 'two')] });
  a.offline = false;
  await a.sync();
  await a.sync();
  await a.sync();
  const items = (await store.list(srv.db, 'u1')).filter((i) => !i.deleted);
  ok('repeated syncs create no duplicates', items.length === 2 && items.every((i) => i.rev <= 2), JSON.stringify(items.map((i) => [i.id, i.rev])));
  // the first request got through but its answer was lost
  const b = device(srv, 'u1');
  b.set(DAF, { '9a': 'lost answer' });
  const real = b.engine;
  srv.log.fail = false;
  b.offline = false;
  await b.sync();
  ok('first upload stored once', (await store.list(srv.db, 'u1')).filter((i) => i.id === 'daf:9a').length === 1);
  // a retry with the same content after the answer was lost is a no-op
  const again = await store.apply(srv.db, 'u1', [{ id: 'daf:9a', base: 0, value: 'lost answer', writer: 'someone' }]);
  ok('a replayed write is a no-op', again[0].status === 'noop');
  // a second tab running at the same time
  const t1 = device(srv, 'u1'),
    t2 = { ...t1 };
  t1.set(DAF, { '10a': 'tab note' });
  const results = await Promise.all([t1.sync(), t1.sync()]);
  ok('two syncs at once leave one note', (await store.list(srv.db, 'u1')).filter((i) => i.id === 'daf:10a').length === 1 && !!results);
  // two devices create the same new note concurrently with different text
  const c = device(srv, 'u9'),
    d = device(srv, 'u9');
  c.set(DAF, { '11a': 'C text' });
  d.set(DAF, { '11a': 'D text' });
  await Promise.all([c.sync(), d.sync()]);
  const items9 = (await store.list(srv.db, 'u9')).filter((i) => i.id === 'daf:11a');
  ok('simultaneous creation keeps both versions on one note', items9.length === 1 && items9[0].alts.length === 1);
  // a write that lands while the other device's request is in flight
  const f = device(srv, 'u7'),
    g = device(srv, 'u7');
  f.set(DAF, { '12a': 'start' });
  await f.sync();
  await g.sync();
  f.set(DAF, { '12a': 'F' });
  g.set(DAF, { '12a': 'G' });
  srv.log.hold = async () => {
    srv.log.hold = null;
    await g.sync();
  };
  await f.sync();
  await f.sync();
  const it = (await store.list(srv.db, 'u7')).find((i) => i.id === 'daf:12a');
  ok('a save that raced another is kept next to it, not over it', it.alts.length === 1 && [it.value, it.alts[0].value].sort().join() === 'F,G', JSON.stringify(it));
  // an edit made while a sync is running is not replaced by that sync
  const h = device(srv, 'u8');
  h.set(DAF, { '13a': 'v1' });
  await h.sync();
  const h2 = device(srv, 'u8');
  await h2.sync();
  h2.set(DAF, { '13a': 'v2' });
  await h2.sync();
  h.typing = true;
  await h.sync();
  ok('nothing is replaced while the reader is typing', h.get(DAF)['13a'] === 'v1');
  h.typing = false;
  await h.sync();
  ok('and it arrives once they stop', h.get(DAF)['13a'] === 'v2');
}

console.log('failed saves and refused notes');
{
  const srv = makeServer(),
    a = device(srv, 'u1');
  a.set(DAF, { '2a': 'ok note', '3b': 'x'.repeat(70000) });
  a.set(BK, 'book note');
  await a.sync();
  const got = (await store.list(srv.db, 'u1')).map((i) => i.id).sort();
  ok('one refused note does not stop the others', got.join() === ['bk:' + BK, 'daf:2a'].sort().join(), got.join());
  ok('the refused note stays on this device', a.get(DAF)['3b'].length === 70000);
  const before = srv.log.posts;
  await a.sync();
  ok('and is not sent again until it changes', srv.log.posts === before);
  srv.log.fail = true;
  a.set(DAF, { ...a.get(DAF), '2a': 'changed' });
  let e = null;
  try {
    await a.sync();
  } catch (x) {
    e = x;
  }
  srv.log.fail = false;
  ok('a server error is reported', !!e);
  ok('and the edit is still here', a.get(DAF)['2a'] === 'changed');
  await a.sync();
  ok('then goes up on the next try', (await store.list(srv.db, 'u1')).find((i) => i.id === 'daf:2a').value === 'changed');
}

console.log('account isolation');
{
  const srv = makeServer(),
    a1 = device(srv, 'alice'),
    b1 = device(srv, 'bob');
  a1.set(DAF, { '2a': 'alice private' });
  b1.set(DAF, { '2a': 'bob private' });
  await a1.sync();
  await b1.sync();
  ok('same daf, different accounts, no conflict', a1.engine.conflicts().length === 0 && b1.engine.conflicts().length === 0);
  ok('each account holds only its own text', (await store.list(srv.db, 'alice'))[0].value === 'alice private' && (await store.list(srv.db, 'bob'))[0].value === 'bob private');
  // a tab whose account changed cannot send
  const stale = device(srv, 'alice');
  stale.set(DAF, { '5a': 'late' });
  stale.owner = 'bob';
  let e = null;
  try {
    await stale.sync();
  } catch (x) {
    e = x;
  }
  ok('a tab that is no longer the account refuses to sync', !!e && (await store.list(srv.db, 'alice')).every((i) => i.id !== 'daf:5a') && (await store.list(srv.db, 'bob')).every((i) => i.id !== 'daf:5a'));
  // conflicts live in the bookkeeping key, which is set aside per account
  const cloud = (await import('node:fs')).readFileSync(path.join(root, 'src/js/cloud.js'), 'utf8'),
    stateKeys = require(path.join(root, 'worker/state-keys.js'));
  ok('the bookkeeping key is private to the account in the browser', /LOCAL_PRIVATE = \[[^\]]*'iyun\.notesync\.v1'/.test(cloud));
  ok('and refused by the server as a synced key', !stateKeys.isSyncKey('iyun.notesync.v1'));
  ok('a note key is not synced as a whole value any more', cloud.includes('isNoteKey(k)) return false'));
}

console.log('migration and old pages');
{
  const srv = makeServer();
  // an account from before this change: notes only in the old rows
  srv.db.setLegacy('old', DAF, JSON.stringify({ '2a': 'legacy note', '3a': 'another' }));
  srv.db.setLegacy('old', PN, JSON.stringify({ '2a': [pn('p9', 'phrase')] }));
  srv.db.setLegacy('old', BK, JSON.stringify('book legacy'));
  const dev = device(srv, 'old');
  await dev.sync();
  ok('existing notes arrive on a new device', dev.get(DAF)['2a'] === 'legacy note' && dev.get(PN)['2a'][0].id === 'p9' && dev.get(BK) === 'book legacy', JSON.stringify([dev.get(DAF), dev.get(PN), dev.get(BK)]));
  ok('nothing was marked as a conflict', dev.engine.conflicts().length === 0);
  // an older page edits through the old route: write the whole value
  srv.db.setLegacy('old', DAF, JSON.stringify({ '2a': 'legacy note edited', '3a': 'another' }));
  const dev2 = device(srv, 'old');
  await dev2.sync();
  ok('an older page edit is folded in cleanly', dev2.get(DAF)['2a'] === 'legacy note edited' && dev2.engine.conflicts().length === 0);
  // an older page deletes a note
  srv.db.setLegacy('old', DAF, JSON.stringify({ '2a': 'legacy note edited' }));
  await dev2.sync();
  ok('an older page deletion becomes a deletion', !('3a' in dev2.get(DAF)));
  // an older page and a newer one change the same note
  const fresh = device(srv, 'old');
  await fresh.sync();
  fresh.set(DAF, { '2a': 'new page text' });
  await fresh.sync();
  srv.db.setLegacy('old', DAF, JSON.stringify({ '2a': 'old page text' }));
  await fresh.sync();
  ok('a clash with an older page keeps both', fresh.engine.conflicts().length === 1 && fresh.engine.conflicts()[0].versions.length === 2);
  // rollback: the old rows are always the current notes
  const legacyNow = JSON.parse(srv.state.get('old|' + DAF).value);
  ok('the old rows keep holding the saved notes (rollback)', typeof legacyNow['2a'] === 'string');
  await fresh.engine.resolve('daf:2a', { value: 'settled' });
  ok('the old rows follow a resolution', JSON.parse(srv.state.get('old|' + DAF).value)['2a'] === 'settled');
  ok('a deleted note leaves the old rows', (() => {
    const v = srv.state.get('old|' + DAF);
    return !v || !('3a' in JSON.parse(v.value));
  })());
}

console.log('phrase notes and book notes');
{
  const srv = makeServer(),
    a = device(srv, 'u1'),
    b = device(srv, 'u1');
  a.set(PN, { '2a': [pn('p1', 'first')] });
  await a.sync();
  await b.sync();
  b.set(PN, { '2a': [pn('p1', 'first'), pn('p2', 'second from B')] });
  a.set(PN, { '2a': [pn('p1', 'first'), pn('p3', 'third from A')] });
  await a.sync();
  await b.sync();
  await a.sync();
  const texts = (d) => d.get(PN)['2a'].map((n) => n.id).sort().join();
  ok('notes added on two devices on one daf both survive', texts(a) === 'p1,p2,p3' && texts(b) === 'p1,p2,p3', texts(a) + ' / ' + texts(b));
  b.set(PN, { '2a': b.get(PN)['2a'].map((n) => (n.id === 'p1' ? { ...n, text: 'B edit' } : n)) });
  a.set(PN, { '2a': a.get(PN)['2a'].map((n) => (n.id === 'p1' ? { ...n, text: 'A edit' } : n)) });
  await a.sync();
  await b.sync();
  ok('one phrase note edited twice is a conflict on that note only', b.engine.conflicts().length === 1 && b.engine.conflicts()[0].id === 'pn:p1');
  await b.engine.resolve('pn:p1', { value: { ...pn('p1', 'A edit + B edit'), updated: 9 } });
  await a.sync();
  ok('the phrase note settles on both', a.get(PN)['2a'].find((n) => n.id === 'p1').text === 'A edit + B edit' && a.get(PN)['2a'].length === 3);
  a.set(BK, 'book A');
  b.set(BK, 'book B');
  await a.sync();
  await b.sync();
  ok('book notes conflict per note', b.engine.conflicts().some((c) => c.id === 'bk:' + BK));
  b.set(PN, {});
  b.set('iyun.daf.hl.v1', { x: 1 });
  ok('other keys are not touched by note sync', b.get('iyun.daf.hl.v1').x === 1);
}

console.log(failed ? '\n' + failed + ' of ' + total + ' failed' : '\nall ' + total + ' checks passed');
process.exit(failed ? 1 : 0);
