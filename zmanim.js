// Halachic times (zmanim) for a place and a day, calculated in the browser from the position of the sun, with no network and no data file.
// The position comes from the public-domain NOAA solar equations (the same ones as the NOAA solar calculator). Every time says which
// opinion it uses, because customs differ: a "proportional hour" (shaah zmanit) is one twelfth of the day from sunrise to sunset (the Gra),
// or from 72 minutes before sunrise to 72 minutes after sunset (the Magen Avraham). Times are for convenience and are not a ruling.
// In node this file exports the functions for the tests (scripts/zmanim-test.mjs).
(function (root) {
  'use strict';

  var RAD = Math.PI / 180,
    DEG = 180 / Math.PI;

  function julianDay(y, m0, d) {
    // julian day number of 12:00 UTC on that civil date
    var Y = y,
      M = m0 + 1;
    if (M <= 2) {
      Y -= 1;
      M += 12;
    }
    var A = Math.floor(Y / 100),
      B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (Y + 4716)) + Math.floor(30.6001 * (M + 1)) + d + B - 1524.5 + 0.5;
  }
  // solar declination (degrees) and the equation of time (minutes) at a julian day
  function sun(jd) {
    var t = (jd - 2451545) / 36525,
      l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360,
      m = 357.52911 + t * (35999.05029 - 0.0001537 * t),
      e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t),
      c =
        Math.sin(m * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
        Math.sin(2 * m * RAD) * (0.019993 - 0.000101 * t) +
        Math.sin(3 * m * RAD) * 0.000289,
      trueLong = l0 + c,
      omega = 125.04 - 1934.136 * t,
      lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD),
      eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60,
      eps = eps0 + 0.00256 * Math.cos(omega * RAD),
      decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) * DEG,
      y = Math.pow(Math.tan((eps * RAD) / 2), 2),
      eq =
        4 *
        DEG *
        (y * Math.sin(2 * l0 * RAD) -
          2 * e * Math.sin(m * RAD) +
          4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) -
          0.5 * y * y * Math.sin(4 * l0 * RAD) -
          1.25 * e * e * Math.sin(2 * m * RAD));
    return { decl: decl, eq: eq };
  }
  // solar noon and the hour angle at which the sun is `zenith` degrees from straight up, in minutes after 00:00 UTC of the civil date
  // (the date as it is at that place, so a result can be negative or past 1440 far from Greenwich). Null when the sun never gets there
  function at(y, m0, d, lat, lon, zenith) {
    var jd = julianDay(y, m0, d) - lon / 360,
      s = sun(jd),
      noon = 720 - 4 * lon - s.eq;
    // a second pass with the sun's position at solar noon itself
    s = sun(jd + (noon - 720 + 4 * lon) / 1440);
    noon = 720 - 4 * lon - s.eq;
    var cosH =
      Math.cos(zenith * RAD) / (Math.cos(lat * RAD) * Math.cos(s.decl * RAD)) -
      Math.tan(lat * RAD) * Math.tan(s.decl * RAD);
    if (cosH < -1 || cosH > 1) return { noon: noon, hour: null };
    return { noon: noon, hour: DEG * Math.acos(cosH) };
  }
  function toDate(y, m0, d, minutes) {
    return new Date(Date.UTC(y, m0, d) + Math.round(minutes * 60000));
  }
  // the rising (before: true) or setting time of the sun at that zenith angle, as a Date, or null
  function event(y, m0, d, lat, lon, zenith, rising) {
    var r = at(y, m0, d, lat, lon, zenith);
    if (r.hour === null) return null;
    return toDate(y, m0, d, r.noon + (rising ? -4 : 4) * r.hour);
  }

  // refraction and the size of the sun's disc put the top edge of the sun on the horizon at 90.833 degrees from straight up
  var HORIZON = 90.833;

  // all the times for one civil date at a place. lat north and lon east are in degrees. Every value is a Date or null (the sun does not
  // rise or set, or the angle is never reached, for instance in the far north in summer)
  function zmanim(y, m0, d, lat, lon) {
    var sunrise = event(y, m0, d, lat, lon, HORIZON, true),
      sunset = event(y, m0, d, lat, lon, HORIZON, false),
      noon = toDate(y, m0, d, at(y, m0, d, lat, lon, HORIZON).noon),
      out = {
        alos: event(y, m0, d, lat, lon, 90 + 16.1, true),
        misheyakir: event(y, m0, d, lat, lon, 90 + 11.5, true),
        sunrise: sunrise,
        chatzot: sunrise && sunset ? new Date((sunrise.getTime() + sunset.getTime()) / 2) : noon,
        sunset: sunset,
        tzeit: event(y, m0, d, lat, lon, 90 + 8.5, false),
      };
    if (sunrise && sunset) {
      var min = 60000,
        gra = (sunset.getTime() - sunrise.getTime()) / 12,
        mgaStart = sunrise.getTime() - 72 * min,
        mga = (sunset.getTime() + 72 * min - mgaStart) / 12;
      out.shemaMga = new Date(mgaStart + 3 * mga);
      out.shemaGra = new Date(sunrise.getTime() + 3 * gra);
      out.tefillaGra = new Date(sunrise.getTime() + 4 * gra);
      out.minchaGedola = new Date(sunrise.getTime() + 6.5 * gra);
      out.minchaKetana = new Date(sunrise.getTime() + 9.5 * gra);
      out.plag = new Date(sunrise.getTime() + 10.75 * gra);
      out.candles = new Date(sunset.getTime() - 18 * min);
      out.tzeitRt = new Date(sunset.getTime() + 72 * min);
    }
    return out;
  }

  // the list shown to people: key, label (which says the opinion), and how to round. A deadline (the last time to do something) is rounded
  // down to the minute and a start rounded up, so nobody is told they have a minute they do not have
  var LIST = [
    { key: 'alos', label: 'Dawn (alot hashachar), sun 16.1° below the horizon', round: 'up' },
    {
      key: 'misheyakir',
      label: 'Earliest tallit and tefillin (misheyakir), sun 11.5° below the horizon',
      round: 'up',
    },
    { key: 'sunrise', label: 'Sunrise (hanetz)', round: 'nearest' },
    {
      key: 'shemaMga',
      label:
        'Last time for the morning Shema, Magen Avraham (hours from 72 minutes before sunrise)',
      round: 'down',
    },
    {
      key: 'shemaGra',
      label: 'Last time for the morning Shema, Gra (hours from sunrise)',
      round: 'down',
    },
    { key: 'tefillaGra', label: 'Last time for the morning Amidah, Gra', round: 'down' },
    {
      key: 'chatzot',
      label: 'Midday (chatzot), halfway between sunrise and sunset',
      round: 'nearest',
    },
    { key: 'minchaGedola', label: 'Earliest Mincha (mincha gedola), 6.5 hours', round: 'up' },
    { key: 'minchaKetana', label: 'Mincha ketana, 9.5 hours', round: 'up' },
    { key: 'plag', label: 'Plag hamincha, 10.75 hours', round: 'nearest' },
    {
      key: 'candles',
      label: 'Candle lighting, 18 minutes before sunset (many places keep 20 or 40)',
      round: 'down',
      onlyFriday: true,
    },
    { key: 'sunset', label: 'Sunset (shkiah)', round: 'down' },
    {
      key: 'tzeit',
      label: 'Nightfall (tzeit hakochavim), sun 8.5° below the horizon',
      round: 'up',
    },
    { key: 'tzeitRt', label: 'Nightfall, Rabbeinu Tam (72 minutes after sunset)', round: 'up' },
  ];
  // a Date as hh:mm in a time zone (an IANA name such as Asia/Jerusalem), rounded the way the list says
  function clock(date, tz, round) {
    var ms = date.getTime(),
      rounded =
        round === 'up'
          ? Math.ceil(ms / 60000) * 60000
          : round === 'down'
            ? Math.floor(ms / 60000) * 60000
            : Math.round(ms / 60000) * 60000;
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(rounded));
  }

  // places to pick from, so nobody has to look up coordinates (these are the centres of the cities, to two decimals, and their IANA time zones)
  var PLACES = [
    ['Jerusalem', 31.77, 35.21, 'Asia/Jerusalem'],
    ['Tel Aviv', 32.08, 34.78, 'Asia/Jerusalem'],
    ['Haifa', 32.79, 34.99, 'Asia/Jerusalem'],
    ['Beersheba', 31.25, 34.79, 'Asia/Jerusalem'],
    ['Safed (Tzfat)', 32.96, 35.5, 'Asia/Jerusalem'],
    ['Tiberias', 32.79, 35.53, 'Asia/Jerusalem'],
    ['Bnei Brak', 32.08, 34.83, 'Asia/Jerusalem'],
    ['New York', 40.71, -74.01, 'America/New_York'],
    ['Lakewood, NJ', 40.1, -74.22, 'America/New_York'],
    ['Monsey, NY', 41.11, -74.07, 'America/New_York'],
    ['Baltimore', 39.29, -76.61, 'America/New_York'],
    ['Washington, DC', 38.91, -77.04, 'America/New_York'],
    ['Philadelphia', 39.95, -75.17, 'America/New_York'],
    ['Boston', 42.36, -71.06, 'America/New_York'],
    ['Miami', 25.76, -80.19, 'America/New_York'],
    ['Atlanta', 33.75, -84.39, 'America/New_York'],
    ['Cleveland', 41.5, -81.69, 'America/New_York'],
    ['Detroit', 42.33, -83.05, 'America/Detroit'],
    ['Chicago', 41.88, -87.63, 'America/Chicago'],
    ['Houston', 29.76, -95.37, 'America/Chicago'],
    ['Dallas', 32.78, -96.8, 'America/Chicago'],
    ['Denver', 39.74, -104.99, 'America/Denver'],
    ['Phoenix', 33.45, -112.07, 'America/Phoenix'],
    ['Los Angeles', 34.05, -118.24, 'America/Los_Angeles'],
    ['San Francisco', 37.77, -122.42, 'America/Los_Angeles'],
    ['Seattle', 47.61, -122.33, 'America/Los_Angeles'],
    ['Toronto', 43.65, -79.38, 'America/Toronto'],
    ['Montreal', 45.5, -73.57, 'America/Toronto'],
    ['Vancouver', 49.28, -123.12, 'America/Vancouver'],
    ['Mexico City', 19.43, -99.13, 'America/Mexico_City'],
    ['Buenos Aires', -34.6, -58.38, 'America/Argentina/Buenos_Aires'],
    ['São Paulo', -23.55, -46.63, 'America/Sao_Paulo'],
    ['London', 51.51, -0.13, 'Europe/London'],
    ['Manchester', 53.48, -2.24, 'Europe/London'],
    ['Dublin', 53.35, -6.26, 'Europe/Dublin'],
    ['Paris', 48.86, 2.35, 'Europe/Paris'],
    ['Antwerp', 51.22, 4.4, 'Europe/Brussels'],
    ['Amsterdam', 52.37, 4.9, 'Europe/Amsterdam'],
    ['Zurich', 47.38, 8.54, 'Europe/Zurich'],
    ['Vienna', 48.21, 16.37, 'Europe/Vienna'],
    ['Budapest', 47.5, 19.04, 'Europe/Budapest'],
    ['Prague', 50.08, 14.44, 'Europe/Prague'],
    ['Berlin', 52.52, 13.4, 'Europe/Berlin'],
    ['Rome', 41.9, 12.5, 'Europe/Rome'],
    ['Madrid', 40.42, -3.7, 'Europe/Madrid'],
    ['Moscow', 55.76, 37.62, 'Europe/Moscow'],
    ['Istanbul', 41.01, 28.98, 'Europe/Istanbul'],
    ['Johannesburg', -26.2, 28.05, 'Africa/Johannesburg'],
    ['Cape Town', -33.92, 18.42, 'Africa/Johannesburg'],
    ['Melbourne', -37.81, 144.96, 'Australia/Melbourne'],
    ['Sydney', -33.87, 151.21, 'Australia/Sydney'],
    ['Perth', -31.95, 115.86, 'Australia/Perth'],
    ['Auckland', -36.85, 174.76, 'Pacific/Auckland'],
    ['Hong Kong', 22.32, 114.17, 'Asia/Hong_Kong'],
    ['Singapore', 1.35, 103.82, 'Asia/Singapore'],
    ['Mumbai', 19.08, 72.88, 'Asia/Kolkata'],
  ].map(function (p) {
    return { name: p[0], lat: p[1], lon: p[2], tz: p[3] };
  });
  // whether a time zone name is one this browser knows
  function validZone(tz) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
      return typeof tz === 'string' && tz.length > 0;
    } catch (e) {
      return false;
    }
  }
  // the civil date [year, month0, day] right now in a time zone
  function today(tz, now) {
    var parts = {};
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(now || new Date())
      .forEach(function (p) {
        parts[p.type] = Number(p.value);
      });
    return [parts.year, parts.month - 1, parts.day];
  }

  var api = {
    zmanim: zmanim,
    LIST: LIST,
    PLACES: PLACES,
    clock: clock,
    today: today,
    validZone: validZone,
    julianDay: julianDay,
    HORIZON: HORIZON,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_ZMANIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
