// an in-memory stand-in for the two tables both runtimes have (user_notes and user_state), used by the notes tests so the real rules in worker/notes-store.js run without a database
// the same two tables both runtimes have, one object per server
export function makeServer() {
  const notes = new Map(), // `${uid}|${id}` -> row
    state = new Map(), // `${uid}|${key}` -> {value, updated_at}
    log = { posts: 0, fail: false, hold: null };
  const k = (u, i) => u + '|' + i;
  const db = {
    get: (u, id) => notes.get(k(u, id)) || null,
    all: (u) => [...notes.entries()].filter(([x]) => x.startsWith(u + '|')).map(([, r]) => r),
    count: (u) => db.all(u).filter((r) => !r.id.startsWith('~')).length,
    family: (u, prefix, exact) => db.all(u).filter((r) => (exact ? r.id === prefix : r.id.startsWith(prefix))),
    insert: (u, r) => {
      if (notes.has(k(u, r.id))) return false;
      notes.set(k(u, r.id), { ...r });
      return true;
    },
    cas: (u, r, expect) => {
      const cur = notes.get(k(u, r.id));
      if (!cur || cur.rev !== expect) return false;
      notes.set(k(u, r.id), { ...r });
      return true;
    },
    legacyRows: (u) => [...state.entries()].filter(([x]) => x.startsWith(u + '|')).map(([x, v]) => ({ key: x.slice(u.length + 1), ...v })),
    setLegacy: (u, key, value) => {
      if (value == null) {
        state.delete(k(u, key));
        return 0;
      }
      const prev = state.get(k(u, key)),
        now = Math.max(Date.now(), prev ? prev.updated_at + 1 : 0);
      state.set(k(u, key), { value, updated_at: now });
      return now;
    },
    getMark: (u, id) => (notes.get(k(u, id)) || {}).value || null,
    setMark: (u, id, value) => notes.set(k(u, id), { id, rev: 1, value, deleted: 0, alts: '[]', writer: '', wbase: 0, updated_at: Date.now() }),
  };
  return { db, notes, state, log };
}
