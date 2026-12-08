// Two daily cycles that are plain arithmetic, so they need no calendar file: Nach Yomi (one chapter of Nevi'im or Ketuvim a day)
// and Amud Yomi (one amud of the Bavli a day, the Dirshu cycle). The start dates, the order and the counts below are facts about
// those cycles, taken from the BSD-2-Clause @hebcal/learning package (Copyright (c) hebcal), which publishes the same schedules.
// Checked against its own documented examples in scripts/cycles-test.mjs. In node this file exports the functions for the tests.
//
// BSD 2-Clause License, Copyright (c) 2026, hebcal (https://github.com/hebcal/hebcal-learning). Redistribution and use in source and
// binary forms, with or without modification, are permitted provided that the following conditions are met: 1. Redistributions of source
// code must retain the above copyright notice, this list of conditions and the following disclaimer. 2. Redistributions in binary form
// must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other
// materials provided with the distribution. THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS
// OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
// ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
// EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
// PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
// (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH
// DAMAGE.
(function (root) {
  'use strict';
  // Nach Yomi: began 1 November 2007, 742 chapters in this order, then starts again. No skipped days.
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
  // Amud Yomi (Dirshu): began 16 October 2023, one amud a day through Shas as printed (5,406 amudim, starting each tractate at 2a),
  // then starts again at Berachot 2a.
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
  // m is the month 0-11, as in Date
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
        return {
          tractate: SITE_NAME[name] || name,
          cycleName: name,
          daf: 2 + Math.floor(n / 2),
          side: n % 2 ? 'b' : 'a',
          // Shekalim, Kinnim and Midot are in the cycle but not among the Bavli tractates this site has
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
