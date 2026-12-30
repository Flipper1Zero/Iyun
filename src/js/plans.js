// learning plans (lrn-09): a tractate, a start day and a pace give a day by day schedule, a siyum date and an honest read of how far ahead or behind the learner is, pure logic without the dom, storage and the clock are passed in, plans stay on this device (iyun.plans.v1, in cloud.js LOCAL_PRIVATE)
(function (root) {
  'use strict';
  var calendar = root.IYUN_CALENDAR || (typeof module === 'object' && module.exports ? require('./jewish-calendar.js') : null);
  var KEY = 'iyun.plans.v1',
    MAX_PLANS = 20,
    MAX_PER_DAY = 8,
    NAME_MAX = 60;

  function isDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return false;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3]),
      d = new Date(t);
    return (
      d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
    );
  }
  function dayNumber(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5);
  }
  function dateOf(n) {
    return new Date(n * 864e5).toISOString().slice(0, 10);
  }
  // 0 is sunday, shabbos is 6
  function weekday(n) {
    return new Date(n * 864e5).getUTCDay();
  }
  // amud number 0 is 2a, 1 is 2b, 2 is 3a
  function labelOf(i) {
    return 2 + Math.floor(i / 2) + (i % 2 ? 'b' : 'a');
  }
  function indexOf(label) {
    var m = /^(\d+)([ab])$/.exec(label || '');
    return m && +m[1] >= 2 ? (+m[1] - 2) * 2 + (m[2] === 'b' ? 1 : 0) : -1;
  }
  // every tractate opens on 2a except tamid, which runs on from the ones printed before it
  var FIRST = { Tamid: '25b' };
  function firstOf(tractate) {
    return FIRST[tractate] || '2a';
  }
  // the number after the tractate's last amud
  function endOf(p, total) {
    return indexOf(firstOf(p.tractate)) + total;
  }
  function clean(p, total) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    var perDay = Math.floor(Number(p.perDay));
    if (typeof p.id !== 'string' || !p.id || p.id.length > 40) return null;
    if (typeof p.tractate !== 'string' || !p.tractate || p.tractate.length > 40) return null;
    if (!isDate(p.start)) return null;
    if (!(perDay >= 1 && perDay <= MAX_PER_DAY)) return null;
    var from = indexOf(p.from || '2a');
    if (from < 0 || (total && from >= endOf(p, total))) return null;
    from = Math.max(from, indexOf(firstOf(p.tractate)));
    return {
      id: p.id,
      name: String(p.name || '').slice(0, NAME_MAX),
      tractate: p.tractate,
      from: labelOf(from),
      start: p.start,
      perDay: perDay,
      skipShabbat: p.skipShabbat !== false,
      skipYomTov: p.skipYomTov === true,
      region: p.region === 'israel' ? 'israel' : 'diaspora',
    };
  }
  // the study days of a plan, counted from its start date, a skipped day carries no portion
  function studyDay(p, day) {
    if (p.skipShabbat && weekday(day) === 6) return false;
    if (p.skipYomTov && calendar) {
      var d = new Date(day * 864e5);
      if (calendar.isYomTov(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), p.region)) return false;
    }
    return true;
  }
  // study days from the start up to and including the given day
  function studyDaysThrough(p, today) {
    var a = dayNumber(p.start),
      n = 0;
    for (var d = a; d <= today; d++) if (studyDay(p, d)) n++;
    return n;
  }
  // the portion planned for one calendar day, null when the day is before the start, a skipped day or past the end
  function portionOn(p, total, date) {
    p = clean(p, total);
    if (!p) return null;
    var day = dayNumber(date),
      a = dayNumber(p.start);
    if (day < a || !studyDay(p, day)) return null;
    var k = studyDaysThrough(p, day) - 1,
      first = indexOf(p.from) + k * p.perDay,
      end = endOf(p, total);
    if (first >= end) return null;
    var last = Math.min(first + p.perDay, end) - 1;
    return { first: labelOf(first), last: labelOf(last), count: last - first + 1 };
  }
  // the day the last amud is planned for
  function siyumDate(p, total) {
    p = clean(p, total);
    if (!p) return null;
    var left = endOf(p, total) - indexOf(p.from),
      days = Math.ceil(left / p.perDay),
      day = dayNumber(p.start),
      seen = 0;
    while (true) {
      if (studyDay(p, day)) seen++;
      if (seen >= days) return dateOf(day);
      day++;
    }
  }
  // how the learner stands against the plan on a given day, only amudim inside the plan range count. Today's own portion is neither owed yet nor counted as being ahead
  function standing(p, total, learned, date) {
    p = clean(p, total);
    if (!p) return null;
    var from = indexOf(p.from),
      end = endOf(p, total),
      day = dayNumber(date),
      due = 0;
    // today's own portion is not owed until the day is over
    if (day > dayNumber(p.start))
      due = Math.min(studyDaysThrough(p, day - 1) * p.perDay, end - from);
    var seen = new Set();
    (Array.isArray(learned) ? learned : []).forEach(function (l) {
      var i = indexOf(l);
      if (i >= from && i < end) seen.add(i);
    });
    var done = seen.size;
    var left = end - from - done;
    var today = day < dayNumber(p.start) ? 0 : Math.min(studyDaysThrough(p, day) * p.perDay, end - from);
    var ahead = done < due ? done - due : Math.max(0, done - today);
    return { due: due, done: done, left: left, ahead: ahead };
  }
  // a gentler pace that still finishes on the original day, null when it would be more than the largest allowed
  function catchUpPace(p, total, learned, date) {
    p = clean(p, total);
    if (!p) return null;
    var end = dayNumber(siyumDate(p, total)),
      day = Math.max(dayNumber(date), dayNumber(p.start));
    if (day > end) return null;
    var days = 0;
    for (var d = day; d <= end; d++) if (studyDay(p, d)) days++;
    var s = standing(p, total, learned, date),
      need = days ? Math.ceil(s.left / days) : s.left;
    return need >= 1 && need <= MAX_PER_DAY ? need : null;
  }
  // report actual gaps, even when later marks balance the count or the planned finish is already past
  function remaining(p, total, learned, date) {
    p = clean(p, total);
    if (!p || !Number.isSafeInteger(total) || total <= 0 || !isDate(date)) return null;
    var done = new Set((Array.isArray(learned) ? learned : []).map(indexOf));
    var first = null, count = 0;
    for (var i = indexOf(p.from); i < endOf(p, total); i++) {
      if (done.has(i)) continue;
      if (!first) first = labelOf(i);
      count++;
    }
    if (!count) return { count: 0, first: null, finish: null };
    var days = Math.ceil(count / p.perDay);
    var day = Math.max(dayNumber(date), dayNumber(p.start));
    while (days) {
      if (studyDay(p, day)) days--;
      if (days) day++;
    }
    return { count: count, first: first, finish: dateOf(day) };
  }
  function load(storage) {
    var list;
    try {
      list = JSON.parse(storage.getItem(KEY) || '[]');
    } catch (e) {
      list = [];
    }
    if (!Array.isArray(list)) list = [];
    return list
      .map(function (p) {
        return clean(p);
      })
      .filter(Boolean)
      .slice(0, MAX_PLANS);
  }
  function save(storage, list) {
    storage.setItem(KEY, JSON.stringify(list.slice(0, MAX_PLANS)));
  }
  // which field keeps a plan from being saved, and why
  function problem(p, total) {
    var from = indexOf(p.from || '2a');
    if (from < 0) return { field: 'from', why: 'Write the start as a daf and its side, such as 2a or 15b.' };
    if (total && from >= endOf(p, total))
      return { field: 'from', why: 'This tractate ends at ' + labelOf(endOf(p, total) - 1) + '. Choose an earlier start.' };
    if (!isDate(p.start)) return { field: 'start', why: 'Choose the day to start.' };
    return { field: '', why: 'The plan is not complete. Check the start amud and the date.' };
  }
  function add(storage, plan, total) {
    var list = load(storage),
      c = clean(plan, total);
    if (!c) return Object.assign({ ok: false }, problem(plan || {}, total));
    if (list.length >= MAX_PLANS)
      return { ok: false, why: 'You can keep up to ' + MAX_PLANS + ' plans.' };
    if (
      list.some(function (x) {
        return x.id === c.id;
      })
    )
      return { ok: false, why: 'That plan already exists.' };
    list.push(c);
    save(storage, list);
    return { ok: true, plan: c };
  }
  // a plan just removed, put back as it was
  function restore(storage, plan) {
    var list = load(storage);
    if (
      list.length < MAX_PLANS &&
      !list.some(function (p) {
        return p.id === plan.id;
      })
    )
      save(storage, list.concat(plan));
  }
  function remove(storage, id) {
    save(
      storage,
      load(storage).filter(function (p) {
        return p.id !== id;
      })
    );
  }
  var api = {
    KEY: KEY,
    MAX_PER_DAY: MAX_PER_DAY,
    isDate: isDate,
    labelOf: labelOf,
    indexOf: indexOf,
    firstOf: firstOf,
    clean: clean,
    portionOn: portionOn,
    siyumDate: siyumDate,
    standing: standing,
    remaining: remaining,
    catchUpPace: catchUpPace,
    load: load,
    add: add,
    restore: restore,
    remove: remove,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_PLANS = api;
})(typeof window !== 'undefined' ? window : globalThis);
