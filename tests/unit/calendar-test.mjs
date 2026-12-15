// checks jewish-calendar.js against dates that are printed in every jewish calendar (diaspora, so two days of yom tov)
import { createRequire } from 'module';
const C = createRequire(import.meta.url)('../../src/js/jewish-calendar.js');
let n = 0,
  bad = 0;
function has(iso, text, want = true) {
  const [y, m, d] = iso.split('-').map(Number),
    got = C.observances(y, m - 1, d),
    ok = got.some((x) => x.includes(text)) === want;
  n++;
  if (!ok) {
    bad++;
    console.log(
      'FAIL',
      iso,
      want ? 'expected' : 'did not expect',
      text,
      'got',
      JSON.stringify(got)
    );
  }
}
has('2026-09-12', 'Rosh Hashanah');
has('2026-09-13', 'Rosh Hashanah');
has('2026-09-21', 'Yom Kippur');
has('2026-09-26', 'Sukkot');
has('2026-10-03', 'Shemini Atzeret');
has('2026-10-04', 'Simchat Torah');
// chanukah 2026: first day 5 december, eighth day 12 december
has('2026-12-05', 'Chanukah, day 1');
has('2026-12-12', 'Chanukah, day 8');
has('2026-12-13', 'Chanukah', false);
has('2027-03-23', 'Purim');
has('2027-04-22', 'Pesach');
has('2027-04-23', 'Day 1 of the Omer');
has('2027-06-10', 'Day 49 of the Omer');
has('2027-06-11', 'Shavuot');
has('2027-06-11', 'Omer', false);
// fasts that fall on shabbat move: gedaliah 2024 (sun 6 oct), esther 2024 (thu 21 mar), tisha b'av 2025 (sun 3 aug)
has('2024-10-05', 'Gedaliah', false);
has('2024-10-06', 'Gedaliah');
has('2024-03-21', 'Fast of Esther');
has('2024-03-23', 'Fast of Esther', false);
has('2025-08-02', "Tisha B'Av", false);
has('2025-08-03', "Tisha B'Av");
// a plain year: tisha b'av 2026 is thursday 23 july, 17 tamuz is thursday 2 july
has('2026-07-23', "Tisha B'Av");
has('2026-07-02', '17th of Tamuz');
// the second adar of a leap year holds purim (5784 was a leap year, purim sunday 24 march 2024)
has('2024-03-24', 'Purim');
has('2024-02-25', 'Purim', false);
has('2024-02-24', 'Purim Katan', false);
// rosh chodesh, counted back from shavuot 2026 (friday 22 may, 6 sivan): 1 sivan is sunday 17 may and iyar has no 30th, 30 sivan is monday 15 june and 1 tamuz is tuesday 16 june, so that rosh chodesh lasts two days
has('2026-05-17', 'Rosh Chodesh Sivan');
has('2026-05-16', 'Rosh Chodesh', false);
has('2026-06-15', 'Rosh Chodesh (first of two days)');
has('2026-06-16', 'Rosh Chodesh Tamuz');
has('2026-09-12', 'Rosh Chodesh', false);
// Both regional calendars and the optional study-plan pause use civil dates.
for (const [y,m,d,region,want] of [
  [2026,8,27,'israel',false], [2026,8,27,'diaspora',true],
  [2026,9,4,'israel',false], [2026,9,4,'diaspora',true],
  [2027,5,12,'israel',false], [2027,5,12,'diaspora',true]
]) {
  n++;
  if (C.isYomTov(y,m,d,region) !== want) { bad++; console.log('FAIL regional holiday', y,m,d,region); }
}
has('2027-03-24', 'Shushan Purim');
// an ordinary day has nothing
has('2026-11-10', 'Fast', false);
console.log(label());
function label() {
  return C.label(2026, 8, 12) === '1 Tishri 5787'
    ? 'label ok'
    : 'label wrong ' + C.label(2026, 8, 12);
}
if (bad) {
  console.log(bad + ' of ' + n + ' checks failed');
  process.exit(1);
}
console.log('All ' + n + ' checks passed');
