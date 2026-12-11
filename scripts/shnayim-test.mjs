// Shnayim Mikra: the weekly Torah portion the page offers has to be the right words. This reads the built calendar and the built
// Torah and Onkelos texts (no browser) and checks that
//   - every week's reference is a real range of verses in the Torah text
//   - the weeks follow one another with no verse skipped or repeated (so a combined parasha covers both of its parts)
//   - the year turns over at the end of Devarim into Bereishit
//   - Onkelos is only paired with the Torah verse by verse where the two texts have the same number of verses
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
let total = 0,
  failed = 0;
function ok(name, cond, detail = '') {
  total++;
  if (cond) console.log('  ✓ ' + name);
  else {
    failed++;
    console.log('  ✗ ' + name + (detail ? ' :: ' + detail : ''));
  }
}
const names = read('texts/names.json'),
  cal = read('texts/calendar.json');
const BOOKS = ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy'];
const counts = {},
  onkelosAligned = { aligned: 0, unaligned: [] };
for (const b of BOOKS) {
  const torah = read('texts/b/' + names.books[b] + '.json');
  counts[b] = torah.he.map((c) => c.length);
  const slug = names.books['Onkelos ' + b];
  if (!slug) {
    onkelosAligned.unaligned.push(b + ' (no Onkelos in the library)');
    continue;
  }
  const targum = read('texts/b/' + slug + '.json');
  counts[b].forEach((n, i) => {
    if (targum.he[i] && targum.he[i].length === n) onkelosAligned.aligned++;
    else onkelosAligned.unaligned.push(b + ' ' + (i + 1));
  });
}
// same pattern the page uses
const parse = (ref) => {
  const m = /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) (\d+):(\d+)-(?:([0-9]+):)?(\d+)$/.exec(ref || '');
  return m ? { book: m[1], first: +m[2], start: +m[3], last: +(m[4] || m[2]), end: +m[5] } : null;
};
// A Shabbat that is also a festival has the festival's Torah reading in the calendar, not a weekly portion.
// Those are checked for being real verses, but are left out of the "one after another" check.
const FESTIVAL = /(Pesach|Sukkot|Shavuot|Rosh Hashana|Yom Kippur|Shmini Atzeret|Simchat|Chol haMoed|Purim|Chanukah)/;
const allWeeks = Object.keys(cal.parasha).sort();
const weeks = allWeeks.filter((w) => !FESTIVAL.test(cal.parasha[w].name || ''));
const festivals = allWeeks.filter((w) => FESTIVAL.test(cal.parasha[w].name || ''));
console.log(allWeeks.length + ' weeks in the calendar (' + festivals.length + ' festival readings), ' + allWeeks[0] + ' to ' + allWeeks[allWeeks.length - 1]);
let unparsed = [],
  outOfRange = [],
  gaps = [],
  wraps = 0,
  prev = null;
for (const w of weeks) {
  const p = cal.parasha[w],
    r = parse(p.ref);
  if (!r) {
    unparsed.push(w + ' ' + p.ref);
    continue;
  }
  const n = counts[r.book];
  if (r.first < 1 || r.last > n.length || r.last < r.first || r.start < 1 || r.start > n[r.first - 1] || r.end < 1 || r.end > n[r.last - 1] || (r.first === r.last && r.end < r.start))
    outOfRange.push(w + ' ' + p.ref);
  if (prev) {
    // what should come straight after the previous week's last verse
    const after = prev.end < counts[prev.book][prev.last - 1] ? { book: prev.book, ch: prev.last, v: prev.end + 1 } : prev.last < counts[prev.book].length ? { book: prev.book, ch: prev.last + 1, v: 1 } : BOOKS[BOOKS.indexOf(prev.book) + 1] ? { book: BOOKS[BOOKS.indexOf(prev.book) + 1], ch: 1, v: 1 } : { book: 'Genesis', ch: 1, v: 1 };
    // Vezot Haberakhah is read on Simchat Torah (a weekday), so the Shabbat portions go from Ha'Azinu straight to Bereshit
    const simchatTorah = prev.book === 'Deuteronomy' && prev.first === 32 && r.book === 'Genesis' && r.first === 1 && r.start === 1;
    if (simchatTorah) wraps++;
    else if (after.book !== r.book || after.ch !== r.first || after.v !== r.start) gaps.push(prev.ref + ' -> ' + p.ref + ' (' + w + ')');
  }
  prev = { ...r, ref: p.ref };
}
const badFestival = festivals.filter((w) => !parse(cal.parasha[w].ref));
ok('festival readings have a usable reference too', badFestival.length === 0, badFestival.join(', '));
ok('every week has a reference in the form the page reads', unparsed.length === 0, unparsed.slice(0, 3).join('; '));
ok('every reference is a real range of verses', outOfRange.length === 0, outOfRange.slice(0, 3).join('; '));
ok('the weeks follow one another with no verse missed or repeated', gaps.length === 0, gaps.slice(0, 3).join('; '));
ok('the cycle turns over from Ha\'Azinu to Bereshit at Simchat Torah', wraps >= 2, 'turned over ' + wraps + ' times');
const span = weeks.filter((w) => {
  const r = parse(cal.parasha[w].ref);
  return r && r.last - r.first > 20;
});
ok('no week is longer than the page will show', span.length === 0, span.join(', '));
const combined = weeks.filter((w) => /-/.test(cal.parasha[w].name || ''));
ok('combined parshiyot cover both parts', combined.length > 0 && combined.every((w) => {
  const r = parse(cal.parasha[w].ref);
  return r && (r.last > r.first || r.end - r.start > 30);
}), combined.length + ' combined weeks');
ok('Onkelos lines up verse by verse for most chapters', onkelosAligned.aligned > 0.6 * Object.values(counts).flat().length, onkelosAligned.aligned + ' of ' + Object.values(counts).flat().length + ' chapters');
console.log('  (info) chapters where the page will say "Onkelos unavailable" instead of guessing: ' + onkelosAligned.unaligned.length);
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
