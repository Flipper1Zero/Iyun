// monthly tehillim page: today's hebrew day comes from the built-in calendar, the last day of a short month is found by looking at tomorrow, nothing is stored or sent
(function () {
  'use strict';
  var T = window.IYUN_TEHILLIM,
    C = window.IYUN_CALENDAR;
  function $(id) {
    return document.getElementById(id);
  }
  function show(day, last) {
    var p = T.forDay(day, last);
    $('th-pick').textContent = 'Day ' + day + ': ' + T.describe(p) + '.';
    $('th-pick-open').href = T.link(p);
  }
  var now = new Date(),
    h = C.hebrewDate(now.getFullYear(), now.getMonth(), now.getDate()),
    t = C.hebrewDate(now.getFullYear(), now.getMonth(), now.getDate() + 1),
    last = t.day === 1,
    p = T.forDay(h.day, last),
    sel = $('th-day');
  $('th-today').textContent =
    'Today is day ' + h.day + ' of ' + h.month + ': ' + T.describe(p) + '.';
  $('th-open').href = T.link(p);
  for (var d = 1; d <= 30; d++) {
    var o = document.createElement('option');
    o.value = String(d);
    o.textContent = String(d);
    sel.appendChild(o);
  }
  sel.value = String(h.day);
  sel.addEventListener('change', function () {
    show(Number(sel.value), false);
  });
  show(h.day, last);
})();
