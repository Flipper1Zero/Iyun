// learning progress inside the daf reader, saves where the reader is + marks an amud learned by hand or after a few min of active reading (tab showing + a scroll, tap or key in the last minute), progress itself is kept by progress.js
(function () {
  'use strict';
  if (new URLSearchParams(location.search).get('tour') === '1') return;
  var P = window.IYUN_PROGRESS,
    reader = window.IYUN_READER,
    dafs = window.IYUN_DAFS || [];
  if (!P || !reader || !dafs.length) return;
  var READ_SECONDS = 150,
    IDLE_MS = 60 * 1000,
    AUTO_KEY = 'iyun.daf.autoLearn';
  var title = window.IYUN_TRACTATE || 'Berakhot',
    current = reader.daf().dafEn,
    secondsHere = 0,
    lastActivity = Date.now();
  function $(id) {
    return document.getElementById(id);
  }
  function autoOn() {
    try {
      return localStorage.getItem(AUTO_KEY) !== 'off';
    } catch (e) {
      return true;
    }
  }

  // small notice when an amud gets marked on its own so it never happens silently
  var notice = document.createElement('div');
  notice.className = 'progress-notice';
  notice.setAttribute('role', 'status');
  notice.hidden = true;
  document.body.appendChild(notice);
  var noticeTimer;
  function announce(text) {
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () {
      notice.hidden = true;
    }, 3500);
  }

  function renderChecklist(record) {
    var grid = $('amudChecklist');
    if (!grid) return;
    if (grid.children.length !== dafs.length) {
      grid.textContent = '';
      dafs.forEach(function (d) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'amud-cell';
        b.textContent = d.dafEn;
        b.dataset.amud = d.dafEn;
        b.title = 'Mark ' + title + ' ' + d.dafEn + ' as learned';
        grid.appendChild(b);
      });
    }
    Array.prototype.forEach.call(grid.children, function (b) {
      var on = !!record.learned[b.dataset.amud];
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('current', b.dataset.amud === current);
    });
  }
  function render() {
    var record = P.get(title),
      sum = P.summaryOf(record),
      here = !!record.learned[current];
    var bar = $('progressBar');
    if (bar) {
      bar.setAttribute('aria-valuenow', String(sum.percent));
      bar.setAttribute('aria-valuetext', sum.learned + ' of ' + sum.total + ' amudim');
      bar.firstElementChild.style.width = sum.percent + '%';
    }
    if ($('progressText'))
      $('progressText').textContent =
        sum.learned + ' of ' + sum.total + ' amudim · ' + sum.percent + '%';
    var toggle = $('learnedToggle');
    if (toggle) {
      toggle.setAttribute('aria-pressed', here ? 'true' : 'false');
      toggle.textContent = here
        ? current + ' is learned'
        : 'Mark ' + current + ' as learned';
    }
    ['learnedBtn', 'qsLearned'].forEach(function (id) {
      var b = $(id);
      if (!b) return;
      b.setAttribute('aria-pressed', here ? 'true' : 'false');
      b.classList.toggle('active', here);
      b.title = here
        ? title + ' ' + current + ' is learned. Click to clear it.'
        : 'Mark this amud as learned';
    });
    if ($('autoLearn')) $('autoLearn').checked = autoOn();
    renderReview(record, here);
    renderChecklist(record);
  }
  // going over an amud again (chazarah): shown once it is learned, a plain count and a button, nothing is owed
  function renderReview(record, here) {
    var block = $('reviewBlock');
    if (!block) return;
    block.hidden = !here;
    if (!here) return;
    var days = (record.reviews && record.reviews[current]) || [],
      today = P.dayOf(Date.now()),
      doneToday = days.indexOf(today) >= 0,
      btn = $('reviewToggle');
    btn.setAttribute('aria-pressed', doneToday ? 'true' : 'false');
    btn.textContent = doneToday
      ? 'Gone over today (tap to undo)'
      : 'I went over ' + current + ' again today';
    $('reviewInfo').textContent = days.length
      ? 'Gone over again ' +
        days.length +
        (days.length === 1 ? ' time' : ' times') +
        ', last on ' +
        days[days.length - 1] +
        '. Only you see this.'
      : 'Not gone over again yet. Going back to a daf a few days later helps it stay. Only you see this.';
  }
  function toggleHere() {
    P.toggle(title, current);
    secondsHere = 0;
    render();
  }

  // counts 1 sec of reading if the reader is really here, marks the amud once theres enough
  function tick() {
    if (document.visibilityState === 'hidden' || Date.now() - lastActivity > IDLE_MS) return;
    if (!autoOn() || P.isLearned(title, current)) return;
    secondsHere++;
    if (secondsHere >= READ_SECONDS) {
      P.setLearned(title, current, true);
      announce(title + ' ' + current + ' marked as learned. You can clear it in Progress.');
      render();
    }
  }
  function noteActivity() {
    lastActivity = Date.now();
  }
  ['scroll', 'wheel', 'pointerdown', 'keydown', 'touchstart'].forEach(function (type) {
    document.addEventListener(type, noteActivity, { capture: true, passive: true });
  });
  setInterval(tick, 1000);

  window.addEventListener('iyun:daf', function (e) {
    current = e.detail.daf;
    secondsHere = 0;
    noteActivity();
    P.setLast(title, current);
    P.pushRecent(title, current);
    render();
  });
  // another tab or the cloud sync changed progress
  window.addEventListener('iyun:progress', render);
  window.addEventListener('storage', function (e) {
    if (e.key && e.key.indexOf(P.PREFIX) === 0) render();
  });

  ['learnedBtn', 'qsLearned', 'learnedToggle'].forEach(function (id) {
    if ($(id)) $(id).addEventListener('click', toggleHere);
  });
  if ($('reviewToggle'))
    $('reviewToggle').addEventListener('click', function () {
      P.toggleReviewedToday(title, current);
      render();
    });
  if ($('amudChecklist'))
    $('amudChecklist').addEventListener('click', function (e) {
      var b = e.target.closest('.amud-cell');
      if (!b) return;
      P.toggle(title, b.dataset.amud);
      render();
    });
  if ($('autoLearn'))
    $('autoLearn').addEventListener('change', function () {
      try {
        localStorage.setItem(AUTO_KEY, this.checked ? 'on' : 'off');
      } catch (e) {}
    });
  document.addEventListener('keydown', function (e) {
    var typing =
      /input|textarea|select/i.test(e.target.tagName || '') || e.target.isContentEditable;
    if (typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    var overlay = $('searchOverlay');
    if (overlay && !overlay.hidden) return;
    if (e.key === 'l' || e.key === 'L') toggleHere();
  });

  P.setTotal(title, dafs.length);
  P.setLast(title, current);
  P.pushRecent(title, current);
  render();
})();
