/* apps launcher */
// the apps panel as a launcher: square tiles in three groups, one line icon each in the same style as the rest of the reader, the name under it, what it does in the hover tip; arrow keys move between tiles
(function () {
  'use strict';
  var list = document.getElementById('appsList');
  if (!list) return;
  var I = {
    ask: '<path d="M4.5 5.5h15v10h-8l-4 3.5v-3.5h-3z" /><path d="M10 9a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6 1v.3M12 14v.1" />',
    chipus: '<circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.3-4.3" />',
    writer: '<path d="M4 20l1-4L16.5 4.5l3 3L8 19z" /><path d="M14 7l3 3" />',
    punctuate: '<path d="M8.5 9.5a2 2 0 1 0-1.5 3.3c0 1.9-1 3.4-2.8 4.4M17.5 9.5a2 2 0 1 0-1.5 3.3c0 1.9-1 3.4-2.8 4.4" />',
    markup: '<path d="M4 4.5h10a1.5 1.5 0 0 1 1.5 1.5v5.5a1.5 1.5 0 0 1-1.5 1.5H9l-3.5 3v-3H4a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 4 4.5z" /><path d="M18.5 9h1.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 1-1.5 1.5h-1.5v3l-3.5-3h-3.5a1.5 1.5 0 0 1-1.5-1.5v-1" />',
    flowcharts: '<rect x="9" y="3.5" width="6" height="5" rx="1" /><rect x="3.5" y="15.5" width="6" height="5" rx="1" /><rect x="14.5" y="15.5" width="6" height="5" rx="1" /><path d="M12 8.5V12M6.5 15.5V12h11v3.5" />',
    sync: '<circle cx="12" cy="12" r="8.5" /><path d="M10.2 8.6 15 12l-4.8 3.4z" />',
    rashitos: '<path d="M4 8.5h14l-3-3M20 15.5H6l3 3" />',
    touchquiz: '<rect x="4" y="6.5" width="12" height="14" rx="2" /><path d="M8 3.5h10a2 2 0 0 1 2 2V17" />',
    collections: '<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />',
    chavruta: '<circle cx="9" cy="8" r="3" /><path d="M3.5 19c.7-3 2.9-4.5 5.5-4.5s4.8 1.5 5.5 4.5" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14.5c2.2 0 3.8 1.3 4.5 3.8" />',
    media: '<rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="M10 9.5 14.5 12 10 14.5z" />',
    live: '<circle cx="12" cy="12" r="2" /><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" />',
    networks: '<circle cx="12" cy="6.5" r="2.5" /><circle cx="6" cy="17" r="2.5" /><circle cx="18" cy="17" r="2.5" /><path d="M10.7 8.7 7.3 14.8M13.3 8.7l3.4 6.1M8.5 17h7" />',
  };
  var GROUPS = [
    ['study', 'Study', ['chipus', 'rashitos', 'markup', 'flowcharts', 'touchquiz']],
    ['notes', 'Notes and writing', ['writer', 'collections', 'punctuate', 'chavruta']],
    ['share', 'Listen and share', ['sync', 'media', 'live', 'networks', 'ask']],
  ];
  var done = false;
  function build() {
    var items = Array.prototype.slice.call(list.querySelectorAll('.app-item'));
    if (done || items.length < 5) return;
    done = true;
    var byId = {};
    items.forEach(function (b) { byId[b.dataset.workspaceTool] = b; });
    var placed = {};
    var wrap = document.createDocumentFragment();
    GROUPS.forEach(function (g) {
      var inGroup = g[2].filter(function (id) { return byId[id]; });
      if (!inGroup.length) return;
      var sec = document.createElement('section');
      sec.className = 'ap-group ap-' + g[0];
      var h = document.createElement('h3');
      h.className = 'ap-title';
      h.textContent = g[1];
      sec.appendChild(h);
      var grid = document.createElement('div');
      grid.className = 'ap-grid';
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', g[1]);
      inGroup.forEach(function (id) { grid.appendChild(tile(byId[id], id)); placed[id] = 1; });
      sec.appendChild(grid);
      wrap.appendChild(sec);
    });
    // anything not named above still shows, in its own group
    var rest = items.filter(function (b) { return !placed[b.dataset.workspaceTool]; });
    if (rest.length) {
      var sec = document.createElement('section');
      sec.className = 'ap-group ap-share';
      sec.innerHTML = '<h3 class="ap-title">More</h3>';
      var grid = document.createElement('div');
      grid.className = 'ap-grid';
      rest.forEach(function (b) { grid.appendChild(tile(b, b.dataset.workspaceTool)); });
      sec.appendChild(grid);
      wrap.appendChild(sec);
    }
    list.innerHTML = '';
    list.appendChild(wrap);
  }
  function tile(b, id) {
    var name = b.querySelector('.app-copy strong'), desc = b.querySelector('.app-copy small');
    var icon = b.querySelector('.app-icon');
    if (icon && I[id]) { icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + I[id] + '</svg>'; icon.style.removeProperty('--c'); }
    if (desc) { b.title = (name ? name.textContent + ': ' : '') + desc.textContent; desc.classList.add('ap-desc'); }
    b.classList.add('ap-tile');
    return b;
  }
  new MutationObserver(build).observe(list, { childList: true });
  build();
  // arrow keys move along the tiles, row by row
  list.addEventListener('keydown', function (e) {
    var t = Array.prototype.slice.call(list.querySelectorAll('.ap-tile')).filter(function (x) { return x.offsetParent !== null || !x.hidden; });
    var i = t.indexOf(document.activeElement);
    if (i < 0) return;
    var cols = 3, step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (!step) return;
    e.preventDefault();
    var n = Math.max(0, Math.min(t.length - 1, i + step));
    t[n].focus();
  });
})();
