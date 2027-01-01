// fnd-01: private browser state must not cross accounts, loads cloud.js in a vm with a fake browser, run: node tests/unit/account-isolation-test.mjs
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
    cloud: () => win.IYUN_CLOUD,
    setMe: (u) => (me = u),
    reloaded: () => reloaded,
    store,
  };
}
const A = { id: 'user-a', name: 'A' },
  B = { id: 'user-b', name: 'B' };
const store = {};
store['iyun.words.v1'] = '[{"w":"אמר"}]';
store['iyun.verbs.score.v1'] = '{"n":7}';
store['iyun.daf.notes'] = '{"a":1}';
store['iyun.chazarah.v1'] = '{"v":1,"cards":{"x":{}}}';
const br = browser(store);
const cloud = br.cloud();
await cloud.ready;
// a signs in on a browser that already holds guest data, so the account adopts it
const signInAs = async (u) => {
  br.setMe(u);
  await cloud.signIn('x', 'y');
};
await signInAs(A);
ok('guest words are adopted by the first account', store['iyun.words.v1'] === '[{"w":"אמר"}]');
// a to b on the same browser without signing out
await signInAs(B);
ok('B does not see A words', store['iyun.words.v1'] === undefined);
ok('B does not see A verb scores', store['iyun.verbs.score.v1'] === undefined);
ok('B does not see A review cards (Chazarah)', store['iyun.chazarah.v1'] === undefined);
ok('B does not see A synced notes', store['iyun.daf.notes'] === undefined);
ok(
  'A words are set aside, not destroyed',
  store['iyun.stash.user-a.iyun.words.v1'] === '[{"w":"אמר"}]'
);
ok(
  'stash keys are never synced',
  !JSON.stringify(
    Object.keys(store).filter(
      (k) => k.startsWith('iyun.') && !k.startsWith('iyun.stash.') && k.includes('stash')
    )
  ).includes('stash')
);
store['iyun.words.v1'] = '[{"w":"בעי"}]';
// b to a again
await signInAs(A);
ok('A words come back when A returns', store['iyun.words.v1'] === '[{"w":"אמר"}]');
ok('B words are now set aside', store['iyun.stash.user-b.iyun.words.v1'] === '[{"w":"בעי"}]');
// sign-out clears private words for the next guest person and does not lose them
await cloud.signOut();
ok('sign-out removes words from the shared browser', store['iyun.words.v1'] === undefined);
ok(
  'sign-out keeps them for the same account',
  store['iyun.stash.user-a.iyun.words.v1'] === '[{"w":"אמר"}]'
);
ok('sign-out reloads the page', br.reloaded());
ok('owner marker cleared', store['iyun.cloud.owner'] === undefined);
// a failed server sign-out must not pretend success or wipe data
const store2 = { 'iyun.words.v1': '[1]', 'iyun.cloud.owner': 'user-a' };
const br2 = browser(store2, { signoutFails: true });
const c2 = br2.cloud();
await c2.ready;
c2.user = A;
let threw = false;
try {
  await c2.signOut();
} catch {
  threw = true;
}
ok('a failed server sign-out is reported, not hidden', threw && !br2.reloaded());
ok(
  'a failed sign-out leaves data and owner in place',
  store2['iyun.words.v1'] === '[1]' && store2['iyun.cloud.owner'] === 'user-a'
);

{
  const st = { 'iyun.golem.v1': '[{"q":"secret question"}]', 'iyun.recent.clearedAt': '100' };
  const b = browser(st),
    c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x', 'y');
  await c.signOut();
  ok(
    'Chipus history is gone from the browser after sign-out',
    st['iyun.golem.v1'] === undefined && st['iyun.recent.clearedAt'] === undefined
  );
  ok(
    'and is kept for the same account',
    st['iyun.stash.user-a.iyun.golem.v1'] === '[{"q":"secret question"}]'
  );
  b.setMe(B);
  await c.signIn('x', 'y');
  ok('another account sees no Chipus history', st['iyun.golem.v1'] === undefined);
  b.setMe(A);
  await c.signIn('x', 'y');
  ok(
    'the first account gets it back',
    st['iyun.golem.v1'] === '[{"q":"secret question"}]' && st['iyun.recent.clearedAt'] === '100'
  );
}
{
  // guest vocabulary already exists when an account with its own saved words signs in, so nothing is discarded
  const st = {
    'iyun.cloud.owner': 'user-a',
    'iyun.words.v1': JSON.stringify([
      { id: 'w1', head: 'א', form: 'א' },
      { id: 'w2', head: 'ב', form: 'ב' },
    ]),
    'iyun.verbs.score.v1': '{"a":1,"b":2}',
    'iyun.golem.v1': 'not json',
  };
  const b = browser(st),
    c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x', 'y');
  await c.signOut(); // a's copy is set aside, browser is now a guest
  st['iyun.words.v1'] = JSON.stringify([
    { id: 'w2', head: 'ב', form: 'ב' },
    { id: 'w3', head: 'ג', form: 'ג' },
  ]);
  st['iyun.verbs.score.v1'] = '{"b":9,"c":3}';
  st['iyun.golem.v1'] = 'guest text';
  b.setMe(A);
  await c.signIn('x', 'y');
  const ids = JSON.parse(st['iyun.words.v1'])
    .map((w) => w.id)
    .sort()
    .join();
  ok('guest and account vocabulary are united, no duplicates', ids === 'w1,w2,w3', ids);
  const sc = JSON.parse(st['iyun.verbs.score.v1']);
  ok(
    'score objects are merged, the account value wins a clash',
    sc.a === 1 && sc.b === 2 && sc.c === 3,
    JSON.stringify(sc)
  );
  ok(
    'unmergeable guest data is kept aside, not deleted',
    st['iyun.golem.v1'] === 'not json' &&
      st['iyun.stash.user-a.iyun.golem.v1.guest'] === 'guest text'
  );
}
{
  // study sets sit in a list inside an object, a set made while signed out has to join the account's sets and not disappear
  const set = (id, title) => ({ id, title, updated: '2026-12-31T00:00:00.000Z', cards: [{ id: id + '1', t: 'א', d: 'one', star: false }] });
  const again = async (mine, guest, key = 'iyun.sets.v1') => {
    const st = { 'iyun.cloud.owner': 'user-a', [key]: JSON.stringify(mine) };
    const b = browser(st), c = b.cloud();
    await c.ready;
    b.setMe(A);
    await c.signIn('x', 'y');
    await c.signOut();
    st[key] = JSON.stringify(guest);
    b.setMe(A);
    await c.signIn('x', 'y');
    return { now: JSON.parse(st[key]), aside: st['iyun.stash.user-a.' + key + '.guest'] };
  };
  const sets = (...list) => ({ v: 1, sets: list });
  let r = await again(sets(set('a', 'Mine')), sets(set('b', 'Made signed out')));
  ok('a study set made while signed out joins the account', r.now.sets.map((x) => x.title).join() === 'Mine,Made signed out' && r.now.v === 1, JSON.stringify(r.now));
  ok('nothing is set aside when nothing clashes', r.aside === undefined);
  r = await again(sets(set('a', 'Mine')), sets(set('a', 'Mine')));
  ok('the same set is not doubled', r.now.sets.length === 1 && r.aside === undefined);
  r = await again(sets(set('a', 'Mine')), sets(set('a', 'Changed'), set('b', 'New')));
  ok('a set changed on both sides keeps the account copy and sets the other aside', r.now.sets.map((x) => x.title).join() === 'Mine,New' && JSON.parse(r.aside).sets[0].title === 'Changed');
  const more = 'iyun.boards.v1', brd = (id, name) => ({ id, name, items: [], sources: [] });
  r = await again({ first: 'Mine', boards: [brd('ba', 'A')] }, { first: 'Guest', boards: [brd('bb', 'B')] }, more);
  ok('a teaching board made while signed out joins the account', r.now.boards.map((x) => x.name).join() === 'A,B' && r.now.first === 'Mine' && r.aside === undefined, JSON.stringify(r.now));
  r = await again({ first: '', boards: Array.from({ length: 19 }, (_, i) => brd('b' + i, 'n')) }, { first: '', boards: [brd('bz', 'Guest board')] }, more);
  ok('when there is no room for the board it is set aside', r.now.boards.length === 19 && /Guest board/.test(r.aside || ''));
  const flow = 'iyun.workspace.flow.v1', node = (text) => [{ id: 'n1', text }];
  r = await again({ 'daf:Berakhot:2a': node('mine') }, { 'daf:Berakhot:2b': node('guest') }, flow);
  ok('charts of different passages are joined', Object.keys(r.now).length === 2 && r.aside === undefined);
  r = await again({ 'daf:Berakhot:2a': node('mine') }, { 'daf:Berakhot:2a': node('guest') }, flow);
  ok('two charts of one passage: the second is set aside, not lost', r.now['daf:Berakhot:2a'][0].text === 'mine' && /guest/.test(r.aside || ''));
}
{
  // the same clash again and again: every copy is kept, the account's own stays in use and signing out keeps working
  const flow = 'iyun.workspace.flow.v1', chart = (t) => JSON.stringify({ 'daf:Berakhot:2a': [{ id: 'n1', label: t }] });
  const st = { 'iyun.cloud.owner': 'user-a', [flow]: chart('account') };
  const b = browser(st), c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x', 'y');
  for (const t of ['one', 'two', 'three', 'two']) {
    await c.signOut();
    st[flow] = chart(t);
    b.setMe(A);
    await c.signIn('x', 'y');
    ok('clash "' + t + '": the account chart stays in use', st[flow] === chart('account'), st[flow]);
  }
  const aside = Object.keys(st).filter((k) => k.endsWith('.guest')).map((k) => st[k]);
  ok('all three other charts are kept aside once', JSON.stringify(aside.sort()) === JSON.stringify([chart('one'), chart('two'), chart('three')].sort()), aside.join());
  await c.signOut();
  ok('signing out still works and leaves no chart behind', st[flow] === undefined);
}
{
  // account deletion removes that account set-aside data and nothing of another account
  const st = {
    'iyun.stash.user-a.iyun.words.v1': '[1]',
    'iyun.stash.user-a.iyun.golem.v1': '[2]',
    'iyun.stash.user-a.iyun.golem.v1.guest': 'g',
    'iyun.stash.user-b.iyun.words.v1': '[3]',
    'iyun.words.v1': '[4]',
    'iyun.daf.notes': '{}',
    'iyun.cloud.owner': 'user-a',
    'iyun.localProfile': '{"name":"A"}',
  };
  const b = browser(st),
    c = b.cloud();
  await c.ready;
  c.forgetAccount('user-a');
  const left = Object.keys(st).sort().join();
  ok(
    "deleting account A leaves only account B's set-aside copy",
    left === 'iyun.stash.user-b.iyun.words.v1',
    left
  );
}
{
  // two tabs: the tab still signed in as a must not upload its data into the account of b
  const st = {};
  const b = browser(st),
    c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x', 'y');
  st['iyun.daf.notes'] = '{"private":"A"}';
  st['iyun.cloud.owner'] = 'user-b'; // another tab signed in as B
  let threw = false;
  try {
    await c.sync();
  } catch {
    threw = true;
  }
  ok('a stale tab refuses to push A data under B', threw);
  (b.handlers.storage || []).forEach((h) => h({ key: 'iyun.cloud.owner', newValue: 'user-b' }));
  ok(
    'a storage event from the other tab reloads this one and drops the old user',
    b.reloaded() && c.user === null
  );
}
{
  // interrupted sync: sign-out cannot complete while the save fails, so nothing is lost or half cleared
  const st = {};
  const b = browser(st),
    c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x', 'y');
  st['iyun.daf.notes'] = '{"n":1}';
  st['iyun.words.v1'] = '[1]';
  b.putFails(true);
  let threw = false;
  try {
    await c.signOut();
  } catch {
    threw = true;
  }
  ok('sign-out with an interrupted save reports failure', threw && !b.reloaded());
  ok(
    'and keeps notes, words and owner',
    st['iyun.daf.notes'] === '{"n":1}' &&
      st['iyun.words.v1'] === '[1]' &&
      st['iyun.cloud.owner'] === 'user-a'
  );
}
// the session ended on its own (cookie expired), so the next person on this browser must not find the account data
{
  const st = {
    'iyun.cloud.owner': 'user-a',
    'iyun.daf.notes': '{"a":1}',
    'iyun.chazarah.v1': '{"v":1,"cards":{"x":{"front":"Question","back":"Answer","sched":{}}}}',
    'iyun.words.v1': '[1]',
    'iyun.golem.v1': '[{"q":"x"}]',
  };
  const b2 = browser(st, { withServer: true });
  await b2.cloud().ready;
  ok(
    'expired session: the next visitor does not see A synced notes, cards, words or Chipus chats',
    st['iyun.daf.notes'] === undefined &&
      st['iyun.chazarah.v1'] === undefined &&
      st['iyun.words.v1'] === undefined &&
      st['iyun.golem.v1'] === undefined
  );
  ok('expired session: the owner marker is cleared', st['iyun.cloud.owner'] === undefined);
  ok(
    'expired session: nothing was destroyed, it is set aside for A',
    st['iyun.stash.user-a.iyun.daf.notes'] === '{"a":1}' &&
      st['iyun.stash.user-a.iyun.golem.v1'] === '[{"q":"x"}]'
  );
  b2.setMe(A);
  await b2.cloud().signIn('x', 'y');
  ok(
    'A signing in again finds the unsynced work again',
    st['iyun.daf.notes'] === '{"a":1}' &&
      st['iyun.words.v1'] === '[1]' &&
      st['iyun.chazarah.v1'] === '{"v":1,"cards":{"x":{"front":"Question","back":"Answer","sched":{}}}}'
  );
  ok(
    'and the set-aside copies are gone once restored',
    !Object.keys(st).some((k) => k.startsWith('iyun.stash.user-a.'))
  );
}
// guest data made before sign-in joins an account only when the person agrees
for (const agree of [true, false]) {
  const st = { 'iyun.daf.notes': '{"guest":1}' };
  const b = browser(st),
    c = b.cloud();
  await c.ready;
  let asked = 0;
  c.confirmAdopt = async (n) => {
    asked = n;
    return agree;
  };
  b.setMe(A);
  await c.signIn('x', 'y');
  ok('guest data: the person is asked first (' + (agree ? 'adopt' : 'decline') + ')', asked === 1);
  if (agree)
    ok('adopted: the guest notes are in the account', st['iyun.daf.notes'] === '{"guest":1}');
  else
    ok(
      'declined: the notes are kept aside on this device and not in the account',
      st['iyun.daf.notes'] === undefined && st['iyun.stash.guest.iyun.daf.notes'] === '{"guest":1}'
    );
}
{
  // chipus history from a guest joins the set-aside history by id and stays inside the 30 conversations x 40 turns bounds
  const conv = (id, created, n) => ({
    id,
    ref: 'r',
    label: 'l',
    created,
    turns: Array.from({ length: n }, (_, i) => ({ q: 'q' + i, a: 'a', at: i })),
  });
  const mine = { conversations: Array.from({ length: 25 }, (_, i) => conv('m' + i, 100 + i, 3)) };
  const guest = {
    conversations: [
      ...Array.from({ length: 25 }, (_, i) => conv('g' + i, 200 + i, 50)),
      conv('m0', 1, 1),
    ],
  };
  const st = { 'iyun.cloud.owner': 'user-a', 'iyun.golem.v1': JSON.stringify(mine) };
  const b = browser(st, { withServer: true });
  await b.cloud().ready; // expired session: a's chats are set aside
  st['iyun.golem.v1'] = JSON.stringify(guest); // a guest chats meanwhile
  b.setMe(A);
  await b.cloud().signIn('x', 'y');
  const out = JSON.parse(st['iyun.golem.v1']);
  ok(
    'Chipus merge: capped at 30 conversations, no duplicate ids, newest first',
    out.conversations.length === 30 &&
      new Set(out.conversations.map((c) => c.id)).size === 30 &&
      out.conversations[0].created >= out.conversations[29].created
  );
  ok(
    'Chipus merge: turns capped at 40',
    out.conversations.every((c) => c.turns.length <= 40)
  );
}
// declined guest data, including the device-private keys, is never lost
{
  const st = {
    'iyun.daf.notes': '{"g":1}',
    'iyun.words.v1': '[{"id":"w1"}]',
    'iyun.golem.v1': '{"conversations":[{"id":"c1","ref":"r","label":"l","created":1,"turns":[]}]}',
    'iyun.verbs.score.v1': '{"v":2}',
  };
  const b = browser(st),
    c = b.cloud();
  await c.ready;
  let asked = 0;
  c.confirmAdopt = async (n) => {
    asked = n;
    return false;
  };
  b.setMe(A);
  await c.signIn('x', 'y');
  ok('declined: the prompt counted synced and device-private guest items', asked === 4);
  ok(
    'declined: none of it is visible to the account',
    st['iyun.daf.notes'] === undefined &&
      st['iyun.words.v1'] === undefined &&
      st['iyun.golem.v1'] === undefined &&
      st['iyun.verbs.score.v1'] === undefined
  );
  ok(
    'declined: all of it is kept aside byte for byte',
    st['iyun.stash.guest.iyun.daf.notes'] === '{"g":1}' &&
      st['iyun.stash.guest.iyun.words.v1'] === '[{"id":"w1"}]' &&
      st['iyun.stash.guest.iyun.golem.v1'].includes('"c1"') &&
      st['iyun.stash.guest.iyun.verbs.score.v1'] === '{"v":2}'
  );
  await c.signOut();
  ok(
    'after sign-out the guest data is back where a guest uses it, and the account data is not',
    st['iyun.daf.notes'] === '{"g":1}' &&
      st['iyun.words.v1'] === '[{"id":"w1"}]' &&
      !Object.keys(st).some((k) => k.startsWith('iyun.stash.guest.'))
  );
}
{
  // a second decline merges with what was already set aside instead of overwriting it
  const st = {
    'iyun.words.v1': '[{"id":"w2"}]',
    'iyun.stash.guest.iyun.words.v1': '[{"id":"w1"}]',
  };
  const b = browser(st),
    c = b.cloud();
  await c.ready;
  c.confirmAdopt = async () => false;
  b.setMe(A);
  await c.signIn('x', 'y');
  const kept = JSON.parse(st['iyun.stash.guest.iyun.words.v1'])
    .map((w) => w.id)
    .sort();
  ok("declining twice keeps both guests' words", kept.join() === 'w1,w2');
}
{
  // a declined guest adoption must not change the server session if storage is full
  const st = { 'iyun.daf.notes': '{"g":1}', 'iyun.words.v1': '[{"id":"w1"}]' };
  let full = true;
  const b = browser(st, { quota: (k) => full && k === 'iyun.stash.guest.iyun.words.v1' }),
    c = b.cloud();
  await c.ready;
  c.confirmAdopt = async () => false;
  b.setMe(A);
  let threw = false;
  try {
    await c.signIn('x', 'y');
  } catch {
    threw = true;
  }
  ok(
    'quota: sign-in is refused before the server session changes',
    threw && !c.user && !st['iyun.cloud.owner'] && !b.authCalls.includes('auth/signin')
  );
  ok(
    'quota: the guest data is not destroyed (the live copies remain)',
    st['iyun.daf.notes'] === '{"g":1}' && st['iyun.words.v1'] === '[{"id":"w1"}]'
  );
  full = false;
  await c.signIn('x', 'y');
  ok('quota: retry keeps declined data out of the account', c.user === A &&
    !st['iyun.daf.notes'] && !st['iyun.words.v1'] && st['iyun.stash.guest.iyun.words.v1'] === '[{"id":"w1"}]');
}
{
  // storage full during sign-out, private data stays on the device rather than being dropped
  const st = {};
  let full = false;
  const b = browser(st, { quota: (k) => full && k.startsWith('iyun.stash.') }),
    c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x', 'y');
  st['iyun.words.v1'] = '[{"id":"mine"}]';
  full = true;
  let threw = false;
  try {
    await c.signOut();
  } catch {
    threw = true;
  }
  ok(
    'quota at sign-out: the session and words are retained',
    threw && c.user === A && st['iyun.cloud.owner'] === A.id &&
      st['iyun.words.v1'] === '[{"id":"mine"}]' && !b.authCalls.includes('auth/signout')
  );
  full = false;
  await c.signOut();
  ok('quota at sign-out: retry clears the live data and preserves the account copy',
    !c.user && !st['iyun.cloud.owner'] && !st['iyun.words.v1'] &&
    st['iyun.stash.user-a.iyun.words.v1'] === '[{"id":"mine"}]');
}
{
  const st = {};
  let full = false;
  const b = browser(st, { quota: (k) => full && k.startsWith('iyun.stash.') }),
    c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x', 'y');
  st['iyun.words.v1'] = '[{"id":"a"}]';
  b.setMe(B);
  full = true;
  let threw = false;
  try { await c.signIn('x', 'y'); } catch { threw = true; }
  ok('quota at direct switch: A retains ownership and no new sign-in is sent',
    threw && c.user === A && st['iyun.cloud.owner'] === A.id &&
    st['iyun.words.v1'] === '[{"id":"a"}]' &&
    b.authCalls.filter((r) => r === 'auth/signin').length === 1);
  full = false;
  await c.signIn('x', 'y');
  ok('quota at direct switch: retry isolates A words from B', c.user === B &&
    st['iyun.cloud.owner'] === B.id && !st['iyun.words.v1'] &&
    st['iyun.stash.user-a.iyun.words.v1'] === '[{"id":"a"}]');
}
{
  // session transitions: a signs in, the session expires, b signs in on the same browser, then a returns, and nobody sees another person data
  const st = {};
  const b = browser(st, { withServer: true }),
    c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x', 'y');
  st['iyun.daf.notes'] = '{"a":1}';
  st['iyun.words.v1'] = '[{"id":"a"}]';
  b.setMe(null);
  const c2 = browser(st, { withServer: true }); // new page load, the cookie is gone
  await c2.cloud().ready;
  ok(
    "transition 1: after expiry the page holds none of A's data",
    st['iyun.daf.notes'] === undefined && st['iyun.words.v1'] === undefined
  );
  c2.setMe(B);
  await c2.cloud().signIn('x', 'y');
  ok(
    "transition 2: B signs in and sees neither A's notes nor words",
    st['iyun.daf.notes'] === undefined && st['iyun.words.v1'] === undefined
  );
  st['iyun.words.v1'] = '[{"id":"b"}]';
  await c2.cloud().signOut();
  c2.setMe(A);
  await c2.cloud().signIn('x', 'y');
  ok(
    "transition 3: A returns and gets A's own work, not B's",
    st['iyun.daf.notes'] === '{"a":1}' && st['iyun.words.v1'] === '[{"id":"a"}]'
  );
}

for (const mode of ['pull', 'progress put', 'first sync']) {
  const st = {};
  let hold = false, release, started;
  const pending = new Promise((resolve) => { started = resolve; });
  const b = browser(st, {
    stateReply: (o) => {
      if (!hold || ((o.method === 'PUT') !== (mode === 'progress put'))) return null;
      hold = false;
      return new Promise((resolve) => {
        release = resolve;
        started();
      });
    },
  });
  const c = b.cloud();
  await c.ready;
  b.setMe(A);
  if (mode !== 'first sync') await c.signIn('x', 'y');
  if (mode === 'progress put') st['iyun.progress.test'] = '{"a":1}';
  hold = true;
  const oldSync = (mode === 'first sync' ? c.signIn('x', 'y') : c.sync()).then(
    () => false,
    () => true
  );
  await pending;
  // the owner marker changes before the storage event reaches this tab
  st['iyun.cloud.owner'] = B.id;
  if (mode !== 'first sync') {
    st['iyun.daf.notes'] = '{"b":1}';
    st['iyun.progress.test'] = '{"b":1}';
  }
  release({ items: [{ key: 'iyun.daf.notes', value: { a: 1 } }], value: { a: 1 } });
  ok('stale ' + mode + ': the old sync stops', await oldSync);
  ok(
    'stale ' + mode + ': the new account state is untouched',
    mode === 'first sync'
      ? st['iyun.daf.notes'] === undefined
      : st['iyun.daf.notes'] === '{"b":1}' && st['iyun.progress.test'] === '{"b":1}'
  );
}

{
  // a verified expired session cannot lose its owner marker on a partial storage failure
  const st = {'iyun.cloud.owner': A.id, 'iyun.daf.notes':'{"a":1}', 'iyun.words.v1':'[1]'};
  const b = browser(st, {withServer:true, quota:k=>k==='iyun.stash.user-a.iyun.words.v1'});
  const c=b.cloud();
  await c.ready;
  ok('expiry quota: recovery remains blocked and owner retained', c.storageBlocked && st['iyun.cloud.owner']===A.id);
  ok('expiry quota: both live copies retained before removal', st['iyun.daf.notes']==='{"a":1}' && st['iyun.words.v1']==='[1]');
  b.setMe(B);
  let rejected=false;try{await c.signIn('x','y')}catch{rejected=true}
  ok('expiry quota: no new session allowed while recovery blocked', rejected && !b.authCalls.includes('auth/signin'));
  const retry=browser(st,{withServer:true});
  await retry.cloud().ready;
  ok('expiry quota: retry separates and preserves the old data', !st['iyun.cloud.owner'] && !st['iyun.daf.notes'] && !st['iyun.words.v1'] && st['iyun.stash.user-a.iyun.daf.notes']==='{"a":1}');
}
{
  const st={'iyun.daf.notes':'{"guest":1}', 'iyun.stash.guest.iyun.daf.notes':'not json'};
  const b=browser(st,{withServer:true});
  await b.cloud().ready;
  ok('guest restore: incompatible recovery copy and live value survive', st['iyun.daf.notes']==='{"guest":1}' && st['iyun.stash.guest.iyun.daf.notes']==='not json');
}
{
  const st={'iyun.daf.notes':'{"live":1}','iyun.stash.user-a.iyun.daf.notes':'{"saved":1}'};
  const b=browser(st);
  await b.cloud().ready;
  b.setMe(A);
  await b.cloud().signIn('x','y');
  ok('account restore: conflicting synced recovery copy is retained', st['iyun.stash.user-a.iyun.daf.notes']==='{"saved":1}');
}
{
  const st={'iyun.cloud.owner':A.id,'iyun.words.v1':'[2]','iyun.stash.user-a.iyun.words.v1':'[1]'};
  const b=browser(st,{withServer:true});
  await b.cloud().ready;
  ok('expiry conflict: older recovery copy and current value are preserved', b.cloud().storageBlocked && st['iyun.words.v1']==='[2]' && st['iyun.stash.user-a.iyun.words.v1']==='[1]');
}

{
  const b=browser({}, {withServer:true,corrupt:true});
  await b.cloud().ready;
  ok('corrupt owner marker: no infinite reload and recovery is blocked', !b.reloaded() && b.cloud().storageBlocked);
}
{
  const raw = '{"v":1,"cards":{"x":{"front":"Question","back":"Answer","sched":{}}}}';
  const st = {'iyun.chazarah.v1': raw};
  const b = browser(st, {withServer:true, stateReply:o=>o.method==='PUT'?{ok:true,value:null}:null});
  await b.cloud().ready;
  b.setMe(A);
  let rejected = false;
  try { await b.cloud().signIn('x','y'); } catch { rejected = true; }
  ok('invalid merged save: rejects null instead of replacing local cards', rejected && st['iyun.chazarah.v1']===raw);
}
{
  const st = {'iyun.calendar.region':'israel'};
  const items = [
    {key:'iyun.cloud.owner',value:'user-b'},
    {key:'iyun.stash.user-a.iyun.daf.notes',value:{bad:1}},
    {key:'iyun.words.v1',value:[1]},
    {key:'iyun.calendar.region',value:'diaspora'},
    {key:'iyun.daf.notes',value:{mine:1}}
  ];
  const b = browser(st, { stateReply: o => o.method === 'PUT' ? null : { items } });
  await b.cloud().ready;
  b.setMe(A);
  await b.cloud().signIn('x', 'y');
  ok('initial sync ignores server copies of device-private and internal keys',
    st['iyun.cloud.owner'] === A.id && st['iyun.calendar.region'] === 'israel' &&
    !st['iyun.words.v1'] && !st['iyun.stash.user-a.iyun.daf.notes'] && st['iyun.daf.notes'] === '{"mine":1}');
  await b.cloud().sync();
  ok('periodic pull also ignores device-private and internal keys',
    st['iyun.cloud.owner'] === A.id && st['iyun.calendar.region'] === 'israel' &&
    !st['iyun.words.v1'] && !st['iyun.stash.user-a.iyun.daf.notes']);
}
{
  const st = {'iyun.cloud.owner': A.id, 'iyun.daf.notes':'{"saved":1}'};
  const b = browser(st, {withServer:true, initiallyOffline:true, initialUser:A});
  const c = b.cloud();
  await c.ready;
  ok('offline start preserves owner and local work', !c.available && st['iyun.cloud.owner']===A.id && st['iyun.daf.notes']==='{"saved":1}');
  b.setOffline(false);
  b.handlers.online[0]();
  for (let i=0; i<20 && !c.events; i++) await new Promise(resolve=>setTimeout(resolve,0));
  ok('online event reconnects the same account without a reload', c.available && c.user?.id===A.id && !!c.events && !b.reloaded());
  ok('reconnect starts only one sync interval', b.timers.length===1);
}
{
  const b = browser({}, {withServer:true});
  const c = b.cloud();
  await c.ready;
  b.setMe(A);
  await c.signIn('x','y');
  ok('sign-in without navigation starts regular sync', b.timers.length===1 && c.user?.id===A.id);
  await c.signIn('x','y');
  ok('repeated sign-in does not duplicate the sync timer', b.timers.length===1);
}
// X04: a change made on this device after its last sync survives a reload instead of being replaced by the older server copy
{
  const server = { 'iyun.book.berakhot.2a.notes': 'first note', 'iyun.sheet.draft': [{ t: 'old block' }] };
  const stateful = (o) => {
    if ((o.method || 'GET') === 'PUT') {
      const { key, value } = JSON.parse(o.body);
      server[key] = value;
      return { ok: true, value };
    }
    return { items: Object.entries(server).map(([key, value]) => ({ key, value })) };
  };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const st = {};
  const first = browser(st, { stateReply: stateful });
  await first.cloud().ready;
  first.setMe(A);
  await first.cloud().signIn('x', 'y');
  await tick();
  ok('first sync brings the note down and remembers what it saw', st['iyun.book.berakhot.2a.notes'] === '"first note"' && /user-a/.test(st['iyun.cloud.synced'] || ''));
  // the note is deleted and the draft cleared, then the page reloads before the next sync round
  st['iyun.book.berakhot.2a.notes'] = '';
  st['iyun.sheet.draft'] = '[]';
  const second = browser(st, { stateReply: stateful });
  await second.cloud().ready;
  second.setMe(A);
  await second.cloud().signIn('x', 'y');
  await tick();
  ok('a note deleted just before a reload stays deleted', st['iyun.book.berakhot.2a.notes'] === '' && server['iyun.book.berakhot.2a.notes'] === '');
  ok('a draft cleared just before a reload stays cleared', st['iyun.sheet.draft'] === '[]' && Array.isArray(server['iyun.sheet.draft']) && server['iyun.sheet.draft'].length === 0);
  // another device writes a note, this device has not touched it, so the new server copy comes down as before
  server['iyun.book.berakhot.2a.notes'] = 'written on the phone';
  const third = browser(st, { stateReply: stateful });
  await third.cloud().ready;
  third.setMe(A);
  await third.cloud().signIn('x', 'y');
  await tick();
  ok('an untouched key still takes the newer server copy', st['iyun.book.berakhot.2a.notes'] === '"written on the phone"');
  // both sides changed: the server copy wins and this device's version is kept aside, not lost
  st['iyun.book.berakhot.2a.notes'] = 'edited on the laptop';
  server['iyun.book.berakhot.2a.notes'] = 'edited on the phone again';
  const fourth = browser(st, { stateReply: stateful });
  await fourth.cloud().ready;
  fourth.setMe(A);
  await fourth.cloud().signIn('x', 'y');
  await tick();
  const kept = JSON.parse(st['iyun.cloud.kept'] || '{}');
  ok('when both sides changed the server copy wins', st['iyun.book.berakhot.2a.notes'] === '"edited on the phone again"');
  ok('and this device\'s version is kept aside', kept['iyun.book.berakhot.2a.notes']?.raw === 'edited on the laptop');
  ok('the sync records are never uploaded', !('iyun.cloud.synced' in server) && !('iyun.cloud.kept' in server));
  // another account on the same browser does not use A's sync record
  server['iyun.sheet.draft'] = [{ t: 'B draft' }];
  st['iyun.sheet.draft'] = '[]';
  const fifth = browser(st, { stateReply: stateful });
  await fifth.cloud().ready;
  fifth.setMe(B);
  await fifth.cloud().signIn('x', 'y');
  await tick();
  ok('a different account ignores the previous account\'s sync record', st['iyun.sheet.draft'] === '[{"t":"B draft"}]' && !/user-a/.test(st['iyun.cloud.synced'] || ''));
}
{
  // the set-aside copies a person may see, use and delete
  const st = {
    'iyun.sheet.draft': 'now', 'iyun.sets.v1': 'live', 'iyun.stash.user-a.iyun.sets.v1.guest': 'one', 'iyun.stash.user-a.iyun.sets.v1.2.guest': 'two', 'iyun.stash.user-a.iyun.sheet.draft': 'draft',
    'iyun.stash.user-a.iyun.notesync.v1.guest': 'x', 'iyun.stash.user-b.iyun.sets.v1.guest': 'of B', 'iyun.stash.guest.iyun.journal.v1.guest': 'of a guest', 'iyun.cloud.owner': 'user-a',
  };
  let full = false;
  const page = browser(st, { withServer: true, initialUser: A, quota: () => full });
  await page.cloud().ready;
  await new Promise((r) => setTimeout(r, 20));
  const seen = () => page.cloud().setAside().map((x) => x.key + '=' + x.value + (x.usable ? '' : ' (file only)')).join('|');
  ok('an account sees its own set-aside copies and no one else\'s', seen() === 'iyun.sets.v1=two|iyun.sets.v1=one|iyun.sheet.draft=draft (file only)', seen());
  const pick = (v) => page.cloud().setAside().find((x) => x.value === v);
  full = true;
  ok('a copy that does not fit changes nothing', !page.cloud().useSetAside(pick('one')) && st['iyun.sets.v1'] === 'live' && pick('one'));
  full = false;
  const stale = pick('one');
  ok('a copy and what is in use change places', page.cloud().useSetAside(stale) && st['iyun.sets.v1'] === 'one' && st[stale.slot] === 'live');
  ok('a copy that has changed since it was listed is left alone', !page.cloud().useSetAside(stale) && !page.cloud().dropSetAside(stale) && st[stale.slot] === 'live');
  ok('a synced value can only be downloaded', !page.cloud().useSetAside(pick('draft')) && st['iyun.sheet.draft'] === 'now');
  ok('another account\'s copy cannot be used by its name', !page.cloud().useSetAside({ slot: 'iyun.stash.user-b.iyun.sets.v1.guest', value: 'of B' }) && !page.cloud().dropSetAside({ slot: 'iyun.stash.user-b.iyun.sets.v1.guest', value: 'of B' }));
  ok('a deleted copy is gone', page.cloud().dropSetAside(pick('two')) && !Object.values(st).includes('two'));
  st['iyun.cloud.owner'] = 'user-b';
  ok('nothing is shown when another tab changed the account', page.cloud().setAside().length === 0);
  st['iyun.cloud.owner'] = 'user-a';
  const away = browser(st, { initiallyOffline: true });
  await away.cloud().ready;
  ok('nothing is shown while it is not known who is signed in', away.cloud().setAside().length === 0);
  const guest = browser({ 'iyun.stash.guest.iyun.journal.v1.guest': 'of a guest', 'iyun.stash.user-a.iyun.sets.v1.guest': 'one' }, { withServer: true });
  await guest.cloud().ready;
  ok('a guest sees only what a guest left', guest.cloud().setAside().map((x) => x.value).join() === 'of a guest');
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
