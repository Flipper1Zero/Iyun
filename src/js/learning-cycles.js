// two daily cycles that are plain arithmetic, so they need no calendar file: nach yomi (one chapter of nevi'im or ketuvim a day) and amud yomi (one amud of the bavli a day, the dirshu cycle), the start dates, the order and the counts below are facts about those cycles, taken from the BSD-2-Clause @hebcal/learning package (copyright (c) hebcal), which publishes the same schedules, checked against its own documented examples in scripts/cycles-test.mjs, in node this file exports the functions for the tests
//
// bsd 2-Clause license, copyright (c) 2026, hebcal (https://github.com/hebcal/hebcal-learning), redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met: 1, redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer, 2, redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution, this software is provided by the copyright holders and contributors "AS IS" and any express or implied warranties, including, but not limited to, the implied warranties of merchantability and fitness for a particular purpose are disclaimed, in no event shall the copyright holder or contributors be liable for any direct, indirect, incidental, special, exemplary, or consequential damages (including, but not limited to, procurement of substitute goods or services; loss of use, data, or profits; or business interruption) however caused and on any theory of liability, whether in contract, strict liability, or tort (including negligence or otherwise) arising in any way out of the use of this software, even if advised of the possibility of such damage
(function (root) {
  'use strict';
  // nach yomi: began 1 november 2007, 742 chapters in this order, then starts again, no skipped days
  var NACH = [
    ['Joshua', 24],
    ['Judges', 21],
    ['I Samuel', 31],
    ['II Samuel', 24],
    ['I Kings', 22],
    ['II Kings', 25],
    ['Isaiah', 66],
    ['Jeremiah', 52],
    ['Ezekiel', 48],
    ['Hosea', 14],
    ['Joel', 4],
    ['Amos', 9],
    ['Obadiah', 1],
    ['Jonah', 4],
    ['Micah', 7],
    ['Nachum', 3],
    ['Habakkuk', 3],
    ['Zephaniah', 3],
    ['Haggai', 2],
    ['Zechariah', 14],
    ['Malachi', 3],
    ['Psalms', 150],
    ['Proverbs', 31],
    ['Job', 42],
    ['Song of Songs', 8],
    ['Ruth', 4],
    ['Lamentations', 5],
    ['Ecclesiastes', 12],
    ['Esther', 10],
    ['Daniel', 12],
    ['Ezra', 10],
    ['Nehemiah', 13],
    ['I Chronicles', 29],
    ['II Chronicles', 36],
  ];
  var NACH_START = Date.UTC(2007, 10, 1);
  // amud yomi (dirshu): began 16 october 2023, one amud a day through shas as printed (5,406 amudim, starting at 2a except for the three that run on from meilah), then starts again at berachot 2a
  var SHAS = [
    ['Berachot', 125],
    ['Shabbat', 312],
    ['Eruvin', 207],
    ['Pesachim', 240],
    ['Shekalim', 42],
    ['Yoma', 173],
    ['Sukkah', 110],
    ['Beitzah', 78],
    ['Rosh Hashana', 67],
    ['Taanit', 59],
    ['Megillah', 61],
    ['Moed Katan', 55],
    ['Chagigah', 51],
    ['Yevamot', 242],
    ['Ketubot', 222],
    ['Nedarim', 180],
    ['Nazir', 130],
    ['Sotah', 96],
    ['Gitin', 178],
    ['Kiddushin', 162],
    ['Baba Kamma', 236],
    ['Baba Metzia', 235],
    ['Baba Batra', 350],
    ['Sanhedrin', 224],
    ['Makkot', 46],
    ['Shevuot', 96],
    ['Avodah Zarah', 150],
    ['Horayot', 25],
    ['Zevachim', 238],
    ['Menachot', 217],
    ['Chullin', 281],
    ['Bechorot', 119],
    ['Arachin', 65],
    ['Temurah', 65],
    ['Keritot', 54],
    ['Meilah', 41],
    ['Kinnim', 6],
    ['Tamid', 17],
    ['Midot', 8],
    ['Niddah', 143],
  ];
  // meilah ends on 22a, and the small tractates printed after it carry its numbers on: kinnim 22b to 25a, tamid 25b to 33b, midot 34a to 37b. Counted here in amudim after 2a
  var OFFSET = { Kinnim: 41, Tamid: 47, Midot: 64 };
  var AMUD_START = Date.UTC(2023, 9, 16);
  // the cycle's tractate names where this site spells them differently
  var SITE_NAME = {
    Berachot: 'Berakhot',
    'Rosh Hashana': 'Rosh Hashanah',
    Gitin: 'Gittin',
    'Baba Kamma': 'Bava Kamma',
    'Baba Metzia': 'Bava Metzia',
    'Baba Batra': 'Bava Batra',
    Bechorot: 'Bekhorot',
    Arachin: 'Arakhin',
  };
  var TOTAL_CHAPTERS = NACH.reduce(function (n, b) {
      return n + b[1];
    }, 0),
    TOTAL_AMUDIM = SHAS.reduce(function (n, t) {
      return n + t[1];
    }, 0);
  // whole days since a start date, counting calendar days in the reader's own time zone (a date made from y, m, d, no clock time)
  function daysSince(start, y, m, d) {
    return Math.round((Date.UTC(y, m, d) - start) / 864e5);
  }
  // m is the month 0-11, as in date
  function nachYomi(y, m, d) {
    var n = daysSince(NACH_START, y, m, d);
    if (n < 0) return null;
    n %= TOTAL_CHAPTERS;
    for (var i = 0; i < NACH.length; i++) {
      if (n < NACH[i][1]) return { book: NACH[i][0], chapter: n + 1 };
      n -= NACH[i][1];
    }
    return null;
  }
  function amudYomi(y, m, d) {
    var n = daysSince(AMUD_START, y, m, d);
    if (n < 0) return null;
    n %= TOTAL_AMUDIM;
    for (var i = 0; i < SHAS.length; i++) {
      if (n < SHAS[i][1]) {
        var name = SHAS[i][0];
        n += OFFSET[name] || 0;
        return {
          tractate: SITE_NAME[name] || name,
          cycleName: name,
          daf: 2 + Math.floor(n / 2),
          side: n % 2 ? 'b' : 'a',
          // shekalim, kinnim and midot are in the cycle but not among the bavli tractates this site has
          onSite: ['Shekalim', 'Kinnim', 'Midot'].indexOf(name) < 0,
        };
      }
      n -= SHAS[i][1];
    }
    return null;
  }
  var api = {
    nachYomi: nachYomi,
    amudYomi: amudYomi,
    TOTAL_CHAPTERS: TOTAL_CHAPTERS,
    TOTAL_AMUDIM: TOTAL_AMUDIM,
    NACH: NACH,
    SHAS: SHAS,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_CYCLES = api;
})(typeof window !== 'undefined' ? window : globalThis);
