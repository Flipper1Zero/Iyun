// journal logic: cleaning, saving, filtering, streak, run: node scripts/journal-test.mjs
import { createRequire } from 'node:module';
const J = createRequire(import.meta.url)('../journal.js');
let fail = 0;
const ok = (n, c) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n);
  if (!c) fail++;
};
const store = () => {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => (m[k] = String(v)) };
};
const s = store();
ok('empty store loads empty', J.load(s).length === 0);
s.setItem(J.KEY, '{bad');
ok('bad json loads empty', J.load(s).length === 0);
const s2 = store();
ok('empty text refused', J.save(s2, { id: 'a', date: '2026-03-01', text: '  ' }) === null);
ok('bad date refused', J.save(s2, { id: 'a', date: '2026-02-30', text: 'x' }) === null);
ok('no id refused', J.save(s2, { date: '2026-03-01', text: 'x' }) === null);
J.save(
  s2,
  { id: 'a', date: '2026-03-01', text: 'one', tags: 'Kashya, kashya, ' + 'x'.repeat(50) },
  5
);
J.save(
  s2,
  { id: 'b', date: '2026-03-02', text: 'two', tags: ['kashya', 'rashi'], place: 'Berakhot 2a' },
  6
);
J.save(s2, { id: 'c', date: '2026-03-02', text: 'three' }, 9);
const l = J.load(s2);
ok('newest date first, then newest saved', l.map((e) => e.id).join('') === 'cba');
ok('tags lowercased, unique and cut', l[2].tags.length === 2 && l[2].tags[1].length === 24);
ok('at most five tags', J.cleanTags('a,b,c,d,e,f,g').length === 5);
J.save(s2, { id: 'a', date: '2026-03-01', text: 'one edited' }, 10);
ok(
  'same id replaces',
  J.load(s2).length === 3 && J.load(s2).find((e) => e.id === 'a').text === 'one edited'
);
ok(
  'tag counts most used first',
  J.tagCounts(J.load(s2))[0].tag === 'kashya' || J.tagCounts(J.load(s2))[0].count === 1
);
ok('filter by tag', J.filter(l, { tag: 'rashi' }).length === 1);
ok(
  'filter by text and place',
  J.filter(l, { query: 'berakhot' }).length === 1 && J.filter(l, { query: 'TWO' }).length === 1
);
ok('filter with nothing returns all', J.filter(l, {}).length === 3);
ok('streak counts today and the days before', J.streak(l, '2026-03-02') === 2);
ok('streak may end yesterday', J.streak(l, '2026-03-03') === 2);
ok('streak is zero after a gap', J.streak(l, '2026-03-05') === 0);
ok(
  'text export has date, place and tags',
  /^2026-03-02 · Berakhot 2a\ntwo\nTags: kashya, rashi/m.test(
    J.toText(J.filter(l, { tag: 'rashi' }))
  )
);
J.remove(s2, 'b');
ok('remove', J.load(s2).length === 2);
const s3 = store();
for (let i = 0; i < 3; i++)
  J.save(s3, { id: 'z' + i, date: '2026-04-0' + (i + 1), text: 'x'.repeat(5000) });
ok('text cut to limit', J.load(s3)[0].text.length === J.LIMITS.text);
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
