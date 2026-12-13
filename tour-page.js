// guided tour on the page: a spotlight over the real element and a small card with back, next, skip step, pause and exit, it never traps focus, never changes the learner's data, and does nothing until asked (the footer link opens it with ?tour=home)
(function () {
  'use strict';
  var T = window.IYUN_TOUR,
    STEPS = window.IYUN_TOUR_STEPS;
  if (!T || !STEPS) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function find(step) {
    return document.querySelector('[data-tour="' + step.target + '"]');
  }
  function visible(step) {
    var n = find(step);
    return !!n && n.getClientRects().length > 0;
  }
  // some browsers refuse localStorage altogether, the tour then keeps its place in memory for this visit
  var store;
  try {
    store = window.localStorage;
    store.getItem('iyun.tour.v1');
  } catch (e) {
    var mem = {};
    store = {
      getItem: function (k) {
        return k in mem ? mem[k] : null;
      },
      setItem: function (k, v) {
        mem[k] = String(v);
      },
    };
  }
  var tour = T.create(STEPS, store, visible),
    spot = null,
    card = null,
    resumeBtn = null,
    raf = 0,
    finishing = null;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(label, fn, cls) {
    var b = el('button', 'btn ' + (cls || 'secondary'), label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function clear() {
    [spot, card, resumeBtn].forEach(function (n) {
      if (n) n.remove();
    });
    spot = card = resumeBtn = null;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
  }
  function onKey(e) {
    if (e.key === 'Escape' && card) {
      e.preventDefault();
      exit();
    }
  }
  function exit() {
    tour.exit();
    clear();
  }
  function place() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var cur = tour.current();
      if (!cur || !card) return;
      var n = find(cur.step);
      if (!n) return;
      var r = n.getBoundingClientRect(),
        pad = 8;
      spot.style.top = r.top - pad + 'px';
      spot.style.left = r.left - pad + 'px';
      spot.style.width = r.width + pad * 2 + 'px';
      spot.style.height = r.height + pad * 2 + 'px';
      var narrow = window.innerWidth < 640,
        ch = card.offsetHeight,
        top;
      if (narrow) {
        card.style.left = '8px';
        card.style.right = '8px';
        card.style.width = 'auto';
        card.style.bottom = '8px';
        card.style.top = 'auto';
        return;
      }
      card.style.right = 'auto';
      card.style.bottom = 'auto';
      card.style.width = '340px';
      top = r.bottom + pad + 12;
      if (top + ch > window.innerHeight - 8) top = Math.max(8, r.top - pad - 12 - ch);
      card.style.top = top + 'px';
      card.style.left = Math.max(8, Math.min(window.innerWidth - 348, r.left)) + 'px';
    });
  }
  function show(cur) {
    clear();
    if (!cur) {
      // the engine returns nothing once the last step is done, the welcome page listens for this to offer the next chapter
      var done = tour.state().completed;
      if (finishing && done[finishing]) {
        window.dispatchEvent(
          new CustomEvent('iyun:tour-finished', { detail: { chapter: finishing } })
        );
      }
      finishing = null;
      return;
    }
    finishing = tour.state().chapter;
    var n = find(cur.step);
    n.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    spot = el('div', 'tour-spot');
    spot.setAttribute('aria-hidden', 'true');
    card = el('div', 'tour-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'tour-title');
    card.setAttribute('aria-describedby', 'tour-text');
    card.appendChild(el('p', 'tour-count', 'Step ' + cur.position + ' of ' + cur.total));
    var h = el('h2', 'tour-title', cur.step.title);
    h.id = 'tour-title';
    h.tabIndex = -1;
    var p = el('p', 'tour-text', cur.step.text);
    p.id = 'tour-text';
    card.appendChild(h);
    card.appendChild(p);
    var row = el('div', 'tour-row');
    var back = btn('Back', function () {
      show(tour.back());
    });
    back.disabled = cur.first;
    row.appendChild(back);
    row.appendChild(
      btn(
        cur.last ? 'Finish' : 'Next',
        function () {
          show(tour.next());
        },
        'primary'
      )
    );
    if (!cur.last)
      row.appendChild(
        btn('Skip step', function () {
          show(tour.skipStep());
        })
      );
    card.appendChild(row);
    var row2 = el('div', 'tour-row');
    row2.appendChild(btn('Pause', pause));
    row2.appendChild(btn('Exit the tour', exit));
    card.appendChild(row2);
    document.body.appendChild(spot);
    document.body.appendChild(card);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    place();
    // the step is announced by moving focus to its title, the page is not locked and tab still reaches everything
    h.focus({ preventScroll: true });
  }
  function pause() {
    tour.pause();
    clear();
    resumeBtn = btn(
      'Resume the tour',
      function () {
        show(tour.resume());
      },
      'primary'
    );
    resumeBtn.classList.add('tour-resume');
    document.body.appendChild(resumeBtn);
  }
  function begin(chapter) {
    var cur = tour.start(chapter);
    if (!cur) return false;
    show(cur);
    return true;
  }
  window.IYUN_TOUR_PAGE = { start: begin, exit: exit, state: tour.state };

  // the reader builds its text after the page loads, so wait up to three seconds for the step's target, a target that never appears is passed over by the engine
  function whenReady(step, fn) {
    var tries = 0,
      waiting = setInterval(function () {
        tries++;
        if ((step && visible(step)) || tries > 30) {
          clearInterval(waiting);
          fn();
        }
      }, 100);
  }
  var q = new URLSearchParams(location.search);
  if (q.get('tour')) {
    var chapter = q.get('tour');
    q.delete('tour');
    history.replaceState(
      null,
      '',
      location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash
    );
    whenReady(((STEPS[chapter] || {}).steps || [])[0], function () {
      begin(chapter);
    });
  } else {
    var back = tour.resumeable();
    if (back)
      whenReady(back.step, function () {
        var cur = tour.resumeable();
        if (cur && visible(cur.step)) show(cur);
        else if (cur) show(tour.next());
      });
    else if (tour.state().paused) pause();
  }
})();
