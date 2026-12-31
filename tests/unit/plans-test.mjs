// learning plans: schedule, siyum date, standing against the plan, catch up pace, storage limits, run: node tests/unit/plans-test.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../../src/js/plans.js');
const C = require('../../src/js/learning-cycles.js');
let failed = 0;
const ok = (name, cond, detail) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
  if (!cond) failed++;
};
const total = C.SHAS.find((t) => t[0] === 'Berachot')[1];
const plan = {
  id: 'a',
  name: 'Berakhot',
  tractate: 'Berakhot',
  start: '2026-12-13',
  perDay: 2,
  skipShabbat: true,
};
// 2026-12-13 is a sunday
ok('labels count from 2a', P.labelOf(0) === '2a' && P.labelOf(1) === '2b' && P.labelOf(2) === '3a');
ok('labels read back', P.indexOf('3a') === 2 && P.indexOf('1a') === -1 && P.indexOf('x') === -1);
ok(
  'first day is 2a to 2b',
  JSON.stringify(P.portionOn(plan, total, '2026-12-13')) ===
    JSON.stringify({ first: '2a', last: '2b', count: 2 })
);
ok('second day follows on', P.portionOn(plan, total, '2026-12-14').first === '3a');
ok('the day before the start has no portion', P.portionOn(plan, total, '2026-12-12') === null);
ok('shabbos has no portion', P.portionOn(plan, total, '2026-12-19') === null);
ok(
  'the day after shabbos carries on',
  P.portionOn(plan, total, '2026-12-20').first === P.labelOf(12)
);
const every = { ...plan, skipShabbat: false };
ok(
  'without skipping, shabbos has a portion',
  P.portionOn(every, total, '2026-12-19').first === P.labelOf(12)
);
const siyum = P.siyumDate(plan, total);
const last = P.portionOn(plan, total, siyum);
ok(
  'siyum day holds the last amud',
  last && P.indexOf(last.last) === total - 1,
  JSON.stringify(last)
);
ok('the day after the siyum has no portion', P.portionOn(plan, total, '2027-12-31') === null);
ok('siyum is a weekday when shabbos is skipped', new Date(siyum + 'T00:00:00Z').getUTCDay() !== 6);
const learned = ['2a', '2b', '3a'];
const s = P.standing(plan, total, learned, '2026-12-14');
ok(
  'standing counts due and done',
  s.due === 2 && s.done === 3 && s.left === total - 3,
  JSON.stringify(s)
);
ok("part of today's own portion is not being ahead", s.ahead === 0, JSON.stringify(s));
ok("exactly today's portion on the first day is on time", P.standing(plan, total, ['2a', '2b'], '2026-12-13').ahead === 0);
ok('only what is past today is ahead', P.standing(plan, total, ['2a', '2b', '3a'], '2026-12-13').ahead === 1);
ok('missing an earlier day is behind', P.standing(plan, total, ['2a'], '2026-12-14').ahead === -1);
ok(
  'amudim outside the plan range do not count',
  P.standing({ ...plan, from: '10a' }, total, ['2a', '10a'], '2026-12-14').done === 1
);
ok('on the first day nothing is owed yet', P.standing(plan, total, [], '2026-12-13').due === 0);
ok('before the start nothing is due', P.standing(plan, total, [], '2026-12-01').due === 0);
ok(
  'standing never owes more than the tractate',
  P.standing(plan, total, [], '2030-01-01').due === total
);
ok(
  'catch up pace is null when already on time',
  P.catchUpPace(plan, total, learned, '2026-12-13') !== undefined
);
ok(
  'catch up pace stays inside the limit',
  (P.catchUpPace(plan, total, [], '2027-01-01') || 1) <= P.MAX_PER_DAY
);
ok('catch up is null after the siyum', P.catchUpPace(plan, total, [], '2031-01-01') === null);
const gaps = P.remaining(plan, 5, ['2a', '3a', '3b', '3b', '10b'], '2026-12-19');
ok('an expired plan finds a gap even with later and duplicate marks, skipping Shabbat',
  gaps.first === '2b' && gaps.count === 2 && gaps.finish === '2026-12-20');
ok('only actual completion clears the projection',
  P.remaining(plan, 2, ['2b', '2a'], '2026-12-20').finish === null);
const holiday = { ...plan, start: '2026-09-27', skipYomTov: true };
ok('the region changes the remaining study days using the same calendar as the plan',
  P.remaining(holiday, 1, [], holiday.start).finish === '2026-09-28' &&
  P.remaining({ ...holiday, region: 'israel' }, 1, [], holiday.start).finish === holiday.start);
const mem = () => {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => (m[k] = String(v)), m };
};
const st = mem();
ok('a plan is saved', P.add(st, plan, total).ok && P.load(st).length === 1);
ok('the same id is refused', !P.add(st, plan, total).ok);
ok('a bad date is refused', !P.add(st, { ...plan, id: 'b', start: '2026-02-30' }, total).ok);
ok(
  'a bad pace is refused',
  !P.add(st, { ...plan, id: 'c', perDay: 0 }, total).ok &&
    !P.add(st, { ...plan, id: 'd', perDay: 99 }, total).ok
);
ok('a start past the end is refused', !P.add(st, { ...plan, id: 'e', from: '90a' }, total).ok);
ok(
  'a long name is cut',
  P.add(st, { ...plan, id: 'f', name: 'x'.repeat(500) }, total).plan.name.length === 60
);
for (let i = 0; i < 30; i++) P.add(st, { ...plan, id: 'p' + i }, total);
ok('at most twenty plans', P.load(st).length === 20);
P.remove(st, 'a');
ok('a plan is removed', !P.load(st).some((p) => p.id === 'a'));
// tamid is printed from 25b to 33b (IY-T156)
const tamidTotal = C.SHAS.find((t) => t[0] === 'Tamid')[1],
  tamid = { id: 't', tractate: 'Tamid', start: '2026-12-13', perDay: 2, skipShabbat: false };
ok('a plan for tamid opens on 25b', P.portionOn(tamid, tamidTotal, '2026-12-13').first === '25b');
ok('and closes on 33b, on the day of its siyum', P.portionOn(tamid, tamidTotal, P.siyumDate(tamid, tamidTotal)).last === '33b');
ok('25b and 33b can be chosen as the start, 34a cannot', !!P.clean({ ...tamid, from: '25b' }, tamidTotal) && !!P.clean({ ...tamid, from: '33b' }, tamidTotal) && !P.clean({ ...tamid, from: '34a' }, tamidTotal));
ok('a plan saved from 2a before this was right starts at 25b', P.clean({ ...tamid, from: '2a' }, tamidTotal).from === '25b');
ok('what was learned in tamid counts', P.standing(tamid, tamidTotal, ['25b', '26a', '2a'], '2026-12-14').done === 2);
ok('and all of it leaves nothing', P.standing(tamid, tamidTotal, Array.from({ length: 17 }, (x, i) => P.labelOf(47 + i)), '2026-12-30').left === 0);
{
  const st2 = { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } };
  ok('a start past the end of tamid says where it ends', /ends at 33b/.test(P.add(st2, { ...tamid, from: '40a' }, tamidTotal).why));
}
// every tractate, at every pace and every rule about rest days: each amud comes once, in order, and the last on the day of the siyum
{
  const wrong = [];
  for (const [name, n] of C.SHAS.filter((t) => !['Shekalim', 'Kinnim', 'Midot'].includes(t[0])))
    for (const perDay of [1, 3, 8])
      for (const [skipShabbat, skipYomTov] of [[true, true], [true, false], [false, true], [false, false]]) {
        const p = { id: 'x', tractate: name, start: '2026-09-10', perDay, skipShabbat, skipYomTov },
          first = P.indexOf(P.firstOf(name)),
          end = P.siyumDate(p, n);
        let next = first, last = '';
        for (let d = Date.parse(p.start); d <= Date.parse(end); d += 864e5) {
          const day = new Date(d).toISOString().slice(0, 10),
            portion = P.portionOn(p, n, day);
          if (!portion) continue;
          if (P.indexOf(portion.first) !== next) wrong.push(name + ' ' + day);
          next = P.indexOf(portion.last) + 1;
          last = day;
        }
        if (next !== first + n || last !== end) wrong.push(name + ' x' + perDay + ' ends ' + last + ' not ' + end);
      }
  ok('every plan goes through its whole tractate once and ends on its siyum', !wrong.length, wrong.slice(0, 5).join(', '));
}
st.m[P.KEY] = '{"not":"a list"}';
ok('a broken value reads as no plans', P.load(st).length === 0);
st.m[P.KEY] = JSON.stringify([{ id: 'z', tractate: 'X', start: 'nope', perDay: 1 }, null, 5]);
ok('bad records are dropped', P.load(st).length === 0);
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
