// monthly tehillim (daily cycle): the common printed division of the 150 psalms over the days of the hebrew month, in a month of 29 days the readings of the 29th and 30th are joined on the 29th, the table is the usual one found in printed siddurim and is waiting for a person who knows it to confirm it (docs/implementation/HANDOFF.md), pure logic without the dom
(function (root) {
  'use strict';
  // [first chapter, last chapter], day 25 and 26 split chapter 119 at verse 96 and 97
  var STARTS = [
    1, 10, 18, 23, 29, 35, 39, 44, 49, 55, 60, 66, 69, 72, 77, 79, 83, 88, 90, 97, 104, 106, 108,
    113, 119, 119, 120, 135, 140, 145,
  ];
  var ENDS = [
    9, 17, 22, 28, 34, 38, 43, 48, 54, 59, 65, 68, 71, 76, 78, 82, 87, 89, 96, 103, 105, 107, 112,
    118, 119, 119, 134, 139, 144, 150,
  ];
  var PARTS = { 25: { fromVerse: 1, toVerse: 96 }, 26: { fromVerse: 97, toVerse: 176 } };

  function one(day) {
    var p = {
      day: day,
      from: STARTS[day - 1],
      to: ENDS[day - 1],
      fromVerse: null,
      toVerse: null,
    };
    if (PARTS[day]) {
      p.fromVerse = PARTS[day].fromVerse;
      p.toVerse = PARTS[day].toVerse;
    }
    return p;
  }
  // day is the day of the hebrew month (1 to 30), lastDay is true when the month has no 30th day and this is the 29th
  function forDay(day, lastDay) {
    day = Math.floor(Number(day));
    if (!(day >= 1 && day <= 30)) return null;
    var a = one(day);
    if (day === 29 && lastDay) {
      var b = one(30);
      a.to = b.to;
      a.joined = true;
    }
    return a;
  }
  function describe(p) {
    if (!p) return '';
    if (p.fromVerse) return 'Psalm ' + p.from + ', verses ' + p.fromVerse + ' to ' + p.toVerse;
    return p.from === p.to ? 'Psalm ' + p.from : 'Psalms ' + p.from + ' to ' + p.to;
  }
  function link(p) {
    return p ? 'book.html?name=Tehillim&category=Tanach&ref=' + p.from + (p.fromVerse ? '&seg=' + p.fromVerse : '') : '';
  }
  // every chapter once and in order, used by the tests
  function covered() {
    var out = [];
    for (var d = 1; d <= 30; d++) {
      var p = one(d);
      for (var c = p.from; c <= p.to; c++)
        if (!out.length || out[out.length - 1] !== c) out.push(c);
    }
    return out;
  }
  var api = { forDay: forDay, describe: describe, link: link, covered: covered };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_TEHILLIM = api;
})(typeof window !== 'undefined' ? window : globalThis);
