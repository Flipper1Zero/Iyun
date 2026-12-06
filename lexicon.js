// Tap-a-word dictionary card. Only does anything when the build produced texts/lexicon/ (names.json then has a
// "lexicon" entry), otherwise it stays out of the way + shows nothing. Entries are only ever shown as supplied,
// w/ the dictionary's name + license credited on the card, and a lookup that needs a prefix guess says so.
(function () {
  'use strict';
  var info = null,
    ready = null,
    shards = {},
    card = null;

  // keep in step w/ keyNorm in scripts/build-lexicon.mjs
  function keyNorm(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[֑-ׇ]/g, '')
      .replace(/[^א-ת]/g, '')
      .replace(/ך/g, 'כ')
      .replace(/ם/g, 'מ')
      .replace(/ן/g, 'נ')
      .replace(/ף/g, 'פ')
      .replace(/ץ/g, 'צ');
  }
  function init() {
    if (ready) return ready;
    ready = window.IYUN_LIB
      ? window.IYUN_LIB.load().then(
          function (s) {
            info = s && s.lexicon ? s.lexicon : null;
            return info;
          },
          function () {
            return null;
          }
        )
      : Promise.resolve(null);
    return ready;
  }
  function shard(letter) {
    var f = letter.codePointAt(0).toString(16);
    if (!shards[f]) {
      shards[f] = fetch('texts/lexicon/' + f + '.json').then(
        function (r) {
          return r.ok ? r.json() : {};
        },
        function () {
          return {};
        }
      );
    }
    return shards[f];
  }
  function find(key) {
    return shard(key[0]).then(function (map) {
      return map[key] || null;
    });
  }
  // exact headword first. then drop 1-2 leading prefix letters (ו ה ד ב ל מ כ ש), marked as a guess
  var PREFIX = 'והדבלמכש';
  function lookup(word) {
    var key = keyNorm(word);
    if (!key) return Promise.resolve(null);
    return init().then(function (i) {
      if (!i) return null;
      return find(key).then(function (hit) {
        if (hit) return { key: key, entries: hit, guessed: false };
        var tries = [];
        if (key.length > 2 && PREFIX.indexOf(key[0]) >= 0) tries.push(key.slice(1));
        if (key.length > 3 && PREFIX.indexOf(key[0]) >= 0 && PREFIX.indexOf(key[1]) >= 0)
          tries.push(key.slice(2));
        return tries.reduce(function (p, k) {
          return p.then(function (found) {
            if (found) return found;
            return find(k).then(function (h) {
              return h ? { key: k, entries: h, guessed: true } : null;
            });
          });
        }, Promise.resolve(null));
      });
    });
  }
  function closeCard() {
    if (card) card.hidden = true;
  }
  function ensureCard() {
    if (card) return card;
    card = document.createElement('aside');
    card.className = 'lex-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Dictionary');
    card.hidden = true;
    document.body.appendChild(card);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeCard();
    });
    return card;
  }
  function show(wordEl) {
    var text = wordEl && wordEl.textContent;
    return lookup(text).then(function (r) {
      if (!r) return;
      var c = ensureCard();
      c.textContent = '';
      var close = document.createElement('button');
      close.className = 'lex-close';
      close.type = 'button';
      close.setAttribute('aria-label', 'Close dictionary');
      close.textContent = '✕';
      close.addEventListener('click', closeCard);
      c.appendChild(close);
      if (r.guessed) {
        var g = document.createElement('p');
        g.className = 'lex-note';
        g.textContent =
          'No exact entry. Showing the closest match without the prefix letter, which may not be the right word.';
        c.appendChild(g);
      }
      r.entries.slice(0, 5).forEach(function (e) {
        var h = document.createElement('div');
        h.className = 'lex-head';
        h.lang = 'he';
        h.dir = 'rtl';
        h.textContent = e.h;
        var d = document.createElement('p');
        d.className = 'lex-def';
        d.textContent = e.d; // textContent: definitions are never treated as markup
        c.appendChild(h);
        c.appendChild(d);
      });
      var credit = document.createElement('p');
      credit.className = 'lex-credit';
      credit.textContent = info.name + ' (' + info.license + ')';
      c.appendChild(credit);
      c.hidden = false;
    });
  }
  // book reader: words are .word inside the Hebrew box of a row (the daf reader calls show() itself)
  document.addEventListener('click', function (e) {
    var w = e.target && e.target.closest ? e.target.closest('.bk-he .word') : null;
    if (w) show(w);
  });
  window.IYUN_LEX = { lookup: lookup, show: show, keyNorm: keyNorm, close: closeCard };
})();
