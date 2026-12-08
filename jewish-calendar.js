// Holidays, fasts, Rosh Chodesh and the Omer count for any civil date, worked out in the browser from the built-in Hebrew calendar
// (Intl, no calendar file and no network). The dates are for the diaspora (two days of yom tov), and a day runs from midnight, so
// the evening that starts a holiday belongs to the day before. Fasts that fall on Shabbat are moved the way the halacha moves them.
// In node this file exports the functions for the tests (scripts/calendar-test.mjs).
(function (root) {
  'use strict';

  var FORMAT = new Intl.DateTimeFormat('en-u-ca-hebrew', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  var cache = {},
    cached = 0;

  // y, m0 (0-11), d are the civil date. month is the English name, "Adar" in a plain year and "Adar I" or "Adar II" in a leap year
  function hebrewDate(y, m0, d) {
    var ms = Date.UTC(y, m0, d, 12);
    if (cache[ms]) return cache[ms];
    var out = { weekday: new Date(ms).getUTCDay(), ms: ms };
    FORMAT.formatToParts(new Date(ms)).forEach(function (p) {
      if (p.type === 'day') out.day = Number(p.value);
      else if (p.type === 'month') out.month = p.value;
      else if (p.type === 'year') out.year = Number(p.value);
    });
    if (cached++ > 4000) {
      cache = {};
      cached = 0;
    }
    cache[ms] = out;
    return out;
  }
  function shift(y, m0, d, n) {
    var t = new Date(Date.UTC(y, m0, d + n, 12));
    return [t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()];
  }
  function at(y, m0, d, n) {
    var s = shift(y, m0, d, n);
    return hebrewDate(s[0], s[1], s[2]);
  }
  // the Omer is counted on the evening before, so "day N" here is the daytime that follows that count
  function omerDay(h) {
    if (h.month === 'Nisan' && h.day >= 16) return h.day - 15;
    if (h.month === 'Iyar') return 15 + h.day;
    if (h.month === 'Sivan' && h.day <= 5) return 44 + h.day;
    return 0;
  }

  function observances(y, m0, d) {
    var h = hebrewDate(y, m0, d),
      out = [],
      m = h.month,
      n = h.day;
    if (m === 'Tishri') {
      if (n === 1 || n === 2) out.push('Rosh Hashanah');
      if (n === 10) out.push('Yom Kippur');
      if (n === 15 || n === 16) out.push('Sukkot');
      if (n >= 17 && n <= 20) out.push('Chol HaMoed Sukkot');
      if (n === 21) out.push('Hoshana Rabbah');
      if (n === 22) out.push('Shemini Atzeret');
      if (n === 23) out.push('Simchat Torah');
      // Tzom Gedaliah is the 3rd, or the 4th when the 3rd is Shabbat
      if ((n === 3 && h.weekday !== 6) || (n === 4 && h.weekday === 0))
        out.push('Fast of Gedaliah');
    }
    if (m === 'Kislev' && n >= 25) out.push('Chanukah, day ' + (n - 24));
    if (m === 'Tevet') {
      var kislev30 = at(y, m0, d, -n).day === 30; // the day before the 1st of Tevet is the last of Kislev
      if (n <= (kislev30 ? 2 : 3)) out.push('Chanukah, day ' + (n + (kislev30 ? 6 : 5)));
      if (n === 10) out.push('Fast of the Tenth of Tevet');
    }
    if (m === 'Shevat' && n === 15) out.push('Tu BiShvat');
    // Purim is in the last Adar: plain Adar in a regular year, Adar II in a leap year
    if (m === 'Adar II' || m === 'Adar') {
      if (n === 14) out.push('Purim');
      // Taanit Esther is the 13th, or the Thursday before when the 13th is Shabbat
      if ((n === 13 && h.weekday !== 6) || (n === 11 && h.weekday === 4))
        out.push('Fast of Esther');
    }
    if (m === 'Adar I' && n === 14) out.push('Purim Katan');
    if (m === 'Nisan') {
      if (n === 15 || n === 16) out.push('Pesach');
      if (n >= 17 && n <= 20) out.push('Chol HaMoed Pesach');
      if (n === 21 || n === 22) out.push('Pesach');
    }
    if (m === 'Iyar' && n === 18) out.push('Lag BaOmer');
    if (m === 'Sivan' && (n === 6 || n === 7)) out.push('Shavuot');
    if (m === 'Tamuz' && ((n === 17 && h.weekday !== 6) || (n === 18 && h.weekday === 0)))
      out.push('Fast of the 17th of Tamuz');
    if (m === 'Av' && ((n === 9 && h.weekday !== 6) || (n === 10 && h.weekday === 0)))
      out.push("Tisha B'Av");
    var o = omerDay(h);
    if (o) out.push('Day ' + o + ' of the Omer');
    // Rosh Chodesh is the 1st of a month (not Tishri), and the 30th of a month that has thirty days
    if (n === 1 && m !== 'Tishri') out.push('Rosh Chodesh ' + m);
    else if (n === 30) out.push('Rosh Chodesh (first of two days)');
    return out;
  }

  function label(y, m0, d) {
    var h = hebrewDate(y, m0, d);
    return h.day + ' ' + h.month + ' ' + h.year;
  }

  var api = { hebrewDate: hebrewDate, observances: observances, label: label };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_CALENDAR = api;
})(typeof window !== 'undefined' ? window : globalThis);
