// keeps your place in the daf and book readers when the window changes shape (a phone turned sideways and back, a window resized) the layout reflows when that happens and the page used to stay at the same scroll offset, so the words being read ended up off screen it remembers the first word below the top bar while you scroll, and after a resize scrolls so that word is back where it was; it also remembers the place in each book (IYUN_PLACE, below)
(function () {
  'use strict';
  var WORDS = '.col-main .w, .bk-he .word',
    TOP = 64; // the top bar and a little room
  var anchor = null,
    frame = 0,
    holding = false,
    timer = 0;
  function remember() {
    frame = 0;
    if (holding) return;
    var ws = document.querySelectorAll(WORDS);
    for (var i = 0; i < ws.length; i++) {
      var r = ws[i].getBoundingClientRect();
      if (r.height && r.bottom > TOP && r.top >= TOP - 4 && r.top < window.innerHeight) {
        anchor = { i: i, top: r.top, text: ws[i].textContent };
        return;
      }
    }
  }
  function schedule() {
    if (!frame && !holding) frame = requestAnimationFrame(remember);
  }
  // the word may have a new index if the page drew itself again, so look for the same text close to the old index
  function find() {
    var ws = document.querySelectorAll(WORDS);
    if (ws[anchor.i] && ws[anchor.i].textContent === anchor.text) return ws[anchor.i];
    for (var d = 1; d <= 60; d++) {
      var a = ws[anchor.i - d],
        b = ws[anchor.i + d];
      if (a && a.textContent === anchor.text) return a;
      if (b && b.textContent === anchor.text) return b;
    }
    return null;
  }
  function restore() {
    holding = false;
    if (!anchor) return;
    var w = find();
    if (!w) return;
    // back where it was on the screen, or higher up if the window got shorter, so it never ends up below the bottom edge
    var want = Math.max(TOP, Math.min(anchor.top, window.innerHeight * 0.4)),
      delta = w.getBoundingClientRect().top - want;
    if (Math.abs(delta) > 2) window.scrollBy(0, delta);
    schedule();
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', function () {
    // freeze the remembered word while the layout settles, then put it back
    holding = true;
    clearTimeout(timer);
    timer = setTimeout(restore, 350);
  });
  window.addEventListener('load', function () {
    setTimeout(schedule, 800);
  });

  // the place in each book, so opening it again without a link to a spot goes back there, this device only: the key does not start with "iyun." so sync and backups leave it alone, and each signed-in account has its own
  var KEPT = 200;
  function storeKey() {
    var owner = '';
    try {
      owner = localStorage.getItem('iyun.cloud.owner') || '';
    } catch (e) {}
    return 'reader.place.v1.' + owner;
  }
  function all() {
    try {
      var v = JSON.parse(localStorage.getItem(storeKey()));
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) {
      return {};
    }
  }
  var current = null,
    saveTimer = 0,
    ready = false;
  // a comparison pane or the tour is not the reader's own place
  var off = window.top !== window || new URLSearchParams(location.search).get('tour') === '1';
  // the word nearest the top of the screen, on it or not: a long commentary row can leave no word of the text in view
  function nearTop() {
    var ws = document.querySelectorAll(WORDS),
      best = -1,
      top = 0;
    for (var i = 0; i < ws.length; i++) {
      var r = ws[i].getBoundingClientRect();
      if (r.height && (best < 0 || Math.abs(r.top - TOP) < Math.abs(top - TOP))) {
        best = i;
        top = r.top;
      }
    }
    // still at the start of the text: nothing to scroll back to
    if (best < 0 || (best === 0 && top >= TOP)) return null;
    return { i: best, text: ws[best].textContent, top: Math.round(top) };
  }
  // what scrolls the word: the page, or the daf reader's own pane on a wide screen
  function scroller(el) {
    for (var n = el.parentElement; n && n !== document.body; n = n.parentElement)
      if (n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n;
    return document.scrollingElement || document.documentElement;
  }
  function save() {
    clearTimeout(saveTimer);
    var now = !off && ready && current && current();
    if (!now) return;
    now.word = nearTop();
    now.at = Date.now();
    var places = all(),
      id = now.id;
    delete now.id;
    places[id] = now;
    Object.keys(places)
      .sort(function (a, b) {
        return places[b].at - places[a].at;
      })
      .slice(KEPT)
      .forEach(function (k) {
        delete places[k];
      });
    try {
      localStorage.setItem(storeKey(), JSON.stringify(places));
    } catch (e) {
      /* blocked or full, the place is just not remembered */
    }
  }
  function later() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 400);
  }
  window.addEventListener('scroll', later, { passive: true, capture: true });
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') save();
  });
  window.IYUN_PLACE = {
    get: function (id) {
      var p = off ? null : all()[id];
      return p && typeof p.ref === 'string' ? p : null;
    },
    // the reader says what it is showing, nothing is saved until settle() so opening a book never overwrites the place before it is restored
    track: function (fn) {
      current = fn;
    },
    changed: function () {
      if (ready) later();
    },
    // scrolls back to the saved word once the page has stopped moving, unless the reader has already started doing something
    settle: function (word) {
      var touched = false,
        events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
      function stop() {
        touched = true;
      }
      events.forEach(function (n) {
        window.addEventListener(n, stop, { capture: true, passive: true });
      });
      var fonts = (document.fonts && document.fonts.ready) || Promise.resolve();
      fonts.then(function () {
        setTimeout(function () {
          events.forEach(function (n) {
            window.removeEventListener(n, stop, { capture: true });
          });
          if (word && !touched) {
            var keptAnchor = anchor;
            anchor = word;
            var w = find();
            anchor = keptAnchor;
            if (w) scroller(w).scrollTop += w.getBoundingClientRect().top - word.top;
          }
          ready = true;
          save();
        }, 350);
      });
    },
  };
})();
