// test preparation logic: cleaning, days left, plan, run: node tests/unit/bechina-test.mjs
import { createRequire } from 'node:module';
const X = createRequire(import.meta.url)('../../src/js/bechina.js');
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const ex = {
  id: 'e1',
  name: 'Bechina',
  date: '2026-05-10',
  topics: [
    { name: 'Chapter one', ready: 3 },
    { name: 'Chapter two', ready: 1 },
    { name: 'Chapter three', ready: 0 },
    { name: 'chapter TWO', ready: 2 },
    { name: ' ', ready: 1 },
    { name: 'Chapter four', ready: 9 },
  ],
};
const c = X.clean(ex);
ok('blank and repeated topics dropped', c.topics.length === 4);
ok('readiness out of range becomes not started', c.topics[3].ready === 0);
ok('bad date refused', X.clean({ ...ex, date: '2026-13-01' }) === null);
ok(
  'days left counts whole days',
  X.daysLeft(c, '2026-05-03') === 7 &&
    X.daysLeft(c, '2026-05-10') === 0 &&
    X.daysLeft(c, '2026-05-11') === -1
);
ok('readiness percent', X.readiness(c) === 25 && X.readiness({ topics: [] }) === 0);
const p = X.plan(c, '2026-05-07');
ok(
  'plan covers each day to the exam',
  p.length === 3 && p[0].date === '2026-05-07' && p[2].date === '2026-05-09'
);
ok('last day is a read through', p[2].review === true && p[2].topics.length === 0);
ok('least ready topic comes first', p[0].topics[0] === 'Chapter three');
ok('ready topics are not planned', !p.some((d) => d.topics.includes('Chapter one')));
ok(
  'every unready topic appears once',
  p
    .flatMap((d) => d.topics)
    .sort()
    .join('|') === 'Chapter four|Chapter three|Chapter two'
);
const today = X.plan(c, '2026-05-10');
ok(
  'on the day itself all topics are listed once',
  today.length === 1 && today[0].topics.length === 3 && !today[0].review
);
ok('after the exam there is no plan', X.plan(c, '2026-05-11').length === 0);
const m = {};
const st = { getItem: (k) => m[k] ?? null, setItem: (k, v) => (m[k] = v) };
ok('a nameless exam is refused', X.save(st, { ...ex, name: ' ' }) === null);
X.save(st, ex);
X.save(st, { ...ex, id: 'e0', name: 'Earlier', date: '2026-04-01' });
ok(
  'saved by date',
  X.load(st)
    .map((e) => e.id)
    .join() === 'e0,e1'
);
X.save(st, { ...ex, name: 'Renamed' });
ok('same id replaces', X.load(st).length === 2 && X.load(st)[1].name === 'Renamed');
ok(
  'text names topics, readiness and plan',
  /Chapter two: Shaky/.test(X.toText(c, '2026-05-07')) &&
    /read through everything/.test(X.toText(c, '2026-05-07'))
);
X.remove(st, 'e0');
ok('remove', X.load(st).length === 1);
m[X.KEY] = '{bad';
ok('bad json loads empty', X.load(st).length === 0);
// question sessions
const qx = X.clean({
  ...ex,
  questions: [
    { q: 'First?', key: 'one', history: [{ d: '2026-05-01', r: 2 }] },
    { q: 'Second?', key: '', history: [] },
    { q: ' ', key: 'dropped' },
    {
      q: 'Third?',
      key: 'three',
      history: [
        { d: '2026-05-02', r: 0 },
        { d: 'bad', r: 1 },
        { d: '2026-05-03', r: 7 },
      ],
    },
    { q: 'Fourth?', key: 'four', history: [{ d: '2026-04-20', r: 0 }] },
  ],
});
ok(
  'blank question dropped and bad history entries ignored',
  qx.questions.length === 4 && qx.questions[2].history.length === 1
);
ok(
  'session puts untried first, then missed, oldest first, then knew',
  X.session(qx, 10).join() === '1,3,2,0',
  X.session(qx, 10).join()
);
ok('session respects the count', X.session(qx, 2).length === 2);
const r1 = X.record(qx, 1, 1, '2026-05-05');
ok(
  'record adds a result without changing the original',
  r1.questions[1].history.length === 1 && qx.questions[1].history.length === 0
);
const r2 = X.record(r1, 1, 2, '2026-05-05');
ok(
  'a second result on the same day replaces the first',
  r2.questions[1].history.length === 1 && r2.questions[1].history[0].r === 2
);
ok(
  'record refuses a bad question, result or day',
  X.record(qx, 9, 1, '2026-05-05') === null &&
    X.record(qx, 0, 5, '2026-05-05') === null &&
    X.record(qx, 0, 1, 'x') === null
);
let h = qx;
for (let i = 0; i < 30; i++) h = X.record(h, 0, i % 3, X.addDays('2026-01-01', i));
ok('history keeps the latest results only', h.questions[0].history.length === X.MAX_HISTORY);
const sx = X.stats(qx);
ok(
  'stats count by last result',
  sx.total === 4 && sx.untried === 1 && sx.missed === 2 && sx.knew === 1 && sx.shaky === 0,
  JSON.stringify(sx)
);
ok(
  'pack hides the answers unless asked',
  !/one/.test(X.packText(qx, false)) && /one/.test(X.packText(qx, true))
);
ok(
  'a test saves and loads with its questions and history',
  (() => {
    const mm = {};
    const s2 = { getItem: (k) => mm[k] ?? null, setItem: (k, v) => (mm[k] = v) };
    X.save(s2, r2);
    return X.load(s2)[0].questions[1].history[0].r === 2;
  })()
);
ok(
  'too many questions are cut',
  X.clean({ ...ex, questions: Array.from({ length: 150 }, (_, i) => ({ q: 'q' + i })) }).questions
    .length === X.MAX_QUESTIONS
);
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
