// teaching board page (tch-03): pointer events draw on one canvas in board coordinates, the board is saved after each stroke, nothing leaves the device
(function () {
  'use strict';
  var B = window.IYUN_BOARD,
    cv = document.getElementById('bd-canvas'),
    ctx = cv.getContext('2d'),
    board = B.snapshot(localStorage, B.KEY),
    sources = B.snapshot(localStorage, B.SKEY),
    items = board.items,
    srcs = sources.items,
    owner = board.owner,
    blocked = false,
    live = null;
  function $(id) {
    return document.getElementById(id);
  }
  function say(t) {
    $('bd-msg').textContent = t;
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
  function freeze() {
    blocked = true;
    live = null;
    items = [];
    srcs = [];
    paint();
    drawSources();
    say('The account or local data changed. Reload this page before editing.');
    $('bd-src-msg').textContent = 'Reload before editing pinned texts.';
  }
  function usable() {
    if (blocked) return false;
    try {
      if (window.IYUN_CLOUD && window.IYUN_CLOUD.storageBlocked) {
        freeze();
        return false;
      }
      if (localStorage.getItem(B.OWNER) !== owner) {
        freeze();
        return false;
      }
      return true;
    } catch (e) {
      freeze();
      return false;
    }
  }
  function refresh(key) {
    if (!usable()) return;
    var old = key === B.KEY ? board : sources;
    var next = B.snapshot(localStorage, key);
    // A removed private key can be an account transition, even before the owner
    // marker changes. The editor never re-creates that data until a fresh page.
    if ((old.valid && old.raw !== null && next.valid && next.raw === null) ||
        (next.valid && next.owner !== owner)) {
      freeze();
      return;
    }
    if (key === B.KEY) {
      board = next;
      items = next.items;
      live = null;
      paint();
      say(next.valid ? 'The board changed in another tab. Try the edit again.' :
        'The saved board is unreadable. It has not been replaced.');
    } else {
      sources = next;
      srcs = next.items;
      drawSources();
      $('bd-src-msg').textContent = next.valid ? 'Pinned texts changed in another tab.' :
        'The saved pinned texts are unreadable. They have not been replaced.';
    }
  }
  function commit(list) {
    if (!usable()) return false;
    var result = B.saveIfCurrent(localStorage, B.KEY, board, list);
    if (result === 'saved') {
      board = B.snapshot(localStorage, B.KEY);
      if (!board.valid || board.owner !== owner) {
        freeze();
        return false;
      }
      items = board.items;
      paint();
      return true;
    }
    if (result === 'owner') freeze();
    else if (result === 'changed') refresh(B.KEY);
    else {
      say(result === 'storage' ? 'The board could not be saved on this device.' :
        'The saved board is unreadable. It has not been replaced.');
      paint();
    }
    return false;
  }
  cv.addEventListener('pointerdown', function (ev) {
    if (!usable()) return;
    if (!board.valid) return say('The saved board is unreadable. It has not been replaced.');
    var tool = $('bd-tool').value,
      p = pos(ev);
    if (tool === 'label') {
      var t = $('bd-text').value;
      if (!t.trim()) return say('Type the label text first.');
      if (commit(
        B.add(items, {
          type: 'label',
          text: t,
          x: p[0],
          y: p[1],
          size: 36,
          color: $('bd-color').value,
        })
      )) say('Label added.');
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
    if (!live || !usable()) return;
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
    if (commit([])) say('The board is clear.');
  });
  $('bd-png').addEventListener('click', function () {
    if (!usable()) return;
    cv.toBlob(function (b) {
      if (!usable()) return;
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
  function commitSources(list) {
    if (!usable()) return false;
    var result = B.saveIfCurrent(localStorage, B.SKEY, sources, list);
    if (result === 'saved') {
      sources = B.snapshot(localStorage, B.SKEY);
      if (!sources.valid || sources.owner !== owner) {
        freeze();
        return false;
      }
      srcs = sources.items;
      drawSources();
      return true;
    }
    if (result === 'owner') freeze();
    else if (result === 'changed') refresh(B.SKEY);
    else $('bd-src-msg').textContent = result === 'storage' ?
      'Pinned texts could not be saved on this device.' : 'The saved pinned texts are unreadable. They have not been replaced.';
    return false;
  }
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
        if (commitSources(srcs.filter(function (x) { return x.url !== s.url; }))) {
          $('bd-src-msg').textContent = 'Removed.';
        }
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
    if (!usable()) return;
    if (!sources.valid) return ($('bd-src-msg').textContent = 'The saved pinned texts are unreadable. They have not been replaced.');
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
    if (commitSources(srcs.concat([{ label: typed, url: c.url }]))) {
      $('bd-src').value = '';
      msg.textContent = 'Pinned.';
    }
  });
  window.addEventListener('storage', function (e) {
    if (e.key === null || e.key === B.OWNER) {
      if (e.key === null || e.newValue !== owner) freeze();
      return;
    }
    if (e.key === B.KEY || e.key === B.SKEY) {
      if (e.newValue === null) freeze();
      else refresh(e.key);
    }
  });
  drawSources();
  paint();
  if (sources.owner !== owner || !usable()) freeze();
  else if (!board.valid) say('The saved board is unreadable. It has not been replaced.');
  if (!sources.valid) $('bd-src-msg').textContent = 'The saved pinned texts are unreadable. They have not been replaced.';
})();
