// teaching board page (tch-03): pointer events draw on one canvas in board coordinates, the board is saved after each stroke, nothing leaves the device
(function () {
  'use strict';
  var B = window.IYUN_BOARD,
    cv = document.getElementById('bd-canvas'),
    ctx = cv.getContext('2d'),
    open = B.FIRST,
    items = [],
    unsaved = [], // changes that did not fit in the storage, tried again with the next one
    live = null;
  function $(id) {
    return document.getElementById(id);
  }
  function say(t) {
    $('bd-msg').textContent = t;
  }
  // the pens are stored by their colour on the dark board, a white board needs inks that can be read on it, so an old drawing stays readable when the theme changes
  var INK = { '#ffffff': '#14213d', '#ffd166': '#8a5a00', '#8ecae6': '#1769aa', '#ef476f': '#c2183f' },
    NAMES = { '#ffffff': ['White', 'Black'] };
  function light() {
    var t = document.body.dataset.theme;
    return t === 'light' || t === 'sepia';
  }
  function ground() {
    return light() ? '#ffffff' : '#0b1448';
  }
  function ink(color) {
    return (light() && INK[String(color).toLowerCase()]) || color;
  }
  function paint() {
    ctx.clearRect(0, 0, B.W, B.H);
    ctx.fillStyle = ground();
    ctx.fillRect(0, 0, B.W, B.H);
    items.concat(live ? [live] : []).forEach(function (it) {
      if (it.type === 'label') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = ink(it.color);
        ctx.font = it.size + 'px serif';
        ctx.fillText(it.text, it.x, it.y);
        return;
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = it.erase ? ground() : ink(it.color);
      ctx.lineWidth = it.erase ? it.width * 3 : it.width;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      it.points.forEach(function (p, i) {
        if (i) ctx.lineTo(p[0], p[1]);
        else ctx.moveTo(p[0], p[1]);
      });
      if (it.points.length === 1) ctx.lineTo(it.points[0][0] + 0.1, it.points[0][1]);
      ctx.stroke();
    });
  }
  function pos(ev) {
    var r = cv.getBoundingClientRect();
    return [((ev.clientX - r.left) / r.width) * B.W, ((ev.clientY - r.top) / r.height) * B.H];
  }
  // the board as it is stored now with the changes that are only here, b/c another tab may have drawn on it since
  function reload() {
    var stored = board().items; // first, it empties the changes of a board that is gone
    items = unsaved.reduce(function (list, change) {
      return change(list);
    }, stored);
  }
  // the open board, or the first one when it was deleted in another tab
  function board() {
    var found = B.loadOf(localStorage, open);
    if (found) return found;
    unsaved = [];
    show(B.boards(localStorage)[0].id);
    say('That board was deleted in another tab.');
    return B.loadOf(localStorage, open);
  }
  // each tab keeps its own open board, so two tabs can show two boards
  function show(id) {
    open = id;
    try {
      sessionStorage.setItem('iyun.board.open', id);
    } catch (e) {}
    live = null;
    items = B.loadOf(localStorage, id).items;
    srcs = B.loadOf(localStorage, id).sources;
    drawBoards();
    drawSources();
    paint();
  }
  function drawBoards() {
    var sel = $('bd-board'), all = B.boards(localStorage);
    sel.replaceChildren();
    all.forEach(function (b) {
      sel.appendChild(new Option(b.name, b.id));
    });
    sel.value = open;
    $('bd-delete').disabled = all.length < 2;
  }
  // a drawing that could not be stored would be lost with its board
  function mayLeave() {
    return !unsaved.length || window.confirm('The last changes to this board could not be saved. Leave it anyway?');
  }
  $('bd-board').addEventListener('change', function () {
    var id = this.value;
    if (!mayLeave()) return (this.value = open);
    unsaved = [];
    if (!B.loadOf(localStorage, id)) id = B.boards(localStorage)[0].id;
    show(id);
    say('');
  });
  $('bd-new').addEventListener('click', function () {
    var all = B.boards(localStorage), n = all.length;
    if (n >= B.MAX_BOARDS) return say('You can keep ' + B.MAX_BOARDS + ' boards on this device. Delete one first.');
    if (!mayLeave()) return;
    var used = all.map(function (b) { return b.name; });
    while (used.indexOf('Board ' + (n + 1)) >= 0) n++;
    var name = window.prompt('Name of the new board', 'Board ' + (n + 1));
    if (name === null) return;
    try {
      var id = B.addBoard(localStorage, name);
      unsaved = [];
      show(id);
      say('A new board is open.');
    } catch (e) {
      say('There is no room on this device for another board.');
    }
  });
  $('bd-rename').addEventListener('click', function () {
    var name = window.prompt('Name of this board', $('bd-board').selectedOptions[0].textContent);
    if (name === null) return;
    if (!name.trim()) return say('A board needs a name.');
    try {
      if (!B.renameBoard(localStorage, open, name)) return board();
      drawBoards();
      say('The board is renamed.');
    } catch (e) {
      say('The name could not be saved on this device.');
    }
  });
  $('bd-delete').addEventListener('click', function () {
    var name = $('bd-board').selectedOptions[0].textContent;
    if (!window.confirm('Delete “' + name + '” with its drawing and sources?')) return;
    try {
      var next = B.removeBoard(localStorage, open);
      if (!next) return;
      unsaved = [];
      show(next);
      say('The board is deleted.');
    } catch (e) {
      say('The board could not be deleted.');
    }
  });
  // false when the board was deleted in another tab, the change was meant for that board and goes with it
  function commit(change) {
    var was = open;
    unsaved.push(change);
    reload();
    if (open !== was) {
      paint();
      return false;
    }
    try {
      if (B.saveOf(localStorage, open, 'items', items)) unsaved = [];
    } catch (e) {
      say('The board is too large to keep on this device.');
      paint();
      return false;
    }
    paint();
    return true;
  }
  cv.addEventListener('pointerdown', function (ev) {
    var tool = $('bd-tool').value,
      p = pos(ev);
    if (tool === 'label') {
      var t = $('bd-text').value;
      if (!t.trim()) return say('Type the label text first.');
      var kept = commit(function (list) {
        return B.add(list, {
          type: 'label',
          text: t,
          x: p[0],
          y: p[1],
          size: 36,
          color: $('bd-color').value,
        });
      });
      if (kept) say('Label added.');
      return;
    }
    cv.setPointerCapture && cv.setPointerCapture(ev.pointerId);
    live = {
      type: 'stroke',
      points: [p],
      width: Number($('bd-width').value),
      color: $('bd-color').value,
      erase: tool === 'erase',
    };
    say('');
    paint();
  });
  cv.addEventListener('pointermove', function (ev) {
    if (!live) return;
    live.points.push(pos(ev));
    if (live.points.length > B.MAX_POINTS) live.points.length = B.MAX_POINTS;
    paint();
  });
  function end() {
    if (!live) return;
    var s = live;
    live = null;
    s.points = B.thin(s.points);
    commit(function (list) {
      return B.add(list, s);
    });
  }
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  $('bd-undo').addEventListener('click', function () {
    commit(B.undo);
  });
  document.addEventListener('keydown', function (ev) {
    if (
      (ev.ctrlKey || ev.metaKey) &&
      ev.key === 'z' &&
      !/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)
    ) {
      ev.preventDefault();
      commit(B.undo);
    }
  });
  $('bd-clear').addEventListener('click', function () {
    if (items.length && !window.confirm('Clear the whole board?')) return;
    if (commit(function () {
      return [];
    })) say('The board is clear.');
  });
  $('bd-png').addEventListener('click', function () {
    cv.toBlob(function (b) {
      if (!b) return say('Could not make a picture.');
      var a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = 'board.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }, 'image/png');
  });
  $('bd-full').addEventListener('click', function () {
    var w = $('bd-wrap');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (w.requestFullscreen) w.requestFullscreen().catch(function () {});
    else say('Full screen is not available here.');
  });
  // pinned sources
  var srcs = [];
  function keepSources() {
    try {
      return B.saveOf(localStorage, open, 'sources', srcs);
    } catch (e) {
      return false;
    }
  }
  function drawSources() {
    var ul = $('bd-srcs');
    ul.textContent = '';
    srcs.forEach(function (s) {
      var li = document.createElement('li'),
        a = document.createElement('a'),
        rm = document.createElement('button');
      a.textContent = s.label;
      a.href = s.url;
      rm.type = 'button';
      rm.className = 'btn secondary';
      rm.textContent = 'Remove';
      rm.setAttribute('aria-label', 'Remove ' + s.label);
      rm.addEventListener('click', function () {
        var was = open, now = board().sources;
        if (open !== was) return;
        srcs = now.filter(function (x) {
          return x.url !== s.url;
        });
        var kept = keepSources();
        if (!kept) srcs = board().sources;
        $('bd-src-msg').textContent = kept ? 'Removed.' : 'The change could not be saved on this device.';
        drawSources();
      });
      li.appendChild(a);
      li.appendChild(document.createTextNode(' '));
      li.appendChild(rm);
      ul.appendChild(li);
    });
  }
  $('bd-src').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.isComposing) $('bd-src-add').click();
  });
  $('bd-src-add').addEventListener('click', function () {
    var R = window.IYUN_REF,
      typed = $('bd-src').value.trim(),
      msg = $('bd-src-msg');
    if (!typed) return (msg.textContent = 'Type a text first.');
    var was = open;
    srcs = board().sources; // another tab may have pinned one
    if (open !== was) return;
    if (srcs.length >= B.MAX_SOURCES) return (msg.textContent = 'The list is full.');
    var r = R ? R.resolve(typed) : null,
      c = r && (r.status === 'exact' || r.status === 'section') && r.candidates && r.candidates[0];
    if (!c)
      return (msg.textContent =
        'That text was not found. Try a name and number such as Berakhot 2a.');
    if (
      srcs.some(function (s) {
        return s.url === c.url;
      })
    )
      return (msg.textContent = 'That text is already pinned.');
    srcs.push({ label: typed, url: c.url });
    if (!keepSources()) {
      srcs.pop();
      return (msg.textContent = 'There is no room on this device for another source.');
    }
    $('bd-src').value = '';
    msg.textContent = 'Pinned.';
    drawSources();
  });
  // a change in another tab shows here at once, so undo takes back what is seen
  window.addEventListener('storage', function (e) {
    if ([B.KEY, B.SKEY, B.BKEY, null].indexOf(e.key) < 0) return;
    srcs = board().sources;
    reload();
    drawBoards();
    drawSources();
    paint();
  });
  // the first pen is white chalk on the dark board and black ink on the white one
  function theme() {
    Array.prototype.forEach.call($('bd-color').options, function (o) {
      if (NAMES[o.value]) o.textContent = NAMES[o.value][light() ? 1 : 0];
    });
    $('bd-wrap').classList.toggle('bd-light', light());
    paint();
  }
  new MutationObserver(theme).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
  var last = B.FIRST;
  try {
    last = sessionStorage.getItem('iyun.board.open') || B.FIRST;
  } catch (e) {}
  show(B.loadOf(localStorage, last) ? last : B.boards(localStorage)[0].id);
  theme();
})();
