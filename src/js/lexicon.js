// tap-a-word dictionary card, only does anything when the build produced texts/lexicon/ (names.json then has a 'lexicon' entry), otherwise it stays out of the way and shows nothing, entries are only ever shown as supplied, with the dictionary name and license credited on the card, and a lookup that needs a prefix guess says so
(function () {
  'use strict';
  var info = null,
    ready = null,
    shards = {},
    card = null,
    opener = null; // the word the card was opened from with the keyboard

  // keep in step with keyNorm in scripts/build-lexicon.mjs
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
  var shardFailed = false;
  function shard(letter) {
    var f = letter.codePointAt(0).toString(16);
    if (!shards[f]) {
      // a 404 just means no headword starts with that letter, anything else (offline, server error) is a failed request, which is not the same as 'no entry', so it is flagged and not remembered (the next tap tries again)
      shards[f] = fetch('texts/lexicon/' + f + '.json').then(
        function (r) {
          if (r.ok) return r.json();
          if (r.status !== 404) {
            shardFailed = true;
            delete shards[f];
          }
          return {};
        },
        function () {
          shardFailed = true;
          delete shards[f];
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
  // exact headword first, then drop 1-2 leading prefix letters (ו ה ד ב ל מ כ ש), marked as a guess
  var PREFIX = 'והדבלמכש';
  var SUFFIX = ['ימ', 'ות', 'ינ', 'תא', 'א', 'ה'];
  function lookup(word) {
    shardFailed = false;
    return lookupWord(word).then(function (r) {
      // nothing found b/c the file did not load is not the same as nothing found
      return !r && shardFailed ? { failed: true } : r;
    });
  }
  function lookupWord(word) {
    var key = keyNorm(word);
    if (!key) return Promise.resolve(null);
    return init().then(function (i) {
      if (!i) return null;
      return find(key).then(function (hit) {
        if (hit) return { key: key, entries: hit, guessed: false };
        // no exact entry: guess, lexicon-roots.js lists the spellings a prefix, an ending, a verb's future letter and so on could hide, best first, and up to three that are real headwords are shown, marked as guesses, a lookup fetches at most six letter files it does not have yet, so a tap on a strange word does not download the whole dictionary
        if (window.IYUN_LEXROOTS) {
          var list = window.IYUN_LEXROOTS.candidates(key),
            fresh = {},
            freshCount = 0,
            matches = [];
          return list
            .reduce(function (p, k) {
              return p.then(function () {
                if (matches.length >= 3) return;
                var f = k[0].codePointAt(0).toString(16);
                if (!shards[f] && !fresh[f]) {
                  if (freshCount >= 6) return;
                  fresh[f] = true;
                  freshCount++;
                }
                return find(k).then(function (h) {
                  if (h) matches.push({ key: k, entries: h });
                });
              });
            }, Promise.resolve())
            .then(function () {
              return matches.length
                ? {
                    key: matches[0].key,
                    entries: matches[0].entries,
                    guessed: true,
                    matches: matches,
                  }
                : null;
            });
        }
        var bases = [];
        if (key.length > 2 && PREFIX.indexOf(key[0]) >= 0) bases.push(key.slice(1));
        if (key.length > 3 && PREFIX.indexOf(key[0]) >= 0 && PREFIX.indexOf(key[1]) >= 0)
          bases.push(key.slice(2));
        var tries = bases.slice();
        [key].concat(bases).forEach(function (b) {
          SUFFIX.forEach(function (suf) {
            if (b.length - suf.length >= 3 && b.slice(-suf.length) === suf)
              tries.push(b.slice(0, -suf.length));
          });
        });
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
  var lookupGeneration = 0;
  function closeCard() {
    lookupGeneration++;
    clearTimeout(noneTimer);
    var back = card && !card.hidden && card.contains(document.activeElement) ? opener : null;
    opener = null;
    if (card) card.hidden = true;
    if (back && back.isConnected) back.focus();
    document.body.classList.remove('lex-open');
  }
  // the card sits at the bottom of the window; if the word that was tapped is under it, the page is scrolled so the word is just above the card (the page gets room below for that while the card is open)
  function revealWord(wordEl) {
    document.body.classList.add('lex-open');
    if (!wordEl || !wordEl.getBoundingClientRect || !card) return;
    var generation = lookupGeneration;
    var move = function () {
      if (generation !== lookupGeneration || card.hidden) return;
      var top = card.getBoundingClientRect().top,
        r = wordEl.getBoundingClientRect();
      if (r.bottom > top - 12) window.scrollBy(0, r.bottom - top + 28);
    };
    if (window.requestAnimationFrame) window.requestAnimationFrame(move);
    else move();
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
      if (e.key !== 'Escape') return;
      // from inside the card escape closes only the card, not the panel behind it too
      if (!card.hidden && card.contains(document.activeElement)) e.stopPropagation();
      closeCard(); // also with no card yet, a word that is still loading must not open after this
    }, true);
    return card;
  }
  var noneTimer = null;
  // asMessage: text is already the whole message (a failed load), not a word that has no entry
  function showNone(text, asMessage) {
    var c = ensureCard();
    c.textContent = '';
    var p = document.createElement('p');
    p.className = 'lex-note lex-none';
    p.setAttribute('role', 'status');
    p.textContent = asMessage
      ? text
      : 'No dictionary entry found for ' +
        String(text || '').trim() +
        '. Jastrow lists base forms, so a conjugated or inflected word may not match.';
    c.appendChild(p);
    c.hidden = false;
    clearTimeout(noneTimer);
    noneTimer = setTimeout(function () {
      if (c.querySelector('.lex-none')) c.hidden = true;
    }, 4500);
  }
  function show(wordEl) {
    var generation = ++lookupGeneration;
    clearTimeout(noneTimer);
    var text = wordEl && wordEl.textContent;
    // the starter glossary (glossary.js) has a one-line meaning for the words that come back on every page, shown above the dictionary entry
    var gl = window.IYUN_GLOSSARY && window.IYUN_GLOSSARY.find(text);
    return lookup(text).then(function (r) {
      if (generation !== lookupGeneration) return;
      if (r && r.failed && !gl) {
        showNone(
          navigator.onLine === false
            ? 'You are offline and the dictionary is not saved on this device yet. Open it once while online and it will work offline.'
            : 'The dictionary could not be loaded. Check your connection and tap the word again.',
          true
        );
        return;
      }
      if (!r && !gl) {
        // say so instead of staying silent, a tap that does nothing reads as broken (only once the dictionary is loaded)
        if (info) showNone(text);
        return;
      }
      var c = ensureCard();
      c.textContent = '';
      var close = document.createElement('button');
      close.className = 'lex-close';
      close.type = 'button';
      close.setAttribute('aria-label', 'Close dictionary');
      close.textContent = '✕';
      close.addEventListener('click', closeCard);
      c.appendChild(close);
      if (gl) {
        var g = document.createElement('p');
        g.className = 'lex-gloss';
        g.textContent = 'In short: ' + gl.en + '.';
        var more = document.createElement('a');
        more.href = 'glossary.html';
        more.className = 'lex-gloss-more';
        more.textContent = ' More common words';
        g.appendChild(more);
        c.appendChild(g);
      }
      // only the short meaning: there is no dictionary entry (or the dictionary did not load) for this word
      if (!r || r.failed) {
        c.hidden = false;
        revealWord(wordEl);
        return;
      }
      if (r.guessed) {
        var g = document.createElement('p');
        g.className = 'lex-note';
        g.textContent =
          r.matches && r.matches.length > 1
            ? 'No exact entry. These are the closest matches, worked out from the spelling (a prefix or ending dropped, or the root of a verb). They may not be the right word.'
            : 'No exact entry. Showing the closest match after dropping a prefix or ending, or from the root of a verb, which may not be the right word.';
        c.appendChild(g);
      }
      // guesses: the first two entries of each of up to three matches, otherwise the first five
      var shown = [];
      if (r.matches && r.matches.length > 1)
        r.matches.forEach(function (m) {
          m.entries.slice(0, 2).forEach(function (e) {
            shown.push(e);
          });
        });
      else shown = r.entries.slice(0, 5);
      // each meaning has its own save button: when a word has more than one entry the learner chooses which one to keep, the first is never picked for them
      shown.forEach(function (e) {
        var entry = document.createElement('div');
        entry.className = 'lex-entry';
        var h = document.createElement('div');
        h.className = 'lex-head';
        h.lang = 'he';
        h.dir = 'rtl';
        h.textContent = e.h;
        var d = document.createElement('p');
        d.className = 'lex-def';
        d.textContent = e.d; // textContent: definitions are never treated as markup
        entry.appendChild(h);
        entry.appendChild(d);
        c.appendChild(entry);
        // a beginner's notebook: kept in this browser only (words.js, the word lab page), the page it was met on is kept so the word can take the reader back
        if (window.IYUN_WORDS) {
          var save = document.createElement('button'),
            sense = window.IYUN_WORDS.senseId(e.d);
          save.type = 'button';
          save.className = 'lex-save';
          var saved = window.IYUN_WORDS.has(e.h, text, sense);
          save.textContent = saved ? 'In my words' : shown.length > 1 ? 'Save this meaning' : 'Save to my words';
          save.disabled = saved;
          save.setAttribute('aria-label', (saved ? 'In my words: ' : 'Save this meaning of ') + e.h);
          save.addEventListener('click', function () {
            var page = (location.pathname.split('/').pop() || 'index.html') + location.search;
            var ok = window.IYUN_WORDS.add({
              form: text,
              head: e.h,
              def: e.d,
              sense: sense,
              exact: !r.guessed,
              source: { url: page, label: document.title.replace(/\s*·.*$/, '') },
            });
            save.textContent = ok ? 'Saved to my words' : 'Could not save';
            save.disabled = ok;
          });
          entry.appendChild(save);
        }
      });
      // the card opens small, one meaning and a few lines, and the whole entry is one press away
      c.classList.remove('lex-open');
      c.classList.add('lex-compact');
      var full = document.createElement('button');
      full.type = 'button';
      full.className = 'lex-full';
      full.textContent = 'Show the full entry';
      full.setAttribute('aria-expanded', 'false');
      full.addEventListener('click', function () {
        var open = !c.classList.contains('lex-open');
        c.classList.toggle('lex-open', open);
        c.classList.toggle('lex-compact', !open);
        full.setAttribute('aria-expanded', open ? 'true' : 'false');
        full.textContent = open ? 'Show less' : 'Show the full entry';
      });
      c.appendChild(full);
      var credit = document.createElement('p');
      credit.className = 'lex-credit';
      credit.textContent = info.name + ' (' + info.license + ')';
      c.appendChild(credit);
      c.hidden = false;
      revealWord(wordEl);
    });
  }
  // book reader: words are .word inside the hebrew box of a row (the daf reader calls show() itself)
  document.addEventListener('click', function (e) {
    var w = e.target && e.target.closest ? e.target.closest('.bk-he .word') : null;
    if (!w) return;
    var keyboard = e.detail === 0 && document.activeElement === w,
      shown = show(w),
      generation = lookupGeneration;
    // the card was closed or another word opened meanwhile
    function stale() {
      return generation !== lookupGeneration;
    }
    // opened with the keyboard, the focus goes into the card, and closeCard gives it back to the word
    function enter() {
      var close = card && !card.hidden && card.querySelector('.lex-close');
      if (stale() || !keyboard || !close || document.activeElement !== w) return;
      opener = w;
      close.focus();
    }
    shown.then(enter);
    // hebrew bible words also get a grammar part (oshb-card.js) once the dictionary part is in place
    if (window.IYUN_OSHB_CARD)
      shown
        .then(function () {
          return stale() || window.IYUN_OSHB_CARD.fill(card || ensureCard(), w, stale);
        })
        .then(enter);
  });
  window.IYUN_LEX = { lookup: lookup, show: show, keyNorm: keyNorm, close: closeCard };
})();
