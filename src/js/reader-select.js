// the select-words menu and the note box: line icons with short names for the menu, four highlight colours and a clear in place of the single highlight button, and the note box placed right above the words it is about (below them only when there is no room above), a bottom sheet on a phone
(function () {
  'use strict';
  window.IYUN_UI = window.IYUN_UI || {};
  var S = '<svg viewBox="0 0 24 24" aria-hidden="true">';
  var ICONS = {
    'Copy selection': '<rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />',
    'Copy translation': '<path d="M4.5 18 8.5 7l4 11M6 14h5" /><path d="M15 10.5h5M15 14h5M15 17.5h3.5" />',
    'Copy both': '<rect x="4.5" y="4.5" width="10" height="12" rx="1.5" /><path d="M9.5 19.5h8a1.5 1.5 0 0 0 1.5-1.5V8.5" />',
    Share: '<path d="M12 4v11M7.5 8.5 12 4l4.5 4.5M5 14v5.5h14V14" />',
    'Add to sheet': '<path d="M6 3.5h8.5L18 7v13.5H6z" /><path d="M12 10v6M9 13h6" />',
    'Save word': '<path d="M7 4h10v16l-5-3.5L7 20z" />',
    'Make a note': '<path d="M13 4.5H6A1.5 1.5 0 0 0 4.5 6v12A1.5 1.5 0 0 0 6 19.5h12a1.5 1.5 0 0 0 1.5-1.5v-7" /><path d="M17.5 3.5 20.5 6.5 13 14h-3v-3z" />',
    Highlight: '<path d="m14.5 4.5 5 5-8 8H6.5v-5z" /><path d="M4 20h9" />',
  };
  var SHORT = { 'Copy selection': 'Copy', 'Copy translation': 'English', 'Copy both': 'Both', Share: 'Share', 'Add to sheet': 'Sheet', 'Save word': 'Save word', 'Make a note': 'Note', Highlight: 'Highlight' };
  window.IYUN_UI.menuIcon = function (label) { return ICONS[label] ? S + ICONS[label] + '</svg>' : ''; };
  window.IYUN_UI.menuShort = function (label) { return SHORT[label] || label; };
  var NAMES = { yellow: 'Yellow', green: 'Green', blue: 'Blue', pink: 'Pink' };
  // the single highlight button becomes a small group: four colours, then clear
  window.IYUN_UI.menuDots = function (menu, buttons, act) {
    var old = menu.querySelector('button[aria-label="Highlight"]');
    var group = document.createElement('span');
    group.className = 'sm-hl';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Highlight');
    ['yellow', 'green', 'blue', 'pink', 'clear'].forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = c === 'clear' ? 'sm-dot-clear' : 'sm-dot';
      b.dataset.hl = c;
      var name = c === 'clear' ? 'Remove highlight' : 'Highlight ' + NAMES[c].toLowerCase();
      b.setAttribute('aria-label', name);
      b.title = name;
      // remove: the highlighter pen with a line through it, the same size and stroke as the menu's other icons, with its name under it
      if (c === 'clear') b.innerHTML = S + '<path d="m14.5 4.5 5 5-8 8H6.5v-5z" /><path d="M4 20h9" /><path d="M4 4l16 16" /></svg><span class="sm-label">Remove</span>';
      b.addEventListener('click', function () { act(c); });
      group.appendChild(b);
      buttons.push(b);
    });
    if (old) {
      old.replaceWith(group);
      var i = buttons.indexOf(old);
      if (i >= 0) buttons.splice(i, 1);
    } else menu.appendChild(group);
  };
  // the note box above its words
  window.IYUN_UI.placeNote = function (card, n) {
    if (window.innerWidth <= 600) { card.classList.add('pn-sheet'); return; }
    var rect = null, sel = window.getSelection();
    if (sel && sel.rangeCount && !sel.isCollapsed) {
      var rs = Array.prototype.filter.call(sel.getRangeAt(0).getClientRects(), function (r) { return r.width && r.height; });
      if (rs.length) rect = { top: rs[0].top, bottom: rs[rs.length - 1].bottom, left: Math.min.apply(null, rs.map(function (r) { return r.left; })), right: Math.max.apply(null, rs.map(function (r) { return r.right; })) };
    }
    if (!rect && n && n.start) {
      var main = document.getElementById('colMain');
      var a = main && main.querySelector('.w[data-key="' + String(n.start).replace(/"/g, '') + '"]');
      var b = main && main.querySelector('.w[data-key="' + String(n.end || n.start).replace(/"/g, '') + '"]');
      if (a && b) {
        var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        rect = { top: Math.min(ra.top, rb.top), bottom: Math.max(ra.bottom, rb.bottom), left: Math.min(ra.left, rb.left), right: Math.max(ra.right, rb.right) };
      }
    }
    if (!rect || !(rect.bottom - rect.top)) return; // nothing to point at: it stays where the reader puts it
    card.classList.add('pn-anchored');
    var h = card.offsetHeight || 220, w = card.offsetWidth || 420, gap = 12, side = 'above';
    var top = rect.top - h - gap;
    if (top < 64) { top = rect.bottom + gap; side = 'below'; }
    if (top + h > window.innerHeight - 8) top = Math.max(64, window.innerHeight - h - 8);
    var mid = (rect.left + rect.right) / 2, left = Math.max(8, Math.min(window.innerWidth - w - 8, mid - w / 2));
    card.style.top = top + 'px';
    card.style.left = left + 'px';
    card.dataset.side = side;
    card.style.setProperty('--arrow-x', Math.max(18, Math.min(w - 18, mid - left)) + 'px');
  };
})();
