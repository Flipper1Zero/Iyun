// study sets: your own term lists (paste or csv) turned into flashcards, learn, test and match, pure logic w/o dom so it runs the same in the page and in node tests, nothing here is uploaded, storage is passed in, store 'iyun.sets.v1': { v:1, sets:[{ id, title, updated, cards:[{ id, t, d, star }] }] }
(function (root) {
  'use strict';
  var KEY = 'iyun.sets.v1',
    MAX_SETS = 50,
    MAX_CARDS = 500,
    MAX_TERM = 300,
    MAX_DEF = 1000,
    MAX_TITLE = 120;

  function uid(rand) {
    return Date.now().toString(36) + Math.floor((rand || Math.random)() * 1e9).toString(36);
  }
  function clip(s, n) {
    return String(s == null ? '' : s).trim().slice(0, n);
  }

  // splits one csv line, quotes can hold the delimiter and "" is a quote
  function splitCsv(line, delim) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') q = false;
        else cur += c;
      } else if (c === '"' && !cur) q = true;
      else if (c === delim) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }
  // quizlet style: tab between term and meaning, one card per line, a comma or " | " also works when every line has one
  function parseTerms(text) {
    var lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    var delim = null;
    if (lines.length) {
      if (lines.some(function (l) { return l.indexOf('\t') >= 0; })) delim = '\t';
      else if (lines.every(function (l) { return l.indexOf(' | ') >= 0; })) delim = ' | ';
      else if (lines.every(function (l) { return splitCsv(l, ',').length >= 2; })) delim = ',';
      else if (lines.every(function (l) { return splitCsv(l, ';').length >= 2; })) delim = ';';
    }
    var cards = [], skipped = 0;
    lines.forEach(function (l) {
      var parts = !delim ? [l] : delim.length > 1 ? l.split(delim) : splitCsv(l, delim);
      var t = clip(parts[0], MAX_TERM), d = clip(parts.slice(1).join(delim === ',' || delim === ';' ? delim : ' '), MAX_DEF);
      if (!t || !d) { skipped++; return; }
      cards.push({ t: t, d: d });
    });
    if (cards.length > MAX_CARDS) { skipped += cards.length - MAX_CARDS; cards = cards.slice(0, MAX_CARDS); }
    return { cards: cards, skipped: skipped, delimiter: delim };
  }

  function csvCell(s) {
    s = String(s);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(set) {
    return set.cards.map(function (c) { return csvCell(c.t) + ',' + csvCell(c.d); }).join('\n') + '\n';
  }
  function toTsv(set) {
    return set.cards.map(function (c) { return c.t.replace(/[\t\r\n]+/g, ' ') + '\t' + c.d.replace(/[\t\r\n]+/g, ' '); }).join('\n') + '\n';
  }

  function shuffle(list, rand) {
    var a = list.slice();
    rand = rand || Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)), x = a[i];
      a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  // answers compare w/o case, hebrew points, punctuation and extra spaces, so "Shabbos." matches "shabbos"
  function norm(s) {
    return String(s || '')
      .normalize('NFKD')
      .replace(/[\u0591-\u05C7]/g, '')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  }
  function checkWritten(answer, expected) {
    var a = norm(answer);
    if (!a) return false;
    if (a === norm(expected)) return true;
    // "a / b" or "a; b" accepts either one
    return String(expected).split(/\s*[\/;]\s*/).some(function (p) { return p && norm(p) === a; });
  }

  // the same printed prompt can have several saved meanings, keep distinct spellings separate
  function answersFor(cards, card, field) {
    var prompt = field === 'd' ? 't' : 'd';
    return Array.from(new Set(cards.filter(function (c) {
      return c[prompt] === card[prompt];
    }).map(function (c) { return c[field]; })));
  }
  function accepts(answers, value) {
    return answers.some(function (expected) { return checkWritten(value, expected); });
  }

  // up to n options with the right one in a random spot, wrong ones come from other cards (never the same text)
  function choices(cards, card, field, n, rand) {
    var right = card[field], seen = Object.create(null), valid = answersFor(cards, card, field);
    seen[right] = 1;
    var wrong = [];
    shuffle(cards, rand).forEach(function (c) {
      if (wrong.length >= n - 1 || c.id === card.id || seen[c[field]] || valid.includes(c[field]) || accepts(valid, c[field])) return;
      seen[c[field]] = 1;
      wrong.push(c[field]);
    });
    return shuffle([right].concat(wrong), rand);
  }

  // a test: each card asked once, kinds cycle w/ shuffled order, true/false and multiple choice need other cards to draw from
  function buildTest(cards, opts, rand) {
    opts = opts || {};
    var kinds = opts.kinds && opts.kinds.length ? opts.kinds : ['mc', 'tf', 'written'];
    var pool = shuffle(cards, rand);
    var n = opts.count ? Math.min(opts.count, pool.length) : pool.length;
    var qs = [];
    for (var i = 0; i < n; i++) {
      var c = pool[i], kind = kinds[i % kinds.length];
      if (cards.length < 2 && kind !== 'written') kind = 'written';
      var reverse = !!opts.reverse;
      var qf = reverse ? 'd' : 't', af = reverse ? 't' : 'd';
      var valid = answersFor(cards, c, af);
      if (kind === 'mc') qs.push({ kind: 'mc', card: c.id, prompt: c[qf], answer: c[af], options: choices(cards, c, af, 4, rand) });
      else if (kind === 'tf') {
        var other = shuffle(cards, rand).find(function (x) {
          return x.id !== c.id && !valid.includes(x[af]) && !accepts(valid, x[af]);
        });
        var truth = !other || (rand || Math.random)() < 0.5;
        qs.push({ kind: 'tf', card: c.id, prompt: c[qf], shown: truth ? c[af] : other[af], answer: truth });
      } else qs.push({ kind: 'written', card: c.id, prompt: c[qf], answer: c[af] });
      qs[i].expected = c[af];
      qs[i].accepted = valid;
    }
    return qs;
  }
  function scoreTest(qs, answers) {
    var right = 0;
    qs.forEach(function (q, i) {
      var a = answers[i];
      if (q.kind === 'mc' && a === q.answer) right++;
      else if (q.kind === 'tf' && a === q.answer) right++;
      else if (q.kind === 'written' && accepts(q.accepted || [q.answer], a)) right++;
    });
    return { right: right, total: qs.length };
  }

  function retry(qs, answers) {
    return qs.filter(function (q, i) {
      return !scoreTest([q], [answers[i]]).right;
    }).map(function (q) {
      return { kind: 'written', card: q.card, prompt: q.prompt, answer: q.expected,
        expected: q.expected, accepted: q.accepted };
    });
  }

  // learn: every card has to be right twice in a row (once picking, once typing), a miss sends it back to the start and it comes up again soon
  function learnStart(cards, rand) {
    var streak = {};
    cards.forEach(function (c) { streak[c.id] = 0; });
    return { streak: streak, queue: shuffle(cards.map(function (c) { return c.id; }), rand), done: 0, total: cards.length };
  }
  function learnNext(st) {
    return st.queue.length ? st.queue[0] : null;
  }
  // mode of the next question: typing only after one clean pick
  function learnMode(st, id) {
    return st.streak[id] >= 1 ? 'written' : 'mc';
  }
  function learnAnswer(st, id, correct) {
    st.queue.shift();
    if (correct) {
      st.streak[id] = (st.streak[id] || 0) + 1;
      if (st.streak[id] >= 2) st.done++;
      else st.queue.push(id);
    } else {
      st.streak[id] = 0;
      st.queue.splice(Math.min(3, st.queue.length), 0, id);
    }
    return st;
  }

  // one match round: up to 6 cards as a shuffled board of terms and meanings
  function matchBoard(cards, rand, size) {
    var pick = shuffle(cards, rand).slice(0, size || 6), tiles = [];
    pick.forEach(function (c) {
      tiles.push({ id: c.id, side: 't', text: c.t });
      tiles.push({ id: c.id, side: 'd', text: c.d });
    });
    return shuffle(tiles, rand);
  }

  function create(env) {
    var storage = env.storage;
    function load() {
      try {
        var d = JSON.parse(storage.getItem(KEY) || 'null');
        if (d && d.v === 1 && Array.isArray(d.sets)) return d;
      } catch (e) { /* damaged data reads as empty */ }
      return { v: 1, sets: [] };
    }
    function save(d) {
      storage.setItem(KEY, JSON.stringify(d));
    }
    function cleanCards(list) {
      return list.slice(0, MAX_CARDS).map(function (c, i) {
        return { id: c.id || uid() + i, t: clip(c.t, MAX_TERM), d: clip(c.d, MAX_DEF), star: !!c.star };
      }).filter(function (c) { return c.t && c.d; });
    }
    return {
      list: function () { return load().sets; },
      get: function (id) {
        return load().sets.filter(function (s) { return s.id === id; })[0] || null;
      },
      create: function (title, cards) {
        var d = load();
        if (d.sets.length >= MAX_SETS) throw new Error('You have ' + MAX_SETS + ' sets, delete one before making another.');
        var clean = cleanCards(cards || []);
        if (!clean.length) throw new Error('A set needs at least one card with a term and a meaning.');
        var set = { id: uid(), title: clip(title, MAX_TITLE) || 'My set', updated: new Date().toISOString(), cards: clean };
        d.sets.unshift(set);
        save(d);
        return set;
      },
      update: function (id, patch) {
        var d = load(), set = d.sets.filter(function (s) { return s.id === id; })[0];
        if (!set) throw new Error('That set is gone.');
        if (patch.title != null) set.title = clip(patch.title, MAX_TITLE) || set.title;
        if (patch.cards) {
          var clean = cleanCards(patch.cards);
          if (!clean.length) throw new Error('A set needs at least one card with a term and a meaning.');
          set.cards = clean;
        }
        set.updated = new Date().toISOString();
        save(d);
        return set;
      },
      remove: function (id) {
        var d = load();
        d.sets = d.sets.filter(function (s) { return s.id !== id; });
        save(d);
      }
    };
  }

  var api = {
    KEY: KEY, MAX_CARDS: MAX_CARDS, MAX_SETS: MAX_SETS,
    parseTerms: parseTerms, toCsv: toCsv, toTsv: toTsv, shuffle: shuffle,
    norm: norm, checkWritten: checkWritten, choices: choices,
    buildTest: buildTest, scoreTest: scoreTest, retry: retry, answersFor: answersFor, accepts: accepts,
    learnStart: learnStart, learnNext: learnNext, learnMode: learnMode, learnAnswer: learnAnswer,
    matchBoard: matchBoard, create: create
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_SETS = api;
})(typeof window !== 'undefined' ? window : globalThis);
