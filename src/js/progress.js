// learning progress: where the reader stopped and which amudim of each tractate are learned lives in localStorage under iyun.progress.*, one key per tractate, so cloud.js syncs it, the servers require this file too, so both merge progress the same way
(function (root) {
  'use strict';
  var PREFIX = 'iyun.progress.';
  var LAST_KEY = PREFIX + 'last';
  var HISTORY_KEY = 'iyun.reading-history.v1';

  // "bava kamma" -> "bava-kamma", brachot + berakhot are the same tractate
  function slugFor(title) {
    var t = String(title || '').trim();
    if (/^(brachot|berachot)$/i.test(t)) t = 'Berakhot';
    return t
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }
  function keyFor(title) {
    return PREFIX + slugFor(title);
  }
  function emptyRecord(title) {
    return { title: title || '', total: 0, learned: {}, cleared: {} };
  }
  function isObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  // times more than this far ahead of the clock get pulled back, so a device w/ a wrong clock cant make its marks win every merge from then on
  var SKEW_MS = 5 * 60 * 1000,
    TITLE_MAX = 80;
  // how many amudim each tractate has. A total saved from the chapter list counted the amud where two chapters meet twice (Berakhot 133), and joining two devices keeps the larger number, so it is held to this
  var AMUDIM = { Berakhot: 125, Shabbat: 312, Eruvin: 207, Pesachim: 240, 'Rosh Hashanah': 67, Yoma: 173, Sukkah: 110, Beitzah: 78, Taanit: 59, Megillah: 61, 'Moed Katan': 55, Chagigah: 51, Yevamot: 242, Ketubot: 222, Nedarim: 180, Nazir: 130, Sotah: 96, Gittin: 178, Kiddushin: 162, 'Bava Kamma': 236, 'Bava Metzia': 235, 'Bava Batra': 350, Sanhedrin: 224, Makkot: 46, Shevuot: 96, 'Avodah Zarah': 150, Horayot: 25, Zevachim: 238, Menachot: 217, Chullin: 281, Bekhorot: 119, Arakhin: 65, Temurah: 65, Keritot: 54, Meilah: 41, Tamid: 17, Niddah: 143 };
  function cleanTime(at, now) {
    at = Number(at);
    if (!Number.isFinite(at) || at <= 0) return 0;
    return now ? Math.min(at, now + SKEW_MS) : at;
  }
  function cleanTitle(t) {
    return typeof t === 'string' ? t.slice(0, TITLE_MAX) : '';
  }
  // puts a stored value into the shape the rest of this file expects and drops anything else so a hand edited or half written value cannot break the page or grow the saved copy
  function cleanRecord(v, title, now) {
    var r = emptyRecord(cleanTitle(title));
    if (!isObject(v)) return r;
    if (cleanTitle(v.title)) r.title = cleanTitle(v.title);
    if (Number.isFinite(v.total) && v.total > 0) r.total = Math.min(Math.floor(v.total), AMUDIM[r.title] || 1000);
    ['learned', 'cleared'].forEach(function (side) {
      if (!isObject(v[side])) return;
      Object.keys(v[side]).forEach(function (amud) {
        var at = cleanTime(v[side][amud], now);
        if (/^\d{1,3}[ab]$/.test(amud) && at) r[side][amud] = at;
      });
    });
    // days on which an amud was gone over again (chazarah): { '2a': ['2026-12-01', '2026-12-09'] }, only present when there is one
    if (isObject(v.reviews)) {
      var days = {},
        count = 0;
      Object.keys(v.reviews).forEach(function (amud) {
        if (!/^\d{1,3}[ab]$/.test(amud) || !Array.isArray(v.reviews[amud]) || count >= 400) return;
        var list = cleanDays(v.reviews[amud]);
        if (list.length) {
          days[amud] = list;
          count++;
        }
      });
      if (count) r.reviews = days;
    }
    return r;
  }
  // review days: valid yyyy-mm-dd, no repeats, oldest first, the newest 12 kept
  var REVIEWS_KEPT = 12;
  function cleanDays(list) {
    var seen = {},
      out = [];
    list.forEach(function (d) {
      if (typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !seen[d]) {
        seen[d] = true;
        out.push(d);
      }
    });
    out.sort();
    return out.slice(-REVIEWS_KEPT);
  }
  function cleanLast(v, now) {
    if (!isObject(v) || !/^\d{1,3}[ab]$/.test(v.daf) || !cleanTitle(v.title)) return null;
    return { title: cleanTitle(v.title), daf: v.daf, at: cleanTime(v.at, now) };
  }

  // joins two copies of one tractate record, for every amud the newest action wins (marking it learned or clearing it), that is why clearing gets saved with a time too instead of just deleting the mark, servers use the same rule when two devices save at once
  function mergeRecords(a, b, now) {
    var x = cleanRecord(a, '', now),
      y = cleanRecord(b, '', now),
      out = emptyRecord(y.title || x.title);
    out.total = Math.max(x.total, y.total);
    var seen = {};
    [x, y].forEach(function (r) {
      Object.keys(r.learned)
        .concat(Object.keys(r.cleared))
        .forEach(function (amud) {
          seen[amud] = true;
        });
    });
    Object.keys(seen)
      .sort(function (p, q) {
        return amudOrder(p) - amudOrder(q);
      })
      .forEach(function (amud) {
        var on = Math.max(x.learned[amud] || 0, y.learned[amud] || 0),
          off = Math.max(x.cleared[amud] || 0, y.cleared[amud] || 0);
        if (on > off) out.learned[amud] = on;
        else out.cleared[amud] = off;
      });
    // review days from two devices are joined, so a review made on either one is kept
    var rv = {};
    [x, y].forEach(function (r) {
      Object.keys(r.reviews || {}).forEach(function (amud) {
        rv[amud] = (rv[amud] || []).concat(r.reviews[amud]);
      });
    });
    Object.keys(rv).forEach(function (amud) {
      var list = cleanDays(rv[amud]);
      if (list.length) (out.reviews = out.reviews || {})[amud] = list;
    });
    return out;
  }
  // the resume spot is simpler: newer one wins
  function mergeLast(a, b, now) {
    a = cleanLast(a, now);
    b = cleanLast(b, now);
    if (!a) return b;
    if (!b) return a;
    return b.at >= a.at ? b : a;
  }

  // study cards: { dafId: [{ segment, question, answer, box?, due? }] }, two devices' cards are joined (a card is the same card when question and answer match), and when both have it the one reviewed further (higher box, then later due) wins
  var QUIZ_KEY = 'iyun.daf.quiz.v1';
  function cleanCards(v) {
    var out = {},
      total = 0;
    if (!isObject(v)) return out;
    Object.keys(v)
      .slice(0, 400)
      .forEach(function (daf) {
        if (!Array.isArray(v[daf])) return;
        var list = [];
        v[daf].slice(0, 200).forEach(function (c) {
          if (
            !isObject(c) ||
            typeof c.question !== 'string' ||
            typeof c.answer !== 'string' ||
            total >= 4000
          )
            return;
          var card = {
            segment: Number.isInteger(c.segment) && c.segment >= 0 ? c.segment : 0,
            question: c.question.slice(0, 1000),
            answer: c.answer.slice(0, 2000),
          };
          if (Number.isInteger(c.box) && c.box >= 0 && c.box <= 5) card.box = c.box;
          if (typeof c.due === 'string' && /^\d{4}-\d\d-\d\d$/.test(c.due)) card.due = c.due;
          list.push(card);
          total++;
        });
        if (list.length) out[daf.slice(0, 80)] = list;
      });
    return out;
  }
  function mergeCards(a, b) {
    var x = cleanCards(a),
      y = cleanCards(b),
      out = {};
    Object.keys(x)
      .concat(Object.keys(y))
      .forEach(function (daf) {
        if (out[daf]) return;
        var byKey = {},
          order = [];
        (x[daf] || []).concat(y[daf] || []).forEach(function (c) {
          var k = c.question + '\u0000' + c.answer,
            have = byKey[k];
          if (!have) {
            byKey[k] = c;
            order.push(k);
          } else if (
            (c.box || 0) > (have.box || 0) ||
            ((c.box || 0) === (have.box || 0) && (c.due || '') > (have.due || ''))
          )
            byKey[k] = c;
        });
        out[daf] = order.map(function (k) {
          return byKey[k];
        });
      });
    return out;
  }
  // bookmarks, the lists the readers show stay plain arrays (iyun.daf.bm for dapim, iyun.book.bookmarks for book sections), and next to them goes one record of the last thing done to each bookmark: { 'daf:2a': [time, 1], 'book:genesis.1': [time, 0] } where 1 means added and 0 means removed, two devices' records are merged item by item (the later action wins), and the lists are rebuilt from the record after every sync, so a removal on one device sticks and an add on another is not lost
  var BM_KEY = 'iyun.bm.state.v1',
    BM_LISTS = { daf: 'iyun.daf.bm', book: 'iyun.book.bookmarks' };
  function cleanBm(v) {
    var out = {},
      ids = [];
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    Object.keys(v).forEach(function (k) {
      var e = v[k];
      if (!/^(daf|book):.{1,150}$/.test(k) || !Array.isArray(e)) return;
      var t = Number(e[0]);
      if (!isFinite(t) || t < 0) return;
      out[k] = [Math.floor(t), e[1] ? 1 : 0];
      ids.push(k);
    });
    // keep the record small: when it is too long the oldest removals go first
    if (ids.length > 2000) {
      ids
        .sort(function (p, q) {
          return out[p][1] - out[q][1] || out[p][0] - out[q][0];
        })
        .slice(0, ids.length - 2000)
        .forEach(function (k) {
          delete out[k];
        });
    }
    return out;
  }
  function mergeBm(saved, incoming) {
    var a = cleanBm(saved),
      b = cleanBm(incoming),
      out = {};
    Object.keys(a).forEach(function (k) {
      out[k] = a[k];
    });
    Object.keys(b).forEach(function (k) {
      // on a tie the removal wins, so a bookmark never comes back by accident
      if (!out[k] || b[k][0] > out[k][0] || (b[k][0] === out[k][0] && !b[k][1])) out[k] = b[k];
    });
    return out;
  }
  function readJson(storage, key, fallback) {
    try {
      var v = JSON.parse(storage.getItem(key));
      return v === null || v === undefined ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }
  // call this when a bookmark is added (on = true) or removed (on = false), kind is 'daf' or 'book'
  function noteBookmark(storage, kind, id, on, now) {
    if (!BM_LISTS[kind] || !id) return;
    var rec = cleanBm(readJson(storage, BM_KEY, {}));
    rec[kind + ':' + id] = [now || Date.now(), on ? 1 : 0];
    // in a page, save also covers another tab saving in the same instant (item-merge.js)
    var items = typeof window !== 'undefined' && window.IYUN_ITEMS;
    if (items && items.save && storage === window.localStorage) items.save(BM_KEY, JSON.stringify(rec));
    else storage.setItem(BM_KEY, JSON.stringify(rec));
  }
  // rebuilds both lists from the record (bookmarks that are in a list but not in the record yet count as added long ago), returns true when a list changed, so a page that is open can reload
  function reconcileBookmarks(storage) {
    var rec = cleanBm(readJson(storage, BM_KEY, {})),
      changed = false;
    Object.keys(BM_LISTS).forEach(function (kind) {
      var list = readJson(storage, BM_LISTS[kind], []);
      if (!Array.isArray(list)) list = [];
      list.forEach(function (id) {
        if (typeof id === 'string' && !rec[kind + ':' + id]) rec[kind + ':' + id] = [0, 1];
      });
      var order = {};
      list.forEach(function (id, i) {
        order[id] = i;
      });
      var next = Object.keys(rec)
        .filter(function (k) {
          return k.indexOf(kind + ':') === 0 && rec[k][1];
        })
        .map(function (k) {
          return k.slice(kind.length + 1);
        })
        .sort(function (p, q) {
          var tp = rec[kind + ':' + p][0],
            tq = rec[kind + ':' + q][0];
          // oldest first, and bookmarks with no time keep the order they had
          return (
            tp - tq ||
            (order[p] === undefined ? 1e9 : order[p]) - (order[q] === undefined ? 1e9 : order[q])
          );
        });
      if (JSON.stringify(next) !== JSON.stringify(list)) {
        storage.setItem(BM_LISTS[kind], JSON.stringify(next));
        changed = true;
      }
    });
    var raw = JSON.stringify(rec);
    if (storage.getItem(BM_KEY) !== raw) storage.setItem(BM_KEY, raw);
    return changed;
  }
  // chazarah (iyun.chazarah.v1): cards joined by id, the schedule comes from the card with the later review and the wording from the later edit, deletions are remembered (a tombstone beats a card made, edited or restored before it), the review log is the union
  var CHZ_KEY = 'iyun.chazarah.v1';
  function chzState(v) {
    var ok = v && typeof v === 'object' && v.v === 1 && v.cards && typeof v.cards === 'object';
    return { v: 1, cards: ok ? v.cards : {}, log: ok && Array.isArray(v.log) ? v.log : [], migrated: ok && v.migrated && typeof v.migrated === 'object' ? v.migrated : {}, deleted: ok && v.deleted && typeof v.deleted === 'object' ? v.deleted : {} };
  }
  function lastTouch(c) {
    return (c && c.sched && c.sched.last_review) || '';
  }
  // the last time the learner made, reworded or brought back a card
  // a card brought in from the old study tools carries the time of the move, not of the making, a second device that moves the same old card later would otherwise bring back a deleted one
  function lastKept(c) {
    return [c.legacy ? '' : c.created, c.edited, c.restored].filter(function (t) { return typeof t === 'string'; }).sort().pop() || '';
  }
  function withWording(c, from) {
    if (String(from.edited || '') <= String(c.edited || '')) return c;
    return Object.assign({}, c, { front: from.front, back: from.back, orig: from.orig, edited: from.edited });
  }
  var CHZ_MAX_CARDS = 3000;
  function mergeChazarah(saved, incoming) {
    var a = chzState(saved), b = chzState(incoming), out = { v: 1, cards: Object.create(null), log: [], migrated: {}, deleted: Object.create(null) };
    [a.deleted, b.deleted].forEach(function (d) {
      Object.keys(d).slice(0, 3000).forEach(function (id) {
        if (id === '__proto__' || id.length > 80) return;
        if (!out.deleted[id] || String(d[id]) > out.deleted[id]) out.deleted[id] = String(d[id]);
      });
    });
    [a.cards, b.cards].forEach(function (cards) {
      Object.keys(cards).forEach(function (id) {
        // ids are plain short strings; the object keys that reach Object.prototype are never ids
        if (id === '__proto__' || id === 'constructor' || id === 'prototype' || id.length > 80 || Object.keys(out.cards).length >= CHZ_MAX_CARDS) return;
        var c = cards[id];
        if (!c || typeof c !== 'object' || !c.sched || typeof c.sched !== 'object' || typeof c.front !== 'string' || c.front.length > 600 || (c.back != null && String(c.back).length > 2100)) return;
        if (out.deleted[id] && out.deleted[id] >= lastKept(c)) return;
        var have = out.cards[id];
        if (!have) return void (out.cards[id] = c);
        var later = lastTouch(c) > lastTouch(have) || (lastTouch(c) === lastTouch(have) && (c.sched.reps || 0) > (have.sched.reps || 0));
        var win = withWording(later ? c : have, later ? have : c), back = [c.restored, have.restored].filter(Boolean).sort().pop();
        out.cards[id] = back && win.restored !== back ? Object.assign({}, win, { restored: back }) : win;
      });
    });
    var seen = {};
    a.log.concat(b.log).forEach(function (e) {
      if (!e || !e.id || !e.at || !out.cards[e.id]) return;
      var k = e.id + '|' + e.at;
      if (!seen[k]) {
        seen[k] = 1;
        out.log.push(e);
      }
    });
    out.log.sort(function (x, y) { return x.at < y.at ? -1 : x.at > y.at ? 1 : 0; });
    out.log = out.log.slice(-500);
    [a.migrated, b.migrated].forEach(function (m) {
      Object.keys(m).forEach(function (k) {
        if (!out.migrated[k] || String(m[k]) < out.migrated[k]) out.migrated[k] = String(m[k]);
      });
    });
    // plain objects out, so json and later lookups behave normally
    out.cards = Object.assign({}, out.cards);
    out.deleted = Object.assign({}, out.deleted);
    return out;
  }
  // true for the keys the servers merge with the saved copy instead of replacing it
  function isMergedKey(key) {
    return key.indexOf(PREFIX) === 0 || key === CHZ_KEY || key === QUIZ_KEY || key === BM_KEY || key === HISTORY_KEY;
  }

  // what the servers save when a reader uploads `incoming` for `key` and `saved` is already there progress keys get cleaned and merged so marks from 2 devices both survive, every other key is replaced like before
  function mergeStateValue(key, saved, incoming, now) {
    now = now || Date.now();
    if (key === LAST_KEY) return mergeLast(saved, incoming, now);
    if (key === HISTORY_KEY) return mergeHistory(saved,incoming,now);
    if (key === CHZ_KEY) return mergeChazarah(saved, incoming);
    if (key === QUIZ_KEY) return mergeCards(saved, incoming);
    if (key === BM_KEY) return mergeBm(saved, incoming);
    if (key.indexOf(PREFIX) === 0) {
      if (saved === undefined || saved === null) return cleanRecord(incoming, '', now);
      return mergeRecords(saved, incoming, now);
    }
    return incoming;
  }

  // amudim in reading order: 2a, 2b, 3a etc
  function amudOrder(amud) {
    var m = /^(\d+)([ab])$/.exec(amud || '');
    return m ? Number(m[1]) * 2 + (m[2] === 'b' ? 1 : 0) : 0;
  }
  function learnedList(record) {
    return Object.keys(cleanRecord(record).learned).sort(function (p, q) {
      return amudOrder(p) - amudOrder(q);
    });
  }
  function summaryOf(record) {
    var r = cleanRecord(record),
      learned = Object.keys(r.learned).length,
      total = Math.max(r.total, learned);
    return {
      learned: learned,
      total: total,
      percent: total ? Math.round((learned / total) * 100) : 0,
    };
  }

  // the local calendar date (yyyy-mm-dd) of a timestamp, used for streaks and review days
  function dayOf(ms) {
    var d = new Date(ms),
      m = d.getMonth() + 1,
      day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function shiftDay(iso, n) {
    var p = iso.split('-'),
      d = new Date(+p[0], +p[1] - 1, +p[2] + n);
    return dayOf(d.getTime());
  }
  // days in a row on which something was learned, ending today, or yesterday if today has nothing yet
  function streakOf(days, today) {
    var set = {};
    (days || []).forEach(function (d) {
      set[d] = true;
    });
    var cur = set[today] ? today : shiftDay(today, -1),
      n = 0;
    while (set[cur]) {
      n++;
      cur = shiftDay(cur, -1);
    }
    return n;
  }
  // everything in here needs a storage object, in the browser that is localStorage and the tests pass their own (why it is a parameter and not a global)
  function makeStore(storage, now) {
    now = now || Date.now;
    function read(key) {
      try {
        return JSON.parse(storage.getItem(key));
      } catch (e) {
        return null;
      }
    }
    function write(key, value) {
      try {
        storage.setItem(key, JSON.stringify(value));
      } catch (e) {
        // full or private storage: progress just isnt saved on this device
      }
    }
    function changed(title) {
      if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function')
        root.dispatchEvent(new root.CustomEvent('iyun:progress', { detail: { title: title } }));
    }
    var store = {
      get: function (title) {
        return cleanRecord(read(keyFor(title)), title);
      },
      isLearned: function (title, amud) {
        return !!store.get(title).learned[amud];
      },
      // marks or clears one amud, the change is kept with its time so a merge can tell which action came last
      setLearned: function (title, amud, on) {
        if (!/^\d{1,3}[ab]$/.test(amud)) return store.get(title);
        var r = store.get(title),
          at = now();
        delete r.learned[amud];
        delete r.cleared[amud];
        if (on) r.learned[amud] = at;
        else r.cleared[amud] = at;
        write(keyFor(title), r);
        changed(title);
        return r;
      },
      // the days an amud was gone over again, oldest first
      reviewedDays: function (title, amud) {
        var rv = store.get(title).reviews;
        return rv && rv[amud] ? rv[amud].slice() : [];
      },
      // marks today as a day this amud was reviewed, or takes it back, returns true when it is now marked
      toggleReviewedToday: function (title, amud) {
        if (!/^\d{1,3}[ab]$/.test(amud)) return false;
        var r = store.get(title),
          today = dayOf(now()),
          list = ((r.reviews || {})[amud] || []).slice(),
          i = list.indexOf(today);
        if (i >= 0) list.splice(i, 1);
        else list.push(today);
        r.reviews = r.reviews || {};
        if (list.length) r.reviews[amud] = cleanDays(list);
        else delete r.reviews[amud];
        if (!Object.keys(r.reviews).length) delete r.reviews;
        write(keyFor(title), r);
        changed(title);
        return i < 0;
      },
      // amudim learned at least `minDays` days ago and never gone over again, the oldest first (a quiet suggestion, not a debt)
      dueForReview: function (minDays, limit) {
        var cutoff = now() - (minDays || 7) * 864e5,
          out = [];
        store.tractates().forEach(function (r) {
          Object.keys(r.learned).forEach(function (amud) {
            if (r.learned[amud] <= cutoff && !((r.reviews || {})[amud] || []).length)
              out.push({ title: r.title, amud: amud, learnedAt: r.learned[amud] });
          });
        });
        out.sort(function (a, b) {
          return a.learnedAt - b.learnedAt;
        });
        return out.slice(0, limit || 5);
      },
      toggle: function (title, amud) {
        return store.setLearned(title, amud, !store.isLearned(title, amud));
      },
      // the reader knows how many amudim a tractate has, so it saves the count for the progress bars
      setTotal: function (title, total) {
        var r = store.get(title);
        if (!total || r.total === total) return r;
        r.total = total;
        write(keyFor(title), r);
        return r;
      },
      summary: function (title) {
        return summaryOf(store.get(title));
      },
      last: function () {
        var v = read(LAST_KEY);
        return isObject(v) && v.title && /^\d{1,3}[ab]$/.test(v.daf) ? v : null;
      },
      setLast: function (title, daf) {
        if (!title || !/^\d{1,3}[ab]$/.test(daf)) return;
        var prev = store.last();
        if (prev && prev.title === title && prev.daf === daf) return;
        write(LAST_KEY, { title: title, daf: daf, at: now() });
      },
      // the local dates on which any amud of any tractate was marked learned (and not cleared since)
      activeDays: function () {
        var seen = {};
        store.tractates().forEach(function (r) {
          Object.keys(r.learned).forEach(function (a) {
            seen[dayOf(r.learned[a])] = true;
          });
        });
        return Object.keys(seen).sort();
      },
      // every tractate this device has any progress for, newest first
      tractates: function () {
        var out = [];
        for (var i = 0; i < storage.length; i++) {
          var k = storage.key(i);
          if (!k || k.indexOf(PREFIX) !== 0 || k === LAST_KEY) continue;
          var r = cleanRecord(read(k));
          if (r.title) out.push(r);
        }
        return out;
      },
    };
    return store;
  }

  // reading history covers every sefer, store only references, never text or notes
  function cleanHistory(value) {
    if (!Array.isArray(value)) return [];
    return value.filter(function (r) {
      return r && (r.kind === 'daf' || r.kind === 'book') &&
        typeof r.title === 'string' && r.title.length > 0 && r.title.length <= 300 &&
        typeof r.ref === 'string' && r.ref.length > 0 && r.ref.length <= 300 &&
        Number.isFinite(r.at) && r.at >= 0 &&
        (r.kind === 'daf' ? /^\d{1,3}[ab]$/.test(r.ref) :
          typeof r.category === 'string' && r.category.length <= 100 &&
          typeof r.group === 'string' && r.group.length <= 100 &&
          Number.isSafeInteger(r.segment) && r.segment >= 0);
    }).slice(0, 12);
  }
  function visitKey(r) {
    return JSON.stringify([r.kind,r.title,r.ref,r.category || '',r.group || '']);
  }
  function addVisit(history, visit) {
    var valid = cleanHistory([visit]);
    if (!valid.length) return cleanHistory(history);
    return [valid[0]].concat(cleanHistory(history).filter(function(r) {
      return visitKey(r) !== visitKey(valid[0]);
    })).slice(0, 12);
  }
  function mergeHistory(a,b,now) {
    var all=cleanHistory(a).concat(cleanHistory(b)).map(function(r){
      var clean={kind:r.kind,title:r.title,ref:r.ref,at:cleanTime(r.at,now)};
      if(r.kind==='book'){clean.category=r.category;clean.group=r.group;clean.segment=r.segment;}
      return clean;
    });
    all.sort(function(x,y){return y.at-x.at || (JSON.stringify(x)<JSON.stringify(y)?-1:JSON.stringify(x)>JSON.stringify(y)?1:0);});
    var seen=new Set();
    return all.filter(function(r){var k=visitKey(r);if(seen.has(k))return false;seen.add(k);return true;}).slice(0,12);
  }
  function visitHref(r) {
    if (!cleanHistory([r]).length) return '';
    var enc = encodeURIComponent;
    if (r.kind === 'daf') return 'gemara.html?tractate='+enc(r.title)+'&daf='+enc(r.ref);
    return 'book.html?name='+enc(r.title)+'&category='+enc(r.category)+'&group='+enc(r.group)+'&ref='+enc(r.ref)+(r.segment ? '&seg='+r.segment : '');
  }
  var api = {
    cleanHistory: cleanHistory,
    visitKey: visitKey,
    addVisit: addVisit,
    visitHref: visitHref,
    PREFIX: PREFIX,
    LAST_KEY: LAST_KEY,
    slugFor: slugFor,
    keyFor: keyFor,
    cleanRecord: cleanRecord,
    mergeRecords: mergeRecords,
    mergeLast: mergeLast,
    mergeStateValue: mergeStateValue,
    mergeChazarah: mergeChazarah,
    amudOrder: amudOrder,
    learnedList: learnedList,
    summaryOf: summaryOf,
    mergeCards: mergeCards,
    BM_KEY: BM_KEY,
    mergeBm: mergeBm,
    noteBookmark: noteBookmark,
    reconcileBookmarks: reconcileBookmarks,
    isMergedKey: isMergedKey,
    dayOf: dayOf,
    streakOf: streakOf,
    makeStore: makeStore,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    var store;
    try {
      store = makeStore(root.localStorage);
    } catch (e) {
      store = makeStore({
        length: 0,
        key: function () {},
        getItem: function () {},
        setItem: function () {},
      });
    }
    Object.keys(store).forEach(function (k) {
      api[k] = store[k];
    });
    // link to the daf reader for a tractate + amud
    api.href = function (title, daf) {
      return (
        'gemara.html?tractate=' +
        encodeURIComponent(title) +
        (daf ? '&daf=' + encodeURIComponent(daf) : '')
      );
    };
    // library menus use catalog names like "hullin" or "brachot" but the reader saves progress under the library's own title ("chullin", "berakhot") so look that up when the names are loaded
    api.titleFor = function (name) {
      var names = root.IYUN_LIB && root.IYUN_LIB.names && root.IYUN_LIB.names.names,
        hit = names && names[name];
      return (hit && !hit.missing && hit.title) || name;
    };
    // the last few dapim opened, newest first, kept on this device only (not synced), at most 6, no repeats
    var RECENT_KEY = 'iyun.recent.v1';
    // uses the account-scoped history key defined above
    api.history = function () {
      try { return cleanHistory(JSON.parse(root.localStorage.getItem(HISTORY_KEY) || '[]')); }
      catch (e) { return []; }
    };
    api.recordVisit = function (visit) {
      // opening a comparison iframe must not replace the user's resume point
      if (root.top && root.top !== root) return;
      try {
        root.localStorage.setItem(HISTORY_KEY, JSON.stringify(addVisit(api.history(),visit)));
        root.dispatchEvent(new Event('iyun:history'));
      } catch (e) {}
    };
    api.recent = function () {
      try {
        var v = JSON.parse(root.localStorage.getItem(RECENT_KEY) || '[]');
        return Array.isArray(v)
          ? v
              .filter(function (r) {
                return r && typeof r.title === 'string' && /^\d+[ab]$/.test(r.daf);
              })
              .slice(0, 6)
          : [];
      } catch (e) {
        return [];
      }
    };
    api.pushRecent = function (title, daf) {
      if (!title || !/^\d+[ab]$/.test(daf || '')) return;
      api.recordVisit({kind:'daf',title:title,ref:daf,at:Date.now()});
      var list = api.recent().filter(function (r) {
        return !(r.title === title && r.daf === daf);
      });
      list.unshift({ title: title, daf: daf });
      try {
        root.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 6)));
      } catch (e) {}
    };
    // thin progress bar for the library grids, or null when nothing is learned yet
    api.miniBar = function (title) {
      var sum = api.summary(title);
      if (!sum.learned) return null;
      var wrap = root.document.createElement('span');
      wrap.className = 'progress-mini';
      wrap.setAttribute('role', 'progressbar');
      wrap.setAttribute('aria-label', title + ' progress');
      wrap.setAttribute('aria-valuemin', '0');
      wrap.setAttribute('aria-valuemax', '100');
      wrap.setAttribute('aria-valuenow', String(sum.percent));
      wrap.setAttribute('aria-valuetext', sum.learned + ' of ' + sum.total + ' amudim learned');
      wrap.title = sum.learned + ' of ' + sum.total + ' amudim learned';
      var fill = root.document.createElement('span');
      fill.style.width = Math.max(sum.percent, 2) + '%';
      wrap.appendChild(fill);
      return wrap;
    };
    root.IYUN_PROGRESS = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
