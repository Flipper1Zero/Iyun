// keeps your place in the daf and book readers when the window changes shape (a phone turned sideways and back, a window resized)
// the layout reflows when that happens and the page used to stay at the same scroll offset, so the words being read ended up off screen
// it remembers the first word below the top bar while you scroll, and after a resize scrolls so that word is back where it was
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
})();
