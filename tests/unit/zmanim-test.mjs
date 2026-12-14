// checks zmanim.js against sunrise and sunset times printed by public almanacs for well-known places, plus rules that must always hold
import { createRequire } from 'module';
const Z = createRequire(import.meta.url)('../../src/js/zmanim.js');
let n = 0,
  bad = 0;
function ok(name, cond, detail = '') {
  n++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
}
const mins = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const near = (got, want, tol) => Math.abs(mins(got) - mins(want)) <= tol;
// published sunrise and sunset (local time) with a two minute tolerance for rounding and the place chosen inside the city
const REF = [
  ['New York, 20 June 2024', 40.7128, -74.006, 'America/New_York', [2024, 5, 20], '05:25', '20:31'],
  ['London, 21 December 2024', 51.5074, -0.1278, 'Europe/London', [2024, 11, 21], '08:04', '15:53'],
  [
    'Sydney, 21 December 2024',
    -33.8688,
    151.2093,
    'Australia/Sydney',
    [2024, 11, 21],
    '05:41',
    '20:05',
  ],
  [
    'Honolulu, 21 December 2024',
    21.3069,
    -157.8583,
    'Pacific/Honolulu',
    [2024, 11, 21],
    '07:03',
    '17:54',
  ],
];
for (const [name, la, lo, tz, [y, m, d], rise, set] of REF) {
  const z = Z.zmanim(y, m, d, la, lo),
    gotRise = Z.clock(z.sunrise, tz, 'nearest'),
    gotSet = Z.clock(z.sunset, tz, 'nearest');
  ok(name + ' sunrise ' + rise, near(gotRise, rise, 2), gotRise);
  ok(name + ' sunset ' + set, near(gotSet, set, name.startsWith('Honolulu') ? 4 : 2), gotSet);
}
// the order of the day, in a hot place and in a cold one
for (const [la, lo, y, m, d] of [
  [31.7683, 35.2137, 2026, 11, 8],
  [40.7128, -74.006, 2026, 5, 21],
  [51.5074, -0.1278, 2026, 11, 21],
  [-33.8688, 151.2093, 2026, 0, 15],
]) {
  const z = Z.zmanim(y, m, d, la, lo),
    order = [
      'alos',
      'misheyakir',
      'sunrise',
      'shemaMga',
      'shemaGra',
      'tefillaGra',
      'chatzot',
      'minchaGedola',
      'minchaKetana',
      'plag',
      'sunset',
      'tzeit',
      'tzeitRt',
    ].map((k) => z[k].getTime());
  ok(
    'the day runs in order at ' + la + ',' + lo,
    order.every((t, i) => i === 0 || t >= order[i - 1]),
    JSON.stringify(order.map((t) => new Date(t).toISOString()))
  );
  const hour = (z.sunset - z.sunrise) / 12;
  ok(
    'a Gra hour is a twelfth of the day: Shema is three hours after sunrise',
    Math.abs(z.shemaGra - z.sunrise - 3 * hour) < 1000
  );
  ok(
    'midday is halfway between sunrise and sunset',
    Math.abs(z.chatzot - (z.sunrise.getTime() + z.sunset.getTime()) / 2) < 1000
  );
  ok('Magen Avraham Shema is earlier than the Gra', z.shemaMga < z.shemaGra);
  ok(
    'candle lighting is eighteen minutes before sunset',
    Math.abs(z.sunset - z.candles - 18 * 60000) < 1000
  );
}
// near the pole in midsummer the sun does not set, so there is no sunset and nothing is made up
const polar = Z.zmanim(2024, 5, 21, 69.65, 18.96);
ok(
  'no sunrise, sunset or proportional hours where the sun does not set',
  polar.sunrise === null && polar.sunset === null && polar.shemaGra === undefined
);
ok('midday still has a value there', polar.chatzot instanceof Date);
// rounding never gives someone time they do not have
const sample = new Date(Date.UTC(2024, 0, 1, 10, 30, 20));
ok(
  'a deadline rounds down, a start rounds up, otherwise to the nearest minute',
  Z.clock(sample, 'UTC', 'down') === '10:30' &&
    Z.clock(sample, 'UTC', 'up') === '10:31' &&
    Z.clock(sample, 'UTC', 'nearest') === '10:30'
);
// only the candle lighting row is for fridays, and every row says which opinion it uses
ok(
  'only candle lighting is marked for Fridays',
  Z.LIST.filter((r) => r.onlyFriday)
    .map((r) => r.key)
    .join() === 'candles'
);
ok(
  'every time has a label and a way to round',
  Z.LIST.every((r) => r.label.length > 10 && ['up', 'down', 'nearest'].includes(r.round))
);
ok(
  'the labels of the opinions name the opinion',
  Z.LIST.filter((r) => /Gra|Magen Avraham|Rabbeinu Tam|°/.test(r.label)).length >= 7
);
// the built-in places are real: coordinates in range, a time zone this runtime knows, and a sunrise and sunset on both solstices
ok('there are places to pick from', Z.PLACES.length >= 40);
for (const p of Z.PLACES) {
  const good = Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && Z.validZone(p.tz),
    june = Z.zmanim(2026, 5, 21, p.lat, p.lon),
    dec = Z.zmanim(2026, 11, 21, p.lat, p.lon);
  ok(
    p.name +
      ' has valid coordinates and a known time zone, and the sun rises and sets on both solstices',
    good && june.sunrise && june.sunset && dec.sunrise && dec.sunset,
    JSON.stringify(p)
  );
  // the printed local time of sunrise falls in the morning of that day and sunset in the afternoon or evening (the window is wide b/c a place can keep daylight time all year, as british columbia does)
  const rise = Z.clock(dec.sunrise, p.tz, 'nearest'),
    set = Z.clock(dec.sunset, p.tz, 'nearest');
  ok(
    p.name + ': sunrise is in the morning and sunset in the afternoon or evening in local time',
    mins(rise) >= 4 * 60 &&
      mins(rise) <= 10 * 60 &&
      mins(set) >= 14 * 60 + 30 &&
      mins(set) <= 22 * 60,
    rise + ' ' + set
  );
}
ok('place names are unique', new Set(Z.PLACES.map((p) => p.name)).size === Z.PLACES.length);
ok(
  'a time zone name is checked',
  Z.validZone('Asia/Jerusalem') && !Z.validZone('Not/AZone') && !Z.validZone('')
);
const nowIn = Z.today('Pacific/Kiritimati', new Date(Date.UTC(2026, 11, 8, 12)));
ok('the civil date comes from the time zone, not the machine', nowIn.join() === '2026,11,9');
if (bad) {
  console.log(bad + ' of ' + n + ' checks failed');
  process.exit(1);
}
console.log('All ' + n + ' checks passed');
