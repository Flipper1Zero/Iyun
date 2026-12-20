'use strict';
// the server half of per-note sync (docs/NOTES-SYNC.md), both runtimes (server.js on sqlite, the worker on d1) hand this a small adapter for their database so the rules exist once, the rules themselves are in src/js/notes-items.js

const N = require('../src/js/notes-items.js');

const MAX_OPS = 50,
  CAS_TRIES = 25;
const MARK = '~l:'; // bookkeeping rows in the same table, never sent to a reader

function parse(r) {
  if (!r) return null;
  let value = null,
    alts = [];
  try {
    value = r.value == null ? null : JSON.parse(r.value);
  } catch {}
  try {
    alts = JSON.parse(r.alts || '[]');
  } catch {}
  return { id: r.id, rev: r.rev, value, deleted: !!r.deleted, alts, writer: r.writer || '', wbase: r.wbase | 0, updatedAt: r.updated_at };
}
function toRow(id, next) {
  return {
    id,
    rev: next.rev,
    value: next.deleted ? null : JSON.stringify(next.value),
    deleted: next.deleted ? 1 : 0,
    alts: JSON.stringify(next.alts || []),
    writer: next.writer || '',
    wbase: next.wbase | 0,
    updated_at: next.updatedAt,
  };
}
// what a reader is told about one note
function view(it) {
  return { id: it.id, rev: it.rev, value: it.deleted ? null : it.value, deleted: !!it.deleted, alts: it.alts || [], updatedAt: it.updatedAt };
}

// one write on one note, retried when another request got in first (the saved revision is the lock), returns { status, item } with status ok | noop | conflict | stale | full | invalid | limit
async function writeOne(a, uid, w, now = Date.now()) {
  const id = w && w.id;
  if (!N.kindOfId(id)) return { status: 'invalid', error: 'Invalid note id.' };
  const del = w.deleted === true;
  if (!del) {
    const bad = N.check(id, w.value);
    if (bad) return { status: 'invalid', error: bad };
  }
  const input = { base: Number.isInteger(w.base) && w.base >= 0 ? w.base : 0, value: w.value, deleted: del, resolve: w.resolve === true, writer: typeof w.writer === 'string' ? w.writer.slice(0, 64) : '' };
  for (let i = 0; i < CAS_TRIES; i++) {
    const row = parse(await a.get(uid, id));
    const res = N.decide(row, input, row ? Math.max(now, row.updatedAt + 1) : now);
    if (res.status === 'noop' || res.status === 'stale' || res.status === 'full') return { status: res.status, item: row && view(row) };
    let won;
    if (!row) {
      if ((await a.count(uid)) >= N.MAX_ITEMS) return { status: 'limit', error: 'You have too many synced notes. Delete some and try again.' };
      won = await a.insert(uid, toRow(id, res.next));
    } else won = await a.cas(uid, toRow(id, res.next), row.rev);
    if (won) return { status: res.status, item: view({ id, ...res.next }) };
    await new Promise((r) => setTimeout(r, 3 + Math.random() * 12 * (i + 1)));
  }
  return { status: 'busy', error: 'Too many saves at once. Please try again.' };
}

// the old shape of a key (what browsers before per-note sync read and write), rebuilt from the notes so an older page, or a rolled back server, still finds every note in the place it expects
async function mirror(a, uid, key) {
  const kind = N.kindOfKey(key);
  const rows = (await a.family(uid, kind === 'bk' ? 'bk:' + key : kind + ':', kind === 'bk')).map(parse).filter((x) => x && !x.deleted && N.keyOfItem(x.id) === key);
  const stored = N.assemble(key, rows);
  const empty = stored == null || (typeof stored === 'object' && !Object.keys(stored).length);
  const u = await a.setLegacy(uid, key, empty ? null : JSON.stringify(stored));
  const r = {};
  rows.forEach((x) => (r[x.id] = [x.rev, N.fp(x.value)]));
  await a.setMark(uid, MARK + key, JSON.stringify({ u: empty ? 0 : u, r }));
}

// anything written to the old routes since the last look is folded in: a note the older page changed is a write that builds on the revision it was shown (the one recorded when the key was last rebuilt), so one device's plain edits apply cleanly and a real clash with another device is kept as a second version, a note missing from what it sent is a deletion
async function importLegacy(a, uid) {
  for (const row of await a.legacyRows(uid)) {
    if (!N.isNoteKey(row.key)) continue;
    const mark = await a.getMark(uid, MARK + row.key);
    let m = null;
    try {
      m = mark ? JSON.parse(mark) : null;
    } catch {}
    if (m && m.u === row.updated_at) continue;
    let stored;
    try {
      stored = JSON.parse(row.value);
    } catch {
      continue;
    }
    const base = (m && m.r) || {},
      seen = new Set();
    // a note the older page did not change is skipped, one it changed counts as built on the saved revision only when the older page was also the last to write it, otherwise it is kept as a second version rather than replacing what a newer page saved (no silent last-write-wins)
    const baseFor = async (id) => {
      const cur = parse(await a.get(uid, id));
      return cur && cur.writer === 'legacy' && base[id] ? base[id][0] : 0;
    };
    for (const it of N.explode(row.key, stored)) {
      seen.add(it.id);
      if (base[it.id] && base[it.id][1] === N.fp(it.value)) continue;
      await writeOne(a, uid, { id: it.id, base: await baseFor(it.id), value: it.value, writer: 'legacy' });
    }
    for (const id of Object.keys(base)) if (!seen.has(id) && N.keyOfItem(id) === row.key) await writeOne(a, uid, { id, base: await baseFor(id), deleted: true, writer: 'legacy' });
    await mirror(a, uid, row.key);
  }
}

async function list(a, uid) {
  await importLegacy(a, uid);
  return (await a.all(uid)).filter((r) => !r.id.startsWith('~')).map((r) => view(parse(r)));
}

// a batch of writes, answers in order, a note that fails does not stop the ones after it
async function apply(a, uid, ops) {
  await importLegacy(a, uid);
  const out = [],
    touched = new Set();
  for (const w of ops.slice(0, MAX_OPS)) {
    const r = await writeOne(a, uid, w);
    out.push(r);
    if (['ok', 'conflict'].includes(r.status)) touched.add(N.keyOfItem(w.id));
  }
  for (const key of touched) await mirror(a, uid, key);
  return out;
}

module.exports = { writeOne, importLegacy, list, apply, mirror, MAX_OPS };
