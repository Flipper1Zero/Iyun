// reading mode (phones + narrow windows) stacks gemara, rashi and tosafot into one very long page, this adds a tab bar so you can look at one at a time, w/ each tab remembering its own scroll spot, and an "All" tab for the old stacked page, only touches classes/attributes on body + a tab bar it makes itself, never the text, see reader-panes.css
(function () {
  'use strict';
  var KEY = 'iyun.reader.pane';
  var demo = new URLSearchParams(location.search).get('tour') === '1';
  var PANES = [
    { id: 'gemara', label: 'Gemara', col: 'colMain' },
    { id: 'rashi', label: 'Rashi', col: 'colRashi' },
    { id: 'tosafot', label: 'Tosafos', col: 'colTosafot' },
    { id: 'all', label: 'All', col: null },
  ];
  var bar = null,
    cur = 'gemara',
    scroll = {},
    dafId = null;

  function stored() {
    try {
      var v = localStorage.getItem(KEY);
      return PANES.some(function (p) {
        return p.id === v;
      })
        ? v
        : 'gemara';
    } catch (e) {
      return 'gemara';
    }
  }
  function has(p) {
    if (!p.col) return true;
    var c = document.getElementById(p.col);
    return !!(c && c.textContent.trim());
  }
  function build() {
    var grid = document.getElementById('dafGrid');
    if (!grid || bar) return;
    bar = document.createElement('div');
    bar.className = 'pane-tabs';
    // the tabs sit in their own tablist so the button that leaves reading mode can sit beside them without being a child of it
    var list = document.createElement('div');
    list.className = 'pane-tablist';
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', 'Show one part of the page');
    PANES.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.id = 'paneTab-' + p.id;
      b.className = 'pane-tab';
      b.setAttribute('role', 'tab');
      b.dataset.pane = p.id;
      if (p.col) b.setAttribute('aria-controls', p.col);
      b.textContent = p.label;
      b.addEventListener('click', function () {
        select(p.id, true);
      });
      b.addEventListener('keydown', function (e) {
        var vis = visible();
        var i = vis.indexOf(p.id);
        var n = null;
        if (e.key === 'ArrowRight') n = vis[(i + 1) % vis.length];
        else if (e.key === 'ArrowLeft') n = vis[(i - 1 + vis.length) % vis.length];
        else if (e.key === 'Home') n = vis[0];
        else if (e.key === 'End') n = vis[vis.length - 1];
        if (n) {
          e.preventDefault();
          select(n, true);
          document.getElementById('paneTab-' + n).focus();
        }
      });
      list.appendChild(b);
    });
    bar.appendChild(list);
    // reading mode used to give no hint how to get back to the whole page: a button beside the tabs says so
    var readBtn = document.getElementById('readModeBtn');
    if (readBtn) {
      var exit = document.createElement('button');
      exit.type = 'button';
      exit.className = 'pane-exit';
      exit.id = 'paneExit';
      exit.title = 'Leave reading mode and show the whole page again';
      exit.setAttribute('aria-label', 'Leave reading mode');
      exit.innerHTML = '<span aria-hidden="true">✕</span><span class="pane-exit-t"> Exit</span>';
      exit.addEventListener('click', function () {
        readBtn.click();
      });
      bar.appendChild(exit);
    }
    grid.parentNode.insertBefore(bar, grid);
  }
  function visible() {
    return PANES.filter(has).map(function (p) {
      return p.id;
    });
  }
  // the saved tab is kept even while its text hasn't loaded yet, it only falls back to gemara for display
  function effective(vis) {
    return vis.indexOf(cur) < 0 ? 'gemara' : cur;
  }
  function refresh() {
    if (!bar) return;
    var vis = visible();
    var eff = effective(vis);
    PANES.forEach(function (p) {
      var b = document.getElementById('paneTab-' + p.id);
      b.hidden = vis.indexOf(p.id) < 0;
      var on = p.id === eff;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    document.body.dataset.pane = eff;
  }
  function select(id, remember) {
    if (document.body.dataset.pane === id) return;
    scroll[effective(visible())] = window.scrollY;
    cur = id;
    if (remember && !demo) {
      try {
        localStorage.setItem(KEY, id);
      } catch (e) {}
    }
    refresh();
    var y = scroll[id] || 0;
    // the page is a different height now, restore after layout, a tab never seen before starts at the top of its text
    requestAnimationFrame(function () {
      window.scrollTo(0, y);
    });
  }
  // where you were on the last daf (reading mode only, b/c on desktop the daf fits and the window doesnt scroll)
  var POS = 'iyun.reader.pos.v1';
  var restored = false,
    saveTimer = 0;
  function savePos() {
    if (demo) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      if (!dafId || !document.body.classList.contains('reading-mode')) return;
      try {
        localStorage.setItem(
          POS,
          JSON.stringify({ id: dafId, pane: effective(visible()), y: Math.round(window.scrollY) })
        );
      } catch (e) {}
    }, 250);
  }
  window.addEventListener('scroll', savePos, { passive: true });
  // only the first daf after a load goes back to the saved spot, and only if its the same daf + same tab
  function restorePos() {
    if (restored || demo) return;
    restored = true;
    if (/[?&]phrase=/.test(location.search)) return; // a shared phrase link scrolls to the phrase instead
    var p = null;
    try {
      p = JSON.parse(localStorage.getItem(POS) || 'null');
    } catch (e) {}
    if (!p || p.id !== dafId || !(p.y > 0) || p.pane !== effective(visible())) return;
    var go = function () {
      window.scrollTo(0, p.y);
    };
    requestAnimationFrame(go);
    setTimeout(go, 300); // fonts + commentary can still change the height
  }
  window.addEventListener('iyun:daf', function (e) {
    var id = e.detail && e.detail.id;
    if (id !== dafId) {
      dafId = id;
      scroll = {}; // a new daf starts at the top of every tab
      setTimeout(function () {
        refresh();
        restorePos();
      }, 0);
      return;
    }
    setTimeout(refresh, 0);
  });
  function init() {
    cur = demo ? 'gemara' : stored();
    build();
    refresh();
    // rashi/tosafot fill in after the daf renders, so a tab that was empty can appear
    ['colRashi', 'colTosafot'].forEach(function (id) {
      var c = document.getElementById(id);
      if (c) new MutationObserver(refresh).observe(c, { childList: true });
    });
  }
  window.IYUN_PANES = {
    current: function () {
      return cur;
    },
    select: function (id) {
      select(id, true);
    },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
