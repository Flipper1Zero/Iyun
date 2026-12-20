// notes through cloud.js: sign-in, sign-out and account switching with note conflicts, loads cloud.js and the note files in a vm with a fake browser whose server runs the real note rules, run: node tests/unit/notes-cloud-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { makeServer } from './lib/notes-fake-server.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const store = require(path.join(root, 'worker/notes-store.js'));
const srcOf = (f) => fs.readFileSync(clientPath(root, f), 'utf8');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const srv = makeServer();
const stateKeys = require(path.join(root, 'worker/state-keys.js'));
// every key a page tried to upload through the plain state route, the real server refuses the keys that are not synced ones
const uploads = [];
function browser(ls0 = {}) {
  const mem = { ...ls0 };
  const ls = {
    get length() {
      return Object.keys(mem).length;
    },
    key: (i) => Object.keys(mem)[i] ?? null,
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => {
      mem[k] = String(v);
    },
    removeItem: (k) => {
      delete mem[k];
    },
  };
  let me = null,
    next = null,
    offline = false,
    reloaded = false;
  const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
  const fetchStub = async (url, o = {}) => {
    const route = String(url).replace('/api/', '');
    if (offline) throw Error('offline');
    if (route === 'status') return reply(200, { ok: true, server: true });
    if (route === 'auth/me') return reply(200, { user: me });
    if (route === 'auth/signout') return ((me = null), reply(200, {}));
    if (route.startsWith('auth/signin')) return ((me = next), reply(200, { user: me }));
    if (route === 'notes') {
      if (!me) return reply(401, { error: 'sign in' });
      // the real server refuses a tab that believes it is another account
      if ((o.headers || {})['x-iyun-owner'] && o.headers['x-iyun-owner'] !== me.id) return reply(409, { error: 'different account' });
      if (o.method === 'POST') return reply(200, { results: JSON.parse(JSON.stringify(await store.apply(srv.db, me.id, JSON.parse(o.body).ops))) });
      return reply(200, { items: JSON.parse(JSON.stringify(await store.list(srv.db, me.id))) });
    }
    if (route.startsWith('state') && o.method === 'PUT') {
      const key = JSON.parse(o.body).key;
      uploads.push(key);
      if (!stateKeys.isSyncKey(key)) return reply(400, { error: 'Invalid state key.' });
    }
    if (route.startsWith('state')) return reply(200, { items: [], value: o.method === 'PUT' ? JSON.parse(o.body).value : null, ok: true });
    return reply(200, {});
  };
  const events = [];
  const win = { addEventListener() {}, dispatchEvent: (e) => events.push(e), CustomEvent: class { constructor(t, d) { this.type = t; this.detail = d && d.detail; } }, EventSource: undefined, confirm: () => true };
  const ctx = vm.createContext({
    window: win,
    localStorage: ls,
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { documentElement: { dataset: {}, classList: { toggle() {}, add() {}, remove() {} } }, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: {}, createElement: () => ({}), activeElement: null },
    location: { reload() { reloaded = true; } },
    fetch: fetchStub,
    console,
    setInterval() {},
    setTimeout,
    clearTimeout,
    CustomEvent: win.CustomEvent,
    EventSource: class { addEventListener() {} close() {} },
    navigator: {},
  });
  for (const f of ['notes-items.js', 'notes-sync.js', 'cloud.js']) vm.runInContext(srcOf(f), ctx);
  return { mem, cloud: () => win.IYUN_CLOUD, setMe: (u) => (next = u), setOffline: (v) => (offline = v), reloaded: () => reloaded, events };
}
const A = { id: 'user-a', name: 'A' },
  B = { id: 'user-b', name: 'B' };
const DAF = 'iyun.daf.notes';
const br = browser();
const cloud = br.cloud();
await cloud.ready;
const signIn = async (u) => {
  br.setMe(u);
  await cloud.signIn('x', 'y');
};

console.log('conflicts belong to one account');
// account A already has daf 2a saved from another device
await store.apply(srv.db, 'user-a', [{ id: 'daf:2a', base: 0, value: 'saved from the laptop', writer: 'laptop' }]);
br.mem[DAF] = JSON.stringify({ '2a': 'typed as a guest on this browser', '9b': 'only here' });
await signIn(A);
const conflicts = cloud.noteConflicts();
ok('signing in with a different local note keeps both versions', conflicts.length === 1 && conflicts[0].id === 'daf:2a' && conflicts[0].versions.length === 2, JSON.stringify(conflicts));
ok('the local note is still on the page', JSON.parse(br.mem[DAF])['2a'] === 'typed as a guest on this browser');
ok('the note that had no clash was uploaded', (await store.list(srv.db, 'user-a')).some((i) => i.id === 'daf:9b'));
ok('a conflict event was announced', br.events.some((e) => e.type === 'iyun:notesconflicts' && e.detail.count === 1));
await signIn(B);
ok('account B sees no conflicts', cloud.noteConflicts().length === 0);
ok('B does not see A notes', !br.mem[DAF] || !/laptop|guest|only here/.test(br.mem[DAF]), br.mem[DAF]);
ok('B does not see A bookkeeping', !('iyun.notesync.v1' in br.mem) || !/daf:2a/.test(br.mem['iyun.notesync.v1']));
ok("A's notes and bookkeeping are set aside under A", 'iyun.stash.user-a.iyun.daf.notes' in br.mem && 'iyun.stash.user-a.iyun.notesync.v1' in br.mem);
br.mem[DAF] = JSON.stringify({ '2a': 'bob note' });
await cloud.sync();
ok('B notes upload to B only', (await store.list(srv.db, 'user-b')).length === 1 && (await store.list(srv.db, 'user-b'))[0].value === 'bob note' && (await store.list(srv.db, 'user-a')).every((i) => i.value !== 'bob note'));
await signIn(A);
ok('back as A the conflict is still waiting', cloud.noteConflicts().length === 1);
ok('and A local text is back', JSON.parse(br.mem[DAF])['2a'] === 'typed as a guest on this browser');
ok('without any of B', !/bob note/.test(br.mem[DAF]));

ok('the bookkeeping key was never uploaded and no note went up whole', !uploads.some((k) => k === 'iyun.notesync.v1' || k === DAF || k === 'iyun.daf.pnotes.v1' || k.startsWith('iyun.book.')), uploads.join());
// the server refuses the bookkeeping key outright, so a page that tried would be told no
ok('and the server would refuse it if a page did', !stateKeys.isSyncKey('iyun.notesync.v1'));

console.log('settling it');
await cloud.resolveNote('daf:2a', { value: 'both, joined' });
ok('the choice is saved and shown', cloud.noteConflicts().length === 0 && JSON.parse(br.mem[DAF])['2a'] === 'both, joined');
ok('the account holds it', (await store.list(srv.db, 'user-a')).find((i) => i.id === 'daf:2a').value === 'both, joined');

console.log('sign-out');
br.mem[DAF] = JSON.stringify({ '2a': 'both, joined', '9b': 'only here', '7c': 'typed just before sign out' });
br.setOffline(true);
let err = null;
try {
  await cloud.signOut();
} catch (e) {
  err = e;
}
ok('sign-out waits when the notes cannot be saved', !!err && JSON.parse(br.mem[DAF])['7c'] === 'typed just before sign out');
br.setOffline(false);
await cloud.signOut();
ok('after sign-out the note reached the account', (await store.list(srv.db, 'user-a')).some((i) => i.id === 'daf:7c' && i.value === 'typed just before sign out'));
ok('and the browser holds none of A notes', !br.mem[DAF] && !('iyun.notesync.v1' in br.mem));

console.log(failed ? '\n' + failed + ' of ' + total + ' failed' : '\nall ' + total + ' checks passed');
process.exit(failed ? 1 : 0);
