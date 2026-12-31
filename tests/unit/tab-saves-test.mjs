// two or three tabs that save in the same instant (save in src/js/item-merge.js): each tab has its own copy of storage and sees another tab's write late, the way browsers do it, and the test decides the order everything arrives in, run: node tests/unit/tab-saves-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const code = fs.readFileSync(path.join(root, 'src/js/item-merge.js'), 'utf8');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? '  → ' + d : ''));
};
const COL = 'iyun.daf.collections.v1',
  SH = 'iyun.sheet.draft',
  HL = 'iyun.daf.highlights.v1',
  NET = 'iyun.daf.networks.v1',
  OWNER = 'iyun.cloud.owner';

// pick(n) says which of n waiting deliveries goes next, deliveries from one sender to one place keep their order
function browser(count, pick = () => 0) {
  let clock = 1000;
  const disk = new Map(),
    lanes = new Map(),
    timers = [],
    tabs = [];
  const send = (lane, fn) => {
    if (!lanes.has(lane)) lanes.set(lane, []);
    lanes.get(lane).push(fn);
  };
  for (let n = 0; n < count; n++) {
    const cache = new Map(),
      waiting = new Map(), // own writes the disk has not confirmed, another tab's value is ignored until then
      heard = {};
    const tell = (type, e) => (heard[type] || []).forEach((f) => f(e));
    const write = (k, v) => {
      if (v === null) cache.delete(k);
      else cache.set(k, v);
      waiting.set(k, (waiting.get(k) || 0) + 1);
      send('disk' + n, () => {
        if (v === null) disk.delete(k);
        else disk.set(k, v);
        tabs.forEach((t, m) => send('tab' + m, () => t.arrive(k, v, m === n)));
      });
    };
    const win = {
      document: {},
      localStorage: { getItem: (k) => (cache.has(k) ? cache.get(k) : null), setItem: (k, v) => write(k, String(v)), removeItem: (k) => write(k, null) },
      BroadcastChannel: class {
        constructor() { tabs[n].channel = this; }
        postMessage(d) { const copy = JSON.stringify(d); tabs.forEach((t, m) => m !== n && send('msg' + n + '-' + m, () => t.open && t.channel && t.channel.onmessage({ data: JSON.parse(copy) }))); }
      },
      StorageEvent: class { constructor(type, o) { Object.assign(this, { type }, o); } },
      addEventListener: (type, f) => (heard[type] = heard[type] || []).push(f),
      dispatchEvent: (e) => tell(e.type, e),
      setTimeout: (f, ms) => timers.push({ at: clock + ms, f, n }),
    };
    tabs.push({
      win,
      open: true,
      arrive(k, v, own) {
        if (own) return void waiting.set(k, waiting.get(k) - 1);
        if (waiting.get(k)) return;
        if (v === null) cache.delete(k);
        else cache.set(k, v);
        if (this.open) tell('storage', { key: k, newValue: v });
      },
      get: (k) => JSON.parse(cache.has(k) ? cache.get(k) : 'null'),
    });
    vm.runInNewContext(code, { window: win, Date: { now: () => clock }, Math: Object.assign(Object.create(Math), { random: () => (n + 1) / 10, max: Math.max, min: Math.min, imul: Math.imul }), JSON, Object, Array, Map, Set });
    win.IYUN_ITEMS.save && (tabs[n].change = (k, fallback, f) => {
      const v = tabs[n].get(k) || fallback;
      win.IYUN_ITEMS.save(k, JSON.stringify(f(v) || v));
    });
  }
  const step = () => {
    const ready = [...lanes.keys()].sort().filter((k) => lanes.get(k).length);
    if (!ready.length) return false;
    lanes.get(ready[pick(ready.length)]).shift()();
    return true;
  };
  const deliver = () => { while (step()); };
  // time passes and every check that is due runs
  const wait = (ms) => {
    const end = clock + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0].at > end) break;
      const t = timers.shift();
      clock = Math.max(clock, t.at);
      if (tabs[t.n].open) t.f();
    }
    clock = end;
  };
  const settle = () => {
    deliver();
    for (let i = 0; timers.length; i++) {
      if (i > 2000) throw new Error('the check never stops');
      wait(Math.max(0, Math.min(...timers.map((t) => t.at)) - clock));
      deliver();
    }
  };
  return { tabs, step, deliver, settle, wait, disk: (k) => JSON.parse(disk.has(k) ? disk.get(k) : 'null') };
}
const names = (l) => (l || []).map((x) => x.name || x.text).sort().join();
const add = (name) => (l) => void l.push({ name, daf: '2a', segment: 0 });
const note = (text) => ({ type: 'note', text });

console.log('the same instant');
for (const [label, pick] of [['first', () => 0], ['last', (n) => n - 1]]) {
  let b = browser(2, pick);
  b.tabs[0].change(COL, [], add('from A'));
  b.tabs[1].change(COL, [], add('from B'));
  b.settle();
  ok('two new collections both stay, ' + label + ' delivery first', names(b.disk(COL)) === 'from A,from B' && b.tabs.every((t) => names(t.get(COL)) === 'from A,from B'), names(b.disk(COL)));
  b = browser(2, pick);
  b.tabs[0].change(SH, [], () => [note('one'), note('two')]);
  b.settle();
  b.tabs[0].change(SH, [], (l) => void (l[0].text = 'one, edited'));
  b.tabs[1].change(SH, [], (l) => void l.push(note('three')));
  b.settle();
  ok('an edited sheet block and a new one both stay in order, ' + label + ' delivery first', b.disk(SH).map((x) => x.text).join() === 'one, edited,two,three', JSON.stringify(b.disk(SH)));
  b.tabs[0].change(SH, [], (l) => void l.splice(1, 1));
  b.tabs[1].change(SH, [], (l) => void l.push(note('four')));
  b.settle();
  ok('a removed block stays removed, ' + label + ' delivery first', names(b.disk(SH)) === 'four,one, edited,three', names(b.disk(SH)));
  b = browser(2, pick);
  b.tabs[0].change(HL, {}, () => ({ '2a': { g1: 'yellow' } }));
  b.settle();
  b.tabs[0].change(HL, {}, (d) => void (d['2a'].g2 = 'blue'));
  b.tabs[1].change(HL, {}, (d) => void (delete d['2a'].g1, (d['2a'].g3 = 'pink')));
  b.settle();
  ok('highlights both stay and the one taken off stays off, ' + label + ' delivery first', JSON.stringify(Object.keys(b.disk(HL)['2a']).sort()) === '["g2","g3"]', JSON.stringify(b.disk(HL)));
  b = browser(2, pick);
  b.tabs[0].change(NET, {}, () => ({ x: ['a'] }));
  b.tabs[1].change(NET, {}, () => ({ x: ['b'], y: [] }));
  b.settle();
  ok('grouped lists both stay, ' + label + ' delivery first', b.disk(NET).x.slice().sort().join() === 'a,b' && b.disk(NET).y.length === 0, JSON.stringify(b.disk(NET)));
}

console.log('bookmarks');
{
  const BM = 'iyun.daf.bm',
    REC = 'iyun.bm.state.v1',
    b = browser(2);
  b.tabs[0].change(BM, [], () => ['2a']);
  b.tabs[0].change(REC, {}, () => ({ 'daf:2a': [1, 1] }));
  b.settle();
  b.tabs[0].change(BM, [], () => []);
  b.tabs[0].change(REC, {}, (r) => void (r['daf:2a'] = [2, 0]));
  b.tabs[1].change(BM, [], (l) => void l.push('3a'));
  b.tabs[1].change(REC, {}, (r) => void (r['daf:3a'] = [2, 1]));
  b.settle();
  ok('one added and one removed in the same instant both hold', b.disk(BM).join() === '3a', JSON.stringify(b.disk(BM)));
  ok('and the record that reaches the account says the same', JSON.stringify(b.disk(REC)['daf:2a']) === '[2,0]' && JSON.stringify(b.disk(REC)['daf:3a']) === '[2,1]', JSON.stringify(b.disk(REC)));
  ok('account sync still sees bookmarks as before', b.tabs[0].win.IYUN_ITEMS.shapeOf(BM) === null && b.tabs[0].win.IYUN_ITEMS.mergeSave(BM, ['2a'], ['3a'], { all: 1 }) === null);
}

console.log('limits');
{
  let b = browser(2);
  b.tabs[0].change(COL, [], add('from A'));
  b.tabs[1].change(COL, [], add('from B'));
  b.tabs[0].open = false;
  b.settle();
  ok('a tab closed right after its save loses nothing', names(b.disk(COL)) === 'from A,from B', names(b.disk(COL)));
  b = browser(2);
  b.tabs[0].win.localStorage.setItem(OWNER, 'one');
  b.settle();
  b.tabs[0].change(COL, [], add('from A'));
  b.tabs[1].change(COL, [], add('from B'));
  b.deliver();
  b.tabs[0].win.localStorage.removeItem(COL);
  b.settle();
  ok('a value removed at sign-out is not brought back', b.disk(COL) === null, JSON.stringify(b.disk(COL)));
  b = browser(2);
  b.tabs[0].win.localStorage.setItem(OWNER, 'one');
  b.settle();
  b.tabs[0].change(COL, [], add('private A'));
  b.tabs[1].change(COL, [], add('private B'));
  b.deliver();
  b.tabs[0].win.localStorage.setItem(OWNER, 'two');
  b.tabs[0].win.localStorage.setItem(COL, '[]');
  b.settle();
  ok('one account\'s work never enters the next account', b.disk(COL).length === 0, JSON.stringify(b.disk(COL)));
  b = browser(2);
  let writes = 0;
  const set = b.tabs[1].win.localStorage.setItem;
  b.tabs[1].win.localStorage.setItem = (k, v) => (writes++, set(k, v));
  b.tabs[0].change(SH, [], () => [note('')]);
  for (let i = 1; i < 200; i++) {
    b.step();
    b.wait(30);
    b.tabs[0].change(SH, [], (l) => void (l[0].text += 'x'));
  }
  b.settle();
  const quiet = writes;
  b.tabs[1].change(SH, [], (l) => void l.push(note('second')));
  b.tabs[0].change(SH, [], (l) => void (l[0].text += 'y'));
  b.settle();
  ok('a block added at the end of long typing stays, and no earlier wording comes back', b.disk(SH).map((x) => x.text.length).sort().join() === '200,6', names(b.disk(SH)));
  ok('typing in one tab makes the other write nothing', quiet === 0, quiet + ' writes');
}

console.log('every order');
{
  // small seeded generator, so a failure names the run that shows it
  let bad = '';
  const RUNS = 400;
  for (let run = 1; run <= RUNS && !bad; run++) {
    let x = run * 2654435761 >>> 0;
    const rnd = (n) => ((x ^= x << 13), (x ^= x >>> 17), (x ^= x << 5), (x >>>= 0), x % n);
    const b = browser(2 + rnd(2), rnd),
      made = new Set(),
      gone = new Set();
    for (let i = 0; i < 10; i++) {
      const t = b.tabs[rnd(b.tabs.length)];
      t.change(COL, [], (l) => {
        if (l.length && !rnd(4)) gone.add(l.splice(rnd(l.length), 1)[0].name);
        else {
          made.add(run + '-' + i);
          l.push({ name: run + '-' + i });
        }
      });
      b.wait(1 + rnd(60)); // no write reaches another tab within the same millisecond
      if (!rnd(6)) {
        for (let k = 0; k < 10; k++) {
          b.deliver();
          b.wait(250);
        }
      }
      for (let k = rnd(6); k > 0; k--) b.step();
    }
    b.settle();
    const want = [...made].filter((n) => !gone.has(n)).sort().join(),
      all = [b.disk(COL), ...b.tabs.map((t) => t.get(COL))].map(names);
    if (all.some((n) => n !== want)) bad = 'run ' + run + ': want ' + want + ', got ' + all.join(' | ');
  }
  ok(RUNS + ' mixed runs lose nothing, bring nothing back and leave every tab the same', !bad, bad);
}
console.log(failed ? failed + ' of ' + total + ' checks failed' : 'All ' + total + ' checks passed');
process.exit(failed ? 1 : 0);
