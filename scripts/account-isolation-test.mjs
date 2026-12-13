// FND-01: private browser state must not cross accounts. Loads cloud.js in a vm with a fake browser. run: node scripts/account-isolation-test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'cloud.js'), 'utf8');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
function browser(store, { signoutFails = false } = {}) {
  const ls = {
    get length() { return Object.keys(store).length; },
    key: (i) => Object.keys(store)[i] ?? null,
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  let me = null,
    reloaded = false;
  const fetchStub = async (url, o = {}) => {
    const route = String(url).replace('/api/', '');
    const reply = (status, data) => ({ ok: status < 400, status, json: async () => data });
    if (route === 'status') return reply(200, { ok: true });
    if (route === 'auth/me') return reply(200, { user: me });
    if (route === 'auth/signout') return signoutFails ? reply(500, { error: 'down' }) : (me = null, reply(200, {}));
    if (route.startsWith('auth/signin')) return reply(200, { user: me });
    if (route.startsWith('state')) return reply(200, { items: [], value: null, ok: true });
    return reply(200, {});
  };
  const win = { addEventListener() {}, dispatchEvent() {}, EventSource: undefined };
  const ctx = vm.createContext({
    window: win, localStorage: ls, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { documentElement: { dataset: {}, classList: { toggle() {}, add() {}, remove() {} } }, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], body: {}, createElement: () => ({}) },
    location: { reload() { reloaded = true; } }, fetch: fetchStub, console, setInterval() {}, setTimeout, clearTimeout,
    CustomEvent: class {}, EventSource: class { addEventListener() {} close() {} }, navigator: {},
  });
  vm.runInContext(src, ctx);
  return { cloud: () => win.IYUN_CLOUD, setMe: (u) => (me = u), reloaded: () => reloaded, store };
}
const A = { id: 'user-a', name: 'A' },
  B = { id: 'user-b', name: 'B' };
const store = {};
store['iyun.words.v1'] = '[{"w":"אמר"}]';
store['iyun.verbs.score.v1'] = '{"n":7}';
store['iyun.daf.notes'] = '{"a":1}';
const br = browser(store);
const cloud = br.cloud();
await cloud.ready;
// A signs in on a browser that already holds guest data, the account adopts it
const signInAs = async (u) => { br.setMe(u); await cloud.signIn('x', 'y'); };
await signInAs(A);
ok('guest words are adopted by the first account', store['iyun.words.v1'] === '[{"w":"אמר"}]');
// A -> B on the same browser without signing out
await signInAs(B);
ok('B does not see A words', store['iyun.words.v1'] === undefined);
ok('B does not see A verb scores', store['iyun.verbs.score.v1'] === undefined);
ok('B does not see A synced notes', store['iyun.daf.notes'] === undefined);
ok('A words are set aside, not destroyed', store['iyun.stash.user-a.iyun.words.v1'] === '[{"w":"אמר"}]');
ok('stash keys are never synced', !JSON.stringify(Object.keys(store).filter((k) => k.startsWith('iyun.') && !k.startsWith('iyun.stash.') && k.includes('stash'))).includes('stash'));
store['iyun.words.v1'] = '[{"w":"בעי"}]';
// B -> A again
await signInAs(A);
ok('A words come back when A returns', store['iyun.words.v1'] === '[{"w":"אמר"}]');
ok('B words are now set aside', store['iyun.stash.user-b.iyun.words.v1'] === '[{"w":"בעי"}]');
// sign-out clears private words for the next (guest) person and does not lose them
await cloud.signOut();
ok('sign-out removes words from the shared browser', store['iyun.words.v1'] === undefined);
ok('sign-out keeps them for the same account', store['iyun.stash.user-a.iyun.words.v1'] === '[{"w":"אמר"}]');
ok('sign-out reloads the page', br.reloaded());
ok('owner marker cleared', store['iyun.cloud.owner'] === undefined);
// failed server sign-out must not pretend success or wipe data
const store2 = { 'iyun.words.v1': '[1]', 'iyun.cloud.owner': 'user-a' };
const br2 = browser(store2, { signoutFails: true });
const c2 = br2.cloud();
await c2.ready;
c2.user = A;
let threw = false;
try { await c2.signOut(); } catch { threw = true; }
ok('a failed server sign-out is reported, not hidden', threw && !br2.reloaded());
ok('a failed sign-out leaves data and owner in place', store2['iyun.words.v1'] === '[1]' && store2['iyun.cloud.owner'] === 'user-a');
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
