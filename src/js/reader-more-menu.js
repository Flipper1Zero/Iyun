// the top bar's More menu: opens and closes, moves with the arrow keys, closes on escape or a press outside it, and on a phone its learned and bookmark rows press the real buttons and show their state; the buttons inside are the reader's own (share, compare, reading mode, language), so their code works them as before
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var more = $('tbMore'), menu = $('tbMenu');
  if (!more || !menu) return;
  function items() {
    return Array.prototype.filter.call(menu.querySelectorAll('.tb-item'), function (n) { return n.offsetParent !== null; });
  }
  function open(focusFirst) {
    menu.hidden = false;
    more.setAttribute('aria-expanded', 'true');
    sync();
    if (focusFirst) { var f = items()[0]; if (f) f.focus(); }
  }
  function close(back) {
    if (menu.hidden) return;
    menu.hidden = true;
    more.setAttribute('aria-expanded', 'false');
    if (back) more.focus();
  }
  more.addEventListener('click', function () { if (menu.hidden) open(false); else close(false); });
  more.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(true); }
  });
  menu.addEventListener('keydown', function (e) {
    var list = items(), i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); list[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); list[list.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close(false);
  });
  // a press on a row does its job and closes the menu, except the language row, which opens its own small choice beside it
  menu.addEventListener('click', function (e) {
    var it = e.target.closest('.tb-item');
    if (!it) return;
    if (it.dataset.proxy) { $(it.dataset.proxy).click(); sync(); }
    if (it.dataset.press && $(it.dataset.press)) $(it.dataset.press).click();
    if (it.id === 'langToggle') return;
    setTimeout(function () {
      var at = document.activeElement;
      close(!at || at === document.body || menu.contains(at)); // the row goes away with the focus on it, unless what it opened took the focus
    }, it.id === 'shareDaf' ? 700 : 0);
  });
  document.addEventListener('click', function (e) {
    if (menu.hidden || menu.contains(e.target) || more.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.lang-menu')) return;
    close(false);
  }, true);
  // the learned and bookmark rows show what the real buttons show
  function sync() {
    menu.querySelectorAll('[data-proxy]').forEach(function (it) {
      var b = $(it.dataset.proxy);
      var on = b.getAttribute('aria-pressed') === 'true' || b.classList.contains('on');
      it.setAttribute('aria-checked', on ? 'true' : 'false');
      it.querySelector('span').textContent = it.dataset.proxy === 'learnedBtn' ? (on ? 'Learned' : 'Mark learned') : (on ? 'Bookmarked' : 'Bookmark');
    });
  }
  if (window.MutationObserver) ['learnedBtn', 'bookmarkBtn'].forEach(function (id) {
    if ($(id)) new MutationObserver(sync).observe($(id), { attributes: true, attributeFilter: ['aria-pressed', 'class'] });
  });
  sync();
})();
