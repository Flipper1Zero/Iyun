// teaching board page (tch-03): pointer events draw on one canvas in board coordinates, each board is saved after every change, nothing leaves the device
(function () {
  'use strict';
  var B = window.IYUN_BOARD,
    cv = document.getElementById('bd-canvas'),
    ctx = cv.getContext('2d'),
    store = B.migrate(localStorage),
    items = [],
    srcs = [],
    live = null;
  function $(id) {
    return document.getElementById(id);
  }
  function say(t) {
    $('bd-msg').textContent = t;
  }
  function active() {
    return B.activeBoard(store);
  }
  function persist(next) {
    try {
      store = B.saveStore(localStorage, next);
      return true;
    } catch (e) {
      say('The board is too large to keep on this device.');
      return false;
    }
  }
  function paint() {
    ctx.clearRect(0, 0, B.W, B.H);
    ctx.fillStyle = '#0b1448';
    ctx.fillRect(0, 0, B.W, B.H);
    items.concat(live ? [live] : []).forEach(function (it) {
      if (it.type === 'label') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = it.color;
        ctx.font = it.size + 'px serif';
        ctx.fillText(it.text, it.x, it.y);
        return;
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = it.erase ? '#0b1448' : it.color;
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
  function commit(list) {
    items = list;
    persist(B.setItems(store, store.activeId, items, Date.now()));
    paint();
  }
  function drawBoards() {
    var sel = $('bd-board');
    sel.textContent = '';
    store.boards.forEach(function (b) {
      var o = document.createElement('option');
      o.value = b.id;
      o.textContent = b.name;
      sel.appendChild(o);
    });
    sel.value = store.activeId;
    $('bd-delete').disabled = store.boards.length <= 1;
  }
  function showActive() {
    var b = active();
    items = b.items;
    srcs = b.sources;
    live = null;
    drawBoards();
    paint();
    drawSources();
  }
  cv.addEventListener('pointerdown', function (ev) {
    var tool = $('bd-tool').value,
      p = pos(ev);
    if (tool === 'label') {
      var t = $('bd-text').value;
      if (!t.trim()) return say('Type the label text first.');
      commit(
        B.add(items, {
          type: 'label',
          text: t,
          x: p[0],
          y: p[1],
          size: 36,
          color: $('bd-color').value,
        })
      );
      say('Label added.');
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
    commit(B.add(items, s));
  }
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  $('bd-undo').addEventListener('click', function () {
    commit(B.undo(items));
  });
  document.addEventListener('keydown', function (ev) {
    if (
      (ev.ctrlKey || ev.metaKey) &&
      ev.key === 'z' &&
      !/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)
    ) {
      ev.preventDefault();
      commit(B.undo(items));
    }
  });
  $('bd-clear').addEventListener('click', function () {
    if (items.length && !window.confirm('Clear the whole board?')) return;
    commit([]);
    say('The board is clear.');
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
  // saved boards: switch, create, rename and delete, each board keeps its own drawing and pinned sources
  $('bd-board').addEventListener('change', function () {
    if (this.value === store.activeId) return;
    persist(B.setActive(store, this.value));
    showActive();
    say('');
  });
  $('bd-new').addEventListener('click', function () {
    if (store.boards.length >= B.MAX_BOARDS)
      return say('You can keep up to ' + B.MAX_BOARDS + ' boards on this device.');
    var name = window.prompt('Name for the new board', 'Board ' + (store.boards.length + 1));
    if (name == null) return;
    var id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var res = B.addBoard(store, name, id, Date.now());
    if (!res.board)
      return say('You can keep up to ' + B.MAX_BOARDS + ' boards on this device.');
    if (!persist(res.state)) return;
    showActive();
    say('Opened ' + res.board.name + '.');
  });
  $('bd-rename').addEventListener('click', function () {
    var cur = active();
    var name = window.prompt('Rename this board', cur.name);
    if (name == null) return;
    name = B.cleanName(name, '');
    if (!name) return say('Type a board name.');
    if (!persist(B.renameBoard(store, cur.id, name))) return;
    drawBoards();
    say('Board renamed.');
  });
  $('bd-delete').addEventListener('click', function () {
    if (store.boards.length <= 1) return say('Keep at least one board.');
    var cur = active();
    if (!window.confirm('Delete “' + cur.name + '” and its drawing? This cannot be undone.'))
      return;
    if (!persist(B.deleteBoard(store, cur.id))) return;
    showActive();
    say('Board deleted.');
  });
  // pinned sources, one list for each board
  function drawSources() {
    var ul = $('bd-srcs');
    ul.textContent = '';
    srcs.forEach(function (s, i) {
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
        srcs.splice(i, 1);
        if (!persist(B.setSources(store, store.activeId, srcs))) return;
        drawSources();
        $('bd-src-msg').textContent = 'Removed.';
      });
      li.appendChild(a);
      li.appendChild(document.createTextNode(' '));
      li.appendChild(rm);
      ul.appendChild(li);
    });
  }
  $('bd-src-add').addEventListener('click', function () {
    var R = window.IYUN_REF,
      typed = $('bd-src').value.trim(),
      msg = $('bd-src-msg');
    if (!typed) return (msg.textContent = 'Type a text first.');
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
    if (!persist(B.setSources(store, store.activeId, srcs))) return;
    $('bd-src').value = '';
    msg.textContent = 'Pinned.';
    drawSources();
  });
  showActive();
})();
