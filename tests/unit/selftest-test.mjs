// test yourself: choosing cards, marking, recording, weak cards, limits, run: node tests/unit/selftest-test.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const T = require('../../src/js/selftest.js');
let failed = 0;
const ok = (name, cond, detail) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
  if (!cond) failed++;
};
const seq = (...v) => {
  let i = 0;
  return () => v[i++ % v.length];
};
const cards = Array.from({ length: 12 }, (_, i) => ({
  id: 'c' + i,
  kind: i % 2 ? 'word' : 'manual',
  front: 'q' + i,
  back: 'a' + i,
}));
const mem = () => {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => (m[k] = String(v)), m };
};
ok('pick returns the asked number', T.pick(cards, { n: 5 }).length === 5);
ok('pick never returns more than the pool', T.pick(cards, { n: 30 }).length === 12);
ok(
  'pick caps a test at thirty',
  T.pick(
    Array.from({ length: 60 }, (_, i) => ({ id: 'x' + i, front: 'f', back: 'b' })),
    { n: 99 }
  ).length === 30
);
ok('pick has no repeats', new Set(T.pick(cards, { n: 12 }).map((c) => c.id)).size === 12);
ok(
  'pick filters by kind',
  T.pick(cards, { n: 12, kind: 'word' }).every((c) => c.kind === 'word')
);
ok('pick can limit to some ids', T.pick(cards, { n: 12, only: ['c1', 'c2'] }).length === 2);
ok(
  'weak cards come first',
  ['c7', 'c3'].every((id) =>
    T.pick(cards, { n: 2, weak: { c7: 1, c3: 1 } })
      .map((c) => c.id)
      .includes(id)
  )
);
ok(
  'cards with an empty side are skipped',
  T.pick(
    [
      { id: 'a', front: 'x', back: ' ' },
      { id: 'b', front: '', back: 'y' },
      null,
      { id: 'c', front: 'x', back: 'y' },
    ],
    { n: 5 }
  ).length === 1
);
ok(
  'the same random numbers give the same order',
  JSON.stringify(T.shuffle([1, 2, 3, 4, 5], seq(0.1, 0.9, 0.5, 0.3))) ===
    JSON.stringify(T.shuffle([1, 2, 3, 4, 5], seq(0.1, 0.9, 0.5, 0.3)))
);
const run = T.start(T.pick(cards, { n: 3, rnd: seq(0.5) }), 'all', 1000);
ok(
  'a run starts at the first card',
  run.current() && run.progress().done === 0 && run.progress().total === 3
);
run.mark(true);
run.mark(false);
ok('it is not finished before the last card', !run.finished());
run.mark(false);
ok('it finishes after the last card', run.finished() && run.current() === null);
ok('marking after the end does nothing', run.mark(true) === false);
const r = run.result();
ok('the result counts known and missed', r.asked === 3 && r.known === 1 && r.missed.length === 2);
const st = mem();
T.record(st, r);
ok('a run is recorded', T.load(st).length === 1 && T.load(st)[0].scope === 'all');
const second = { ...r, id: 'later', at: 2000, known: 1, missed: [], knownIds: [r.missed[0]] };
T.record(st, second);
const weak = T.weakIds(T.load(st));
ok(
  'a card known in a later test is no longer weak',
  !(r.missed[0] in weak) && r.missed[1] in weak,
  JSON.stringify(weak)
);
for (let i = 0; i < 70; i++) T.record(st, { ...r, id: 'r' + i });
ok('at most fifty runs are kept', T.load(st).length === 50);
st.m[T.KEY] = '{"x":1}';
ok('a broken value reads as nothing', T.load(st).length === 0);
st.m[T.KEY] = JSON.stringify([null, 4, { id: 'ok', missed: ['a', 5, 'b'], asked: -3 }]);
ok(
  'bad records are dropped and cleaned',
  T.load(st).length === 1 && T.load(st)[0].missed.length === 2 && T.load(st)[0].asked === 0
);
T.clear(st);
ok('history can be cleared', T.load(st).length === 0);
// Exercise the page's handlers with a minimal DOM and synthetic storage. The browser suite
 // also checks ordinary storage events; these tests cover the race before one is delivered.
 const pageSource = fs.readFileSync(new URL('../../src/js/selftest-page.js', import.meta.url), 'utf8');
 function pageFixture() {
   const nodes = {};
   class Element {
     constructor() { this.value = ''; this.textContent = ''; this.hidden = false; this.events = {}; }
     appendChild() {}
     replaceChildren() {}
     focus() {}
     setAttribute() {}
     addEventListener(name, fn) { this.events[name] = fn; }
   }
   const get = id => nodes[id] ||= new Element();
   const state = mem();
   const cards = { a: { id: 'a', kind: 'manual', front: 'Q', back: 'A' } };
   let reloaded = false;
   const window = {
     IYUN_SELFTEST: T,
     IYUN_CHAZARAH: { shared: () => ({ load: () => ({ cards: JSON.parse(JSON.stringify(cards)) }) }) },
     addEventListener() {},
   };
   vm.runInNewContext(pageSource, {
     window, localStorage: state, location: { reload() { reloaded = true; } },
     document: { getElementById: get, createElement: () => new Element() },
   });
   return { get, cards, state, click: id => get(id).events.click(), reloaded: () => reloaded };
 }
 const edited = pageFixture();
 edited.click('st-start');
 edited.cards.a.back = 'new answer';
 edited.click('st-show');
 ok('a changed answer is rechecked before reveal even without a storage event',
   edited.get('st-run').hidden && !edited.get('st-back').textContent);
 const switched = pageFixture();
 switched.click('st-start');
 switched.click('st-show');
 switched.state.setItem('iyun.cloud.owner', 'different-account');
 switched.click('st-known');
 ok('a stale tab cannot record a test into a different account',
   switched.reloaded() && !switched.get('st-front').textContent && T.load(switched.state).length === 0);

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
