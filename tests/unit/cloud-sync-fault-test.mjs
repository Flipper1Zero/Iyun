// sync fault tolerance: one key the server refuses must not stop the other keys or the pull, and sign-out keeps what could not be saved, loads cloud.js in a vm with a fake browser, run: node tests/unit/cloud-sync-fault-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = fs.readFileSync(clientPath(root, 'cloud.js'), 'utf8');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
function browser(store, { signoutFails = false, withServer = false, quota = null, stateReply = null, corrupt = false, initiallyOffline = false, initialUser = null } = {}) {
  const ls = {
    get length() {
      return Object.keys(store).length;
    },
    key: (i) => Object.keys(store)[i] ?? null,
    getItem: (k) => (corrupt ? '{not json[' : (k in store ? store[k] : null)),
    setItem: (k, v) => {
      if (quota && quota(k, String(v)))
        throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      store[k] = String(v);
    },
    removeItem: (k) => {
      delete store[k];
    },
  };
  const authCalls = [];
  let me = initialUser,
    putRule = () => null,
    puts = [],
    gets = 0,
    offline = initiallyOffline,
    putFail = false,
    reloaded = false;
  const fetchStub = async (url, o = {}) => {
    const route = String(url).replace('/api/', '');
    const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
    if (offline) throw Error('offline');
    if (route === 'status') return reply(200, { ok: true, server: withServer });
    if (route === 'auth/me') return reply(200, { user: me });
    if (route.startsWith('auth/')) authCalls.push(route);
    if (route === 'auth/signout')
      return signoutFails ? reply(500, { error: 'down' }) : ((me = null), reply(200, {}));
    if (route.startsWith('auth/signin')) return reply(200, { user: me });
    if (route.startsWith('state') && (o.method || 'GET') === 'GET') gets++;
    if (route.startsWith('state') && (o.method || 'GET') === 'PUT') {
      const key = JSON.parse(o.body).key;
      puts.push(key);
      const status = putRule(key);
      if (status) return reply(status, { error: 'refused ' + status });
    }
    if (route.startsWith('state') && putFail && (o.method || 'GET') === 'PUT')
      return reply(503, { error: 'offline' });
    if (route.startsWith('state') && stateReply) {
      const data = await stateReply(o);
      if (data) return reply(200, data);
    }
    if (route.startsWith('state')) return reply(200, { items: [], value: o.method === 'PUT' ? JSON.parse(o.body).value : null, ok: true });
    return reply(200, {});
  };
  const handlers = {}, timers = [];
  const win = {
    addEventListener(t, f) {
      (handlers[t] ||= []).push(f);
    },
    dispatchEvent() {},
    EventSource: undefined,
    confirm: () => true,
  };
  const ctx = vm.createContext({
    window: win,
    localStorage: ls,
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: {
      documentElement: { dataset: {}, classList: { toggle() {}, add() {}, remove() {} } },
      addEventListener() {},
      querySelector: () => null,
      querySelectorAll: () => [],
      body: {},
      createElement: () => ({}),
    },
    location: {
      reload() {
        reloaded = true;
      },
    },
    fetch: fetchStub,
    console,
    setInterval(fn) { timers.push(fn); },
    setTimeout,
    clearTimeout,
    CustomEvent: class {},
    EventSource: class {
      addEventListener() {}
      close() {}
    },
    navigator: {},
  });
  vm.runInContext(src, ctx);
  return {
    handlers,
    timers,
    setOffline: value => { offline = value; },
    authCalls,
    putFails: (v) => (putFail = v),
    rule: (f) => (putRule = f),
    puts: () => puts,
    gets: () => gets,
    cloud: () => win.IYUN_CLOUD,
    setMe: (u) => (me = u),
    reloaded: () => reloaded,
    store,
  };
}

const A = { id: 'user-a', name: 'A' };
async function signedIn(st) {
  const b = browser(st);
  b.setMe(A);
  await b.cloud().signIn('x', 'y');
  return b;
}
console.log('one refused key does not stop the others');
{
  const st = {};
  const b = await signedIn(st);
  const c = b.cloud();
  st['iyun.daf.hl.v1'] = '[1]';
  st['iyun.daf.notes'] = '{"n":1}';
  st['iyun.daf.pnotes.v1'] = '{"p":1}';
  b.rule((k) => (k === 'iyun.daf.hl.v1' ? 413 : null));
  let threw = null;
  try {
    await c.sync();
  } catch (e) {
    threw = e;
  }
  ok('a refused key (413) does not make the sync fail', !threw, threw && threw.message);
  ok('the keys after it still went up', b.puts().includes('iyun.daf.notes') && b.puts().includes('iyun.daf.pnotes.v1'), b.puts().join());
  ok('the account was still pulled afterwards', b.gets() >= 1);
  ok('the refused key is reported', (c.syncProblems || []).join() === 'iyun.daf.hl.v1', JSON.stringify(c.syncProblems));
  ok('the refused value stays on this device', st['iyun.daf.hl.v1'] === '[1]');
  const before = b.puts().filter((k) => k === 'iyun.daf.hl.v1').length;
  await c.sync();
  ok('an unchanged refused key is not retried every round', b.puts().filter((k) => k === 'iyun.daf.hl.v1').length === before);
  st['iyun.daf.hl.v1'] = '[1,2]';
  b.rule(() => null);
  await c.sync();
  ok('once it changes it is tried again and the problem clears', (c.syncProblems || []).length === 0 && b.puts().filter((k) => k === 'iyun.daf.hl.v1').length === before + 1);
}
console.log('a bad connection still stops the round');
{
  const st = {};
  const b = await signedIn(st);
  st['iyun.daf.notes'] = '{"n":1}';
  b.rule(() => 503);
  let threw = false;
  try {
    await b.cloud().sync();
  } catch {
    threw = true;
  }
  ok('a server error (503) is reported as a failed sync and is retried later', threw && !(b.cloud().syncProblems || []).length);
  // the server says this browser is another account now: that stops the round, it is never filed as a refused item
  const st2 = {};
  const b2 = await signedIn(st2);
  st2['iyun.daf.notes'] = '{"n":2}';
  b2.rule(() => 409);
  let threw2 = false;
  try {
    await b2.cloud().sync();
  } catch {
    threw2 = true;
  }
  ok('an account mismatch (409) stops the sync instead of being set aside', threw2 && !(b2.cloud().syncProblems || []).length);
}
console.log('sign-out keeps what could not be saved');
{
  const st = {};
  const b = await signedIn(st);
  st['iyun.daf.hl.v1'] = '[9]';
  st['iyun.daf.notes'] = '{"n":2}';
  b.rule((k) => (k === 'iyun.daf.hl.v1' ? 400 : null));
  let threw = null;
  try {
    await b.cloud().signOut();
  } catch (e) {
    threw = e;
  }
  ok('sign-out completes even though one key can never be saved', !threw && b.reloaded(), threw && threw.message);
  ok('the key the server refused is kept in the stash for the same account', st['iyun.stash.user-a.iyun.daf.hl.v1'] === '[9]', Object.keys(st).join());
  ok('it is no longer in the live keys for the next person', st['iyun.daf.hl.v1'] == null);
  ok('the saved notes were not stashed', st['iyun.stash.user-a.iyun.daf.notes'] == null);
}
console.log('sign-out still refuses on a bad connection');
{
  const st = {};
  const b = await signedIn(st);
  st['iyun.daf.notes'] = '{"n":3}';
  b.rule(() => 502);
  let threw = false;
  try {
    await b.cloud().signOut();
  } catch {
    threw = true;
  }
  ok('an interrupted save still blocks sign-out and keeps the notes', threw && !b.reloaded() && st['iyun.daf.notes'] === '{"n":3}');
}
console.log(failed ? failed + ' of ' + total + ' checks failed' : 'all ' + total + ' passed');
process.exit(failed ? 1 : 0);
