// shiur pointer on the daf: the teacher (lead mode) picks a phrase and the students who follow see it light up for a few seconds
// nothing is saved anywhere, the server just relays it (and rate limits it)
(function () {
  'use strict';
  var cloud = window.IYUN_CLOUD,
    SHOW_MS = 8000,
    timer = null;
  var btn = document.getElementById('pnPoint');
  function dafId() {
    var d = window.IYUN_DAF_NOW && window.IYUN_DAF_NOW();
    return d ? d.name + ' ' + d.daf : '';
  }
  function leading() {
    return !!(cloud && cloud.user && cloud.liveRoom() && cloud.liveMode() === 'lead');
  }
  function sync() {
    if (btn) btn.hidden = !leading();
  }
  // the Point button lives in the markup toolbar, which starts folded away, so leading opens it
  window.addEventListener('iyun:livemode', function () {
    var sw = document.getElementById('showMarkbar');
    if (cloud && cloud.liveMode() === 'lead' && sw && !sw.checked) {
      sw.checked = true;
      sw.dispatchEvent(new Event('change'));
    }
  });
  function clear() {
    Array.prototype.forEach.call(
      document.querySelectorAll('#colMain .w[data-pointer]'),
      function (w) {
        delete w.dataset.pointer;
      }
    );
  }
  // students: only while following (or leading), so someone reading ahead is never pulled around
  window.addEventListener('iyun:cloudpointer', function (e) {
    var d = e.detail || {};
    if (!cloud || cloud.liveMode() === 'off' || d.ref !== dafId()) return;
    var ws = Array.prototype.slice.call(document.querySelectorAll('#colMain .w')),
      a = -1,
      b = -1;
    ws.forEach(function (w, i) {
      if (w.dataset.key === d.start) a = i;
      if (w.dataset.key === d.end) b = i;
    });
    if (a < 0 || b < a) return;
    clear();
    for (var i = a; i <= b; i++) ws[i].dataset.pointer = '1';
    ws[a].scrollIntoView({ block: 'center' });
    clearTimeout(timer);
    timer = setTimeout(clear, SHOW_MS);
  });
  // teacher: tap the first word, then the last (the same two-tap pick as phrase notes), the range goes to the group
  var first = null,
    picking = false;
  function setPicking(on) {
    picking = on;
    first = null;
    if (btn) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var hint = document.getElementById('pnPointHint');
    if (hint) hint.textContent = on ? 'Tap the first word to point at, then the last.' : '';
  }
  function pick(w) {
    if (!first) {
      first = w;
      return;
    }
    var ws = Array.prototype.slice.call(document.querySelectorAll('#colMain .w')),
      a = ws.indexOf(first),
      b = ws.indexOf(w);
    if (a > b) {
      var t = a;
      a = b;
      b = t;
    }
    var quote = ws
      .slice(a, b + 1)
      .map(function (x) {
        return x.textContent.trim();
      })
      .join(' ');
    var start = ws[a].dataset.key,
      end = ws[b].dataset.key;
    setPicking(false);
    cloud
      .request('rooms/' + cloud.liveRoom() + '/pointer', {
        method: 'POST',
        body: JSON.stringify({ ref: dafId(), start: start, end: end, quote: quote }),
      })
      .catch(function () {});
  }
  if (btn)
    btn.addEventListener('click', function () {
      if (leading()) setPicking(!picking);
    });
  window.IYUN_POINTER = {
    picking: function () {
      return picking;
    },
    pick: pick,
  };
  window.addEventListener('iyun:livemode', sync);
  window.addEventListener('iyun:daf', sync);
  sync();
})();
