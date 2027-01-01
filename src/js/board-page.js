// teaching board page (tch-03): pointer events draw on one canvas in board coordinates, the board is saved after each stroke, nothing leaves the device
(function () {
  'use strict';
  var B = window.IYUN_BOARD,
    cv = document.getElementById('bd-canvas'),
    ctx = cv.getContext('2d'),
    items = B.load(localStorage),
    unsaved = [], // changes that did not fit in the storage, tried again with the next one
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
  // the board as it is stored now with the changes that are only here, b/c another tab may have drawn on it since
  function reload() {
    items = unsaved.reduce(function (list, change) {
      return change(list);
    }, B.load(localStorage));
  }
  function commit(change) {
    unsaved.push(change);
    reload();
    try {
      B.save(localStorage, items);
      unsaved = [];
    } catch (e) {
      say('The board is too large to keep on this device.');
    }
    paint();
  }
  cv.addEventListener('pointerdown', function (ev) {
    var tool = $('bd-tool').value,
      p = pos(ev);
    if (tool === 'label') {
      var t = $('bd-text').value;
      if (!t.trim()) return say('Type the label text first.');
      commit(function (list) {
        return B.add(list, {
          type: 'label',
          text: t,
          x: p[0],
          y: p[1],
          size: 36,
          color: $('bd-color').value,
        });
      });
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
    commit(function () {
      return [];
    });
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
  // pinned sources
  var srcs = B.loadSources(localStorage);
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
        srcs = B.loadSources(localStorage).filter(function (x) {
          return x.url !== s.url;
        });
        B.saveSources(localStorage, srcs);
        drawSources();
        $('bd-src-msg').textContent = 'Removed.';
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
    srcs = B.loadSources(localStorage); // another tab may have pinned one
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
    B.saveSources(localStorage, srcs);
    $('bd-src').value = '';
    msg.textContent = 'Pinned.';
    drawSources();
  });
  // a change in another tab shows here at once, so undo takes back what is seen
  window.addEventListener('storage', function (e) {
    if (e.key === B.KEY || e.key === null) {
      reload();
      paint();
    }
    if (e.key === B.SKEY || e.key === null) {
      srcs = B.loadSources(localStorage);
      drawSources();
    }
  });
  drawSources();
  paint();
})();
