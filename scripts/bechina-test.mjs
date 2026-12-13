// test preparation logic: cleaning, days left, plan, run: node scripts/bechina-test.mjs
import { createRequire } from 'node:module';
const X = createRequire(import.meta.url)('../bechina.js');
let fail = 0;
const ok = (n, c) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n);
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
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
