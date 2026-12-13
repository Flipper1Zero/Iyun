// tour engine: order, skipping missing targets, pause, exit, resume, completion, run: node scripts/tour-test.mjs
import { createRequire } from 'node:module';
const T = createRequire(import.meta.url)('../tour.js');
let fail = 0;
const ok = (n, c) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n);
  if (!c) fail++;
};
const store = () => {
  const m = {};
  return { m, getItem: (k) => m[k] ?? null, setItem: (k, v) => (m[k] = String(v)) };
};
const chapters = {
  home: {
    title: 'Home',
    steps: [
      { id: 'a', target: 'a', title: 'A', text: 'one' },
      { id: 'b', target: 'b', title: 'B', text: 'two' },
      { id: 'c', target: 'c', title: 'C', text: 'three' },
    ],
  },
};
let here = { a: true, b: true, c: true };
const present = (s) => !!here[s.target];
const s = store();
let t = T.create(chapters, s, present);
ok('an unknown chapter does not start', t.start('nope') === null);
let cur = t.start('home');
ok(
  'starts at the first step',
  cur.step.id === 'a' && cur.position === 1 && cur.total === 3 && cur.first && !cur.last
);
cur = t.next();
ok('next moves on', cur.step.id === 'b' && !cur.first);
cur = t.back();
ok('back returns', cur.step.id === 'a');
ok('back at the first step stays', t.back().step.id === 'a');
t.next();
cur = t.skipStep();
ok('skip step goes on and the last is marked', cur.step.id === 'c' && cur.last);
ok('exit keeps nothing done', (t.exit(), !t.isDone('home') && t.state().chapter === null));
here = { a: true, b: false, c: true };
t = T.create(chapters, s, present);
cur = t.start('home');
cur = t.next();
ok(
  'a step with a missing target is passed over',
  cur.step.id === 'c' && cur.total === 2 && cur.position === 2
);
here = { a: false, b: false, c: false };
ok('nothing to show means the tour does not start', t.start('home') === null);
here = { a: true, b: true, c: true };
t = T.create(chapters, s, present);
t.start('home');
t.next();
t.pause();
ok('pause is kept', t.state().paused && !t.state().running);
const t2 = T.create(chapters, s, present);
ok('after a reload a paused tour does not pop up', t2.resumeable() === null && t2.state().paused);
cur = t2.resume();
ok('resume shows the same step', cur.step.id === 'b');
const t3 = T.create(chapters, s, present);
ok('a running tour comes back after a reload at its step', t3.resumeable().step.id === 'b');
t3.next();
ok(
  'the end finishes the chapter',
  t3.next() === null && t3.isDone('home') && t3.state().chapter === null
);
const t4 = T.create(chapters, s, present);
ok('completion is remembered', t4.isDone('home'));
ok('a chapter can be started again after finishing', t4.start('home').step.id === 'a');
s.m[T.KEY] = '{bad';
const t5 = T.create(chapters, s, present);
ok('bad stored data starts clean', !t5.isDone('home') && t5.state().chapter === null);
s.m[T.KEY] = JSON.stringify({
  completed: { home: 99 },
  run: { chapter: 'home', index: 1, version: 0 },
});
const t6 = T.create(chapters, s, present);
ok(
  'an older version of a chapter is not counted as done and an old run is dropped',
  !t6.isDone('home') && t6.resumeable() === null
);
const broke = {
  getItem: () => null,
  setItem: () => {
    throw new Error('full');
  },
};
const t7 = T.create(chapters, broke, present);
ok(
  'storage that fails does not stop the tour',
  t7.start('home').step.id === 'a' && t7.next().step.id === 'b'
);
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
