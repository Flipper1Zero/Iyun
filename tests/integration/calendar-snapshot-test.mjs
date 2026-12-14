// the saved daily learning calendar (texts/calendar.json) must be one unbroken run: every day a reading, daf yomi moving one daf at a time through the tractates in order, run: node tests/integration/calendar-snapshot-test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const file = path.join(root, 'texts', 'calendar.json');
if (!fs.existsSync(file)) {
  console.log('not run: texts/calendar.json is not built here (npm run build:calendar)');
  process.exit(0);
}
const snap = JSON.parse(fs.readFileSync(file, 'utf8'));
const C = require('../../src/js/learning-cycles.js');
const CAL = require('../../src/js/jewish-calendar.js');
let failed = 0;
const ok = (name, cond, detail) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
  if (!cond) failed++;
};
const days =
  Math.round(
    (Date.UTC(...snap.end.split('-').map((v, i) => (i === 1 ? v - 1 : +v))) -
      Date.UTC(...snap.start.split('-').map((v, i) => (i === 1 ? v - 1 : +v)))) /
      864e5
  ) + 1;
const dateOf = (i) =>
  new Date(Date.UTC(...snap.start.split('-').map((v, j) => (j === 1 ? v - 1 : +v))) + i * 864e5)
    .toISOString()
    .slice(0, 10);
for (const k of ['daf', 'mishnah', 'yerushalmi', 'tanakh'])
  ok(k + ' covers every day of the range', snap[k].length === days, snap[k].length + ' of ' + days);
for (const k of ['mishnah', 'tanakh'])
  ok(
    k + ' has a reading on every day',
    snap[k].every((v) => typeof v === 'string' && v)
  );
// yerushalmi yomi has no reading on yom kippur and tisha b'av
const yEmpty = snap.yerushalmi.map((v, i) => (v ? null : i)).filter((i) => i !== null);
ok(
  'yerushalmi is empty only on yom kippur and tisha b av',
  yEmpty.every((i) => {
    const [y, m, d] = dateOf(i).split('-').map(Number);
    return CAL.observances(y, m - 1, d).some((o) => /Yom Kippur|Tisha B/.test(o));
  }),
  yEmpty.map(dateOf).join(' ')
);
// daf yomi readings run without a gap and then stop for good where the saved data for the cycle ends
const firstEmpty = snap.daf.findIndex((v) => !v);
ok(
  'daf yomi has no gaps before it stops',
  firstEmpty === -1 || snap.daf.slice(firstEmpty).every((v) => !v)
);
console.log(
  '  note: daf yomi readings ' +
    (firstEmpty === -1
      ? 'cover the whole range'
      : 'stop after ' + dateOf(firstEmpty - 1) + ', ' + (days - firstEmpty) + ' days have none')
);
// the cycle and the saved calendar spell a few tractates differently, so names are compared in a plain form
const spell = (n) =>
  n
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/kh/g, 'ch')
    .replace(/v/g, 'b')
    .replace(/(.)\1+/g, '$1')
    .replace(/h$/, '');
const order = C.SHAS.map((t) => spell(t[0]));
let bad = '';
let prev = null;
let sawMishnah = false;
// kinnim and midot are learned as mishnah in the daf yomi cycle, so a mishnah reading is allowed and the next daf may skip ahead in the order
snap.daf.filter(Boolean).forEach((ref, i) => {
  if (/^Mishnah /.test(ref)) return (sawMishnah = true);
  const m = /^(.+) (\d+)a?$/.exec(ref);
  if (!m) return (bad = bad || 'unreadable ' + ref + ' on day ' + i);
  const cur = { name: spell(m[1]), daf: +m[2] };
  if (prev) {
    const same = cur.name === prev.name && cur.daf === prev.daf + 1;
    const at = order.indexOf(prev.name);
    const rolled =
      (cur.daf === 2 || sawMishnah) &&
      (cur.name === order[at + 1] ||
        (sawMishnah && order.indexOf(cur.name) > at) ||
        (at === order.length - 1 && cur.name === order[0]));
    if (!same && !rolled)
      bad = bad || 'day ' + i + ' goes from ' + prev.name + ' ' + prev.daf + ' to ' + ref;
  }
  sawMishnah = false;
  prev = cur;
});
ok('daf yomi moves one daf a day and rolls into the next tractate', bad === '', bad);
ok(
  'every daf yomi tractate is one the cycle knows',
  snap.daf
    .filter((r) => r && !/^Mishnah /.test(r))
    .every((r) => order.includes(spell(r.replace(/ \d+a?$/, ''))))
);
const parasha = Object.keys(snap.parasha);
ok(
  'parasha dates are all shabbosim',
  parasha.length > 0 && parasha.every((d) => new Date(d + 'T12:00:00Z').getUTCDay() === 6),
  parasha.find((d) => new Date(d + 'T12:00:00Z').getUTCDay() !== 6)
);
ok(
  'each parasha has a name and a reference',
  parasha.every((d) => snap.parasha[d].name && snap.parasha[d].ref)
);
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
