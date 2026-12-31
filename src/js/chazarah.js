// chazarah: one review store for every card the learner made or saved (lrn-01), pure logic, no dom, storage and the clock are passed in so it runs the same in the page and in node tests, store 'iyun.chazarah.v1': { v:1, cards:{id:card}, log:[{id,at,rating,prev}], migrated:{...}, deleted:{id:time} } (a reworded card also has edited and orig, one brought back has restored), it is an iyun.* key so cloud.js syncs it with the account and clears it on sign-out (fnd-01), scheduling uses ts-fsrs (vendor/ts-fsrs.umd.js, global FSRS) through a small adapter, if the library is not loaded a plain 1/2/4/8/16-day box scheduler takes over so review never depends on a script that failed to load, old data is copied in and never deleted: iyun.daf.quiz.v1 (manual cards with box/due) and iyun.words.v1 (my words), migration is idempotent (ids are derived from the content) so running it twice adds nothing, ratings drive the schedule only, nothing here is a grade
(function (root) {
  'use strict';
  var KEY = 'iyun.chazarah.v1',
    QUIZ_KEY = 'iyun.daf.quiz.v1',
    WORDS_KEY = 'iyun.words.v1',
    GAPS = [1, 2, 4, 8, 16],
    LOG_MAX = 500,
    RATINGS = { again: 1, hard: 2, good: 3, easy: 4 };

  function hash(s) {
    // djb2, enough to make a stable id from content (not security)
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }
  function legacyCardId(kind, source, front) {
    return (
      kind +
      '-' +
      hash([kind, source && source.ref, source && source.segment, front].join('\u0001'))
    );
  }
  // Include the full question and answer, and use two independent short hashes.
  // Existing card IDs are retained when the full identity matches.
  function identity(c) {
    var source = c.source || {};
    return JSON.stringify([c.kind, source.ref || '', source.segment == null ? '' : String(source.segment), c.front, c.back]);
  }
  function fingerprint(value) {
    var a = 2166136261, b = 0x9e3779b9;
    for (var i = 0; i < value.length; i++) {
      a = Math.imul(a ^ value.charCodeAt(i), 16777619);
      b = Math.imul(b ^ value.charCodeAt(value.length - 1 - i), 0x85ebca6b);
    }
    return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
  }
  function sameCard(a, b) { return !!a && identity(a) === identity(b); }
  function matchingCard(st, card) {
    return Object.values(st.cards).find(function (c) { return sameCard(c, card); });
  }
  // a card whose wording the learner changed still stands for what it was made from, so the old copy is not brought in again beside it
  function knownCard(st, card) {
    return matchingCard(st, card) || Object.values(st.cards).find(function (c) {
      return Array.isArray(c.orig) && sameCard({ kind: c.kind, source: c.source, front: c.orig[0], back: c.orig[1] }, card);
    });
  }
  function availableId(st, card) {
    var base = card.id, n = 0;
    while (st.cards[card.id] && !sameCard(st.cards[card.id], card)) {
      n++;
      card.id = base + '-' + fingerprint(identity(card) + ':' + n);
    }
    return card.id;
  }
  // end of the learner's local calendar day, built from the calendar so a 23 or 25 hour dst day is still one day
  function endOfLocalDay(now) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  }
  // a review card is due when its time falls before the end of the learner's local day, so a card scheduled for "3 pm tomorrow" shows tomorrow, and dst days are still one day. a card still being learned (state 1 or 3) waits for its own minute, or it would come back the moment it was answered
  function isDue(c, now) {
    if (c.sched.state === 0) return false;
    var due = new Date(c.sched.due);
    return c.sched.state === 2 ? due < endOfLocalDay(now) : due <= now;
  }
  function startOfLocalDay(now) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }
  function localMidnightOf(iso) {
    var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return p ? new Date(+p[1], +p[2] - 1, +p[3], 0, 0, 0, 0) : null;
  }
  function emptyState() {
    return { v: 1, cards: {}, log: [], migrated: {}, deleted: {} };
  }

  // adapter contract, schedule(sched, rating(1..4), now:Date) returns a new sched, sched is { due:iso, state:0..3, reps, lapses, stability, difficulty, scheduled_days, last_review:iso or null, box }
  function fsrsScheduler(F) {
    var f = F.fsrs({ enable_fuzz: false });
    function toCard(s) {
      return {
        due: new Date(s.due),
        stability: s.stability || 0,
        difficulty: s.difficulty || 0,
        scheduled_days: s.scheduled_days || 0,
        reps: s.reps || 0,
        lapses: s.lapses || 0,
        learning_steps: s.learning_steps || 0,
        state: s.state || 0,
        last_review: s.last_review ? new Date(s.last_review) : undefined,
      };
    }
    return {
      name: 'fsrs',
      schedule: function (s, rating, now) {
        var c = f.next(toCard(s), now, rating).card;
        return {
          due: c.due.toISOString(),
          state: c.state,
          reps: c.reps,
          lapses: c.lapses,
          stability: c.stability,
          difficulty: c.difficulty,
          scheduled_days: c.scheduled_days,
          learning_steps: c.learning_steps,
          last_review: c.last_review ? c.last_review.toISOString() : now.toISOString(),
          box: s.box || 0,
        };
      },
    };
  }
  // the fallback: the box schedule the old touchquiz used (a known card returns after 1, 2, 4, 8, then 16 days, a missed one comes back today)
  function boxScheduler() {
    return {
      name: 'box',
      schedule: function (s, rating, now) {
        var knew = rating >= 3,
          box = knew ? Math.min((s.box || 0) + 1, GAPS.length) : 0,
          day = startOfLocalDay(now),
          due = knew
            ? new Date(day.getFullYear(), day.getMonth(), day.getDate() + GAPS[box - 1], 0, 0, 0, 0)
            : now;
        return {
          due: due.toISOString(),
          state: knew ? 2 : 3,
          reps: (s.reps || 0) + 1,
          lapses: (s.lapses || 0) + (knew ? 0 : 1),
          stability: knew ? GAPS[box - 1] : 0,
          difficulty: s.difficulty || 0,
          scheduled_days: knew ? GAPS[box - 1] : 0,
          learning_steps: 0,
          last_review: now.toISOString(),
          box: box,
        };
      },
    };
  }

  // env is { storage (localStorage-like), now: () => Date, FSRS (optional), newPerDay (default 10) }
  function create(env) {
    var storage = env.storage,
      clock =
        env.now ||
        function () {
          return new Date();
        },
      sched = env.FSRS && env.FSRS.fsrs ? fsrsScheduler(env.FSRS) : boxScheduler(),
      newPerDay = env.newPerDay == null ? 10 : env.newPerDay,
      removed = {}; // cards deleted on this page, kept in memory so the deletion can be undone

    function load() {
      try {
        var v = JSON.parse(storage.getItem(KEY));
        if (v && v.v === 1 && v.cards && typeof v.cards === 'object') {
          v.log = Array.isArray(v.log) ? v.log : [];
          v.migrated = v.migrated || {};
          v.deleted = v.deleted || {};
          return v;
        }
      } catch (e) {}
      return emptyState();
    }
    function save(st) {
      st.log = st.log.slice(-LOG_MAX);
      storage.setItem(KEY, JSON.stringify(st)); // throws when storage is full or blocked: the caller shows it, nothing is half applied in memory
      return st;
    }
    function fresh(now) {
      return {
        due: now.toISOString(),
        state: 0,
        reps: 0,
        lapses: 0,
        stability: 0,
        difficulty: 0,
        scheduled_days: 0,
        learning_steps: 0,
        last_review: null,
        box: 0,
      };
    }
    function make(kind, front, back, source, now, extra) {
      var c = {
        id: '',
        kind: kind,
        front: String(front),
        back: String(back),
        source: source || {},
        created: now.toISOString(),
        sched: fresh(now),
      };
      for (var k in extra || {}) c[k] = extra[k];
      c.id = kind + '-2-' + fingerprint(identity(c));
      return c;
    }
    // adds a card, returns { added:boolean, card }; the same content from the same source is the same card (so a repeat save changes nothing), the same word from a different source is a separate card
    function add(card) {
      checkLength(card.front, card.back);
      var st = load();
      // the reader's Practise button asks for the word's own card, which may have been reworded since
      var same = card.wordId ? knownCard(st, card) : matchingCard(st, card);
      if (same) return { added: false, card: same };
      if (Object.keys(st.cards).length >= 3000) throw new Error('Your card collection is full. The new card was not saved.');
      availableId(st, card);
      st.cards[card.id] = card;
      save(st);
      return { added: true, card: card };
    }
    function checkLength(front, back) {
      if (typeof front !== 'string' || front.length > 600 || typeof back !== 'string' || back.length > 2100)
        throw new Error('Use up to 600 characters for the question and 2100 for the answer. The card was not saved.');
    }
    // changes the wording only: the id, the schedule and the review history stay, the time lets two devices agree on the newer wording
    function edit(id, front, back) {
      front = String(front || '').trim();
      back = String(back || '').trim();
      if (!front || !back) throw new Error('A card needs a question and an answer.');
      checkLength(front, back);
      var st = load(),
        c = st.cards[id];
      if (!c) throw new Error('This card was deleted.');
      if (c.front === front && c.back === back) return c;
      var same = matchingCard(st, { kind: c.kind, source: c.source, front: front, back: back });
      if (same) throw new Error('You already have this card.');
      if (!c.orig) c.orig = [c.front, c.back];
      c.front = front;
      c.back = back;
      c.edited = after(c.edited);
      save(st);
      return c;
    }
    // now, or just past a time already recorded, so what was done last is also the latest when a clock runs behind
    function after(iso) {
      var now = clock().getTime(),
        was = iso ? new Date(iso).getTime() : 0;
      return new Date(was >= now ? was + 1 : now).toISOString();
    }
    function addManual(front, back, source) {
      if (!String(front || '').trim() || !String(back || '').trim())
        throw new Error('A card needs a question and an answer.');
      return add(make('manual', String(front).trim(), String(back).trim(), source, clock()));
    }
    // a saved word becomes a forward card (word -> meaning), and a reverse card (meaning -> word) only when asked for
    function addWord(w, opts) {
      if (!w || !w.head) throw new Error('A word card needs a word.');
      var meaning = w.gloss || w.def || w.meaning || w.note || '';
      if (!meaning) throw new Error('This word has no meaning saved yet.');
      var src = {
          ref: w.source || w.ref || '',
          segment: w.segment || '',
          label: w.sourceLabel || '',
        },
        now = clock(),
        out = [
          add(
            make('word', w.form || w.head, meaning, src, now, { lemma: w.head, wordId: w.id || '' })
          ),
        ];
      if (opts && opts.reverse)
        out.push(
          add(
            make('word-reverse', meaning, w.form || w.head, src, now, {
              lemma: w.head,
              wordId: w.id || '',
            })
          )
        );
      return out;
    }
    function remove(id) {
      var st = load();
      if (!st.cards[id]) return false;
      var c = st.cards[id],
        kept = {
          card: c,
          log: st.log.filter(function (e) {
            return e.id === id;
          }),
        };
      delete st.cards[id];
      st.deleted[id] = after([c.restored, c.edited].filter(Boolean).sort().pop()); // remembered so another device does not bring the card back
      st.log = st.log.filter(function (e) {
        return e.id !== id;
      });
      save(st);
      removed[id] = kept;
      return true;
    }
    // undoes a deletion made on this page: the card comes back with its schedule and reviews, marked later than the deletion so the next sync keeps it
    function restore(id) {
      var was = removed[id],
        st = load();
      // no record of the deletion means this is no longer the same person's store (signed out, or another account)
      if (!was || !st.deleted[id]) return false;
      if (!st.cards[id]) {
        if (Object.keys(st.cards).length >= 3000) throw new Error('Your card collection is full. The card was not restored.');
        st.cards[id] = Object.assign({}, was.card, { restored: after(st.deleted[id]) });
        st.log = st.log.concat(was.log).sort(function (a, b) {
          return a.at < b.at ? -1 : a.at > b.at ? 1 : 0;
        });
        save(st);
      }
      delete removed[id];
      return true;
    }
    function reviewedToday(st, now) {
      var start = startOfLocalDay(now).getTime(),
        n = 0,
        news = 0;
      st.log.forEach(function (e) {
        if (new Date(e.at).getTime() >= start) {
          n++;
          if (e.prev && e.prev.state === 0) news++;
        }
      });
      return { reviews: n, news: news };
    }
    // the queue for a session: due cards (oldest first), then new cards up to the daily allowance, optionally cut to `limit` cards
    function queue(opts) {
      opts = opts || {};
      var now = clock(),
        st = load(),
        all = Object.keys(st.cards).map(function (k) {
          return st.cards[k];
        });
      var due = all
        .filter(function (c) {
          return isDue(c, now);
        })
        .sort(function (a, b) {
          return new Date(a.sched.due) - new Date(b.sched.due);
        });
      var today = reviewedToday(st, now),
        room = Math.max(0, (opts.newPerDay == null ? newPerDay : opts.newPerDay) - today.news);
      var fresh_ = all
        .filter(function (c) {
          return c.sched.state === 0;
        })
        .sort(function (a, b) {
          return a.created < b.created ? -1 : 1;
        })
        .slice(0, room);
      var q = due.concat(fresh_);
      return opts.limit > 0 ? q.slice(0, opts.limit) : q;
    }
    // use local calendar dates b/c a clock change can make a review day shorter or longer than 24 hours
    function reviewDays() {
      var st = load(), now = clock(), days = [], byDay = new Map();
      for (var i = 0; i < 7; i++) {
        var day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        var row = { day: day.getTime(), total: 0, again: 0, hard: 0, good: 0, easy: 0 };
        byDay.set(row.day, row);
        days.push(row);
      }
      st.log.forEach(function (entry) {
        if (!entry || !Object.hasOwn(st.cards, entry.id) || !Number.isInteger(entry.rating) ||
            entry.rating < 1 || entry.rating > 4 || typeof entry.at !== 'string') return;
        var when = new Date(entry.at);
        if (!Number.isFinite(when.getTime()) || when > now) return;
        var row = byDay.get(startOfLocalDay(when).getTime());
        if (!row) return;
        row.total++;
        row[['', 'again', 'hard', 'good', 'easy'][entry.rating]]++;
      });
      return days;
    }
    function stats() {
      var now = clock(),
        st = load(),
        cards = Object.keys(st.cards).map(function (k) {
          return st.cards[k];
        });
      var week = now.getTime() - 7 * 864e5,
        recent = st.log.filter(function (e) {
          return new Date(e.at).getTime() >= week;
        });
      var kept = recent.filter(function (e) {
        return e.rating > 1;
      }).length;
      var next =
        cards
          .filter(function (c) {
            return c.sched.state !== 0;
          })
          .map(function (c) {
            return c.sched.due;
          })
          .sort()[0] || null;
      return {
        total: cards.length,
        due: cards.filter(function (c) {
          return isDue(c, now);
        }).length,
        new: cards.filter(function (c) {
          return c.sched.state === 0;
        }).length,
        reviewedToday: reviewedToday(st, now).reviews,
        reviews7d: recent.length,
        // share of reviews in the last 7 days that were not "again": the learner's own recall rate, not a grade
        recall7d: recent.length ? kept / recent.length : null,
        next: next,
        scheduler: sched.name,
      };
    }
    // rate a card (1 again, 2 hard, 3 good, 4 easy); the previous schedule is logged so it can be undone
    function review(id, rating) {
      if (!(rating >= 1 && rating <= 4)) throw new Error('Rating must be 1 to 4.');
      var now = clock(),
        st = load(),
        c = st.cards[id];
      if (!c) throw new Error('No such card.');
      var prev = JSON.parse(JSON.stringify(c.sched));
      c.sched = sched.schedule(c.sched, rating, now);
      st.log.push({ id: id, at: now.toISOString(), rating: rating, prev: prev });
      save(st);
      return c;
    }
    // undoes the most recent review (any card), restoring the exact previous schedule
    function undo() {
      var st = load(),
        e = st.log.pop();
      if (!e) return null;
      if (st.cards[e.id]) st.cards[e.id].sched = e.prev;
      save(st);
      return e.id;
    }
    // old cards have no reliable creation time, so a deletion blocks automatic reimport but the learner can still add the card again
    function migrate() {
      var st = load(),
        now = clock(),
        report = { quiz: 0, words: 0, skipped: 0 };
      var quiz = {};
      try {
        quiz = JSON.parse(storage.getItem(QUIZ_KEY)) || {};
      } catch (e) {}
      Object.keys(quiz).forEach(function (daf) {
        (Array.isArray(quiz[daf]) ? quiz[daf] : []).forEach(function (q) {
          if (!q || !String(q.question || '').trim() || !String(q.answer || '').trim()) {
            report.skipped++;
            return;
          }
          var c = make(
            'manual',
            String(q.question).trim(),
            String(q.answer).trim(),
            { ref: daf, segment: q.segment == null ? '' : String(q.segment) },
            now,
            { legacy: 'quiz' }
          );
          if (knownCard(st, c) || st.deleted[c.id] || st.deleted[legacyCardId(c.kind, c.source, c.front)]) return;
          availableId(st, c);
          if (st.deleted[c.id] || Object.keys(st.cards).length >= 3000 || c.front.length > 600 || c.back.length > 2100) { report.skipped++; return; }
          // keep the old due date: box N with a due day becomes a review card due at that local midnight
          var box = Math.max(0, Math.min(+q.box || 0, GAPS.length)),
            due = localMidnightOf(q.due);
          if (box > 0 && due) {
            c.sched = {
              due: due.toISOString(),
              state: 2,
              reps: box,
              lapses: 0,
              stability: GAPS[box - 1],
              difficulty: 5,
              scheduled_days: GAPS[box - 1],
              learning_steps: 0,
              last_review: new Date(
                due.getFullYear(),
                due.getMonth(),
                due.getDate() - GAPS[box - 1]
              ).toISOString(),
              box: box,
            };
          } else if (due && q.due) {
            // seen but missed (box 0 with a due date): due on that day, in relearning
            c.sched = {
              due: due.toISOString(),
              state: 3,
              reps: 1,
              lapses: 1,
              stability: 0,
              difficulty: 5,
              scheduled_days: 0,
              learning_steps: 0,
              last_review: due.toISOString(),
              box: 0,
            };
          }
          st.cards[c.id] = c;
          report.quiz++;
        });
      });
      // touchquiz cards made in the book reader: iyun.book.<book>.<section>.touchquiz = [{ q, a }]
      var n = storage.length || 0,
        bookKeys = [];
      for (var i = 0; i < n; i++) {
        var bk = storage.key(i);
        if (bk && /^iyun\.book\..+\.touchquiz$/.test(bk)) bookKeys.push(bk);
      }
      bookKeys.forEach(function (bk) {
        var arr = [];
        try {
          arr = JSON.parse(storage.getItem(bk)) || [];
        } catch (e) {}
        var ref = bk.replace(/^iyun\.book\./, '').replace(/\.touchquiz$/, '');
        (Array.isArray(arr) ? arr : []).forEach(function (q) {
          if (!q || !String(q.q || '').trim() || !String(q.a || '').trim()) {
            report.skipped++;
            return;
          }
          var c = make(
            'manual',
            String(q.q).trim(),
            String(q.a).trim(),
            { ref: ref, segment: '' },
            now,
            { legacy: 'book-touchquiz' }
          );
          if (knownCard(st, c) || st.deleted[c.id] || st.deleted[legacyCardId(c.kind, c.source, c.front)]) return;
          availableId(st, c);
          if (st.deleted[c.id] || Object.keys(st.cards).length >= 3000 || c.front.length > 600 || c.back.length > 2100) { report.skipped++; return; }
          st.cards[c.id] = c;
          report.book = (report.book || 0) + 1;
        });
      });
      var words = [];
      try {
        words = JSON.parse(storage.getItem(WORDS_KEY)) || [];
      } catch (e) {}
      // a saved word is not turned into a card automatically (the learner chooses), migration only counts them
      report.wordsAvailable = Array.isArray(words) ? words.length : 0;
      st.migrated.quiz = st.migrated.quiz || now.toISOString();
      st.migrated.book = st.migrated.book || now.toISOString();
      save(st);
      return report;
    }
    return {
      KEY: KEY,
      add: add,
      addManual: addManual,
      addWord: addWord,
      edit: edit,
      remove: remove,
      restore: restore,
      queue: queue,
      stats: stats,
      reviewDays: reviewDays,
      review: review,
      undo: undo,
      migrate: migrate,
      load: load,
      scheduler: sched.name,
    };
  }
  // only a link the book reader itself can create, a stored segment is zero based and the reader uses one based lines
  function bookLink(source) {
    if (!source || typeof source.url !== 'string' || typeof source.segment !== 'string' ||
        !/^book\.html\?name=[A-Za-z0-9%+*_.-]+&category=[A-Za-z0-9%+*_.-]+&ref=[A-Za-z0-9%+*_.-]+&seg=[1-9]\d{0,6}$/.test(source.url) ||
        !/^(0|[1-9]\d{0,6})$/.test(source.segment)) return '';
    var query = new URLSearchParams(source.url.slice(10));
    if (source.readerName !== query.get('name') || query.toString() !== source.url.slice(10) ||
        query.get('seg') !== String(Number(source.segment) + 1) ||
        typeof source.ref !== 'string' || !source.ref.endsWith('.' + query.get('ref'))) return '';
    return source.url;
  }
  var api = {
    bookLink: bookLink,
    KEY: KEY,
    RATINGS: RATINGS,
    create: create,
    boxScheduler: boxScheduler,
    fsrsScheduler: fsrsScheduler,
    endOfLocalDay: endOfLocalDay,
    isDue: isDue,
  };
  // the one store the reader tools share in the browser (cards made in the reader, in the book reader and on the chazarah page are all in it); null outside a page
  var sharedZ = null;
  api.shared = function () {
    if (sharedZ) return sharedZ;
    try {
      if (!root.localStorage) return null;
      sharedZ = create({ storage: root.localStorage, FSRS: root.FSRS });
      sharedZ.migrate();
    } catch (e) {
      return null;
    }
    return sharedZ;
  };
  root.IYUN_CHAZARAH = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
