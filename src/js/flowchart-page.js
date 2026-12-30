// flowchart page: lists the charts saved on this device, opens one in the shared chart editor with the room of a full page, and keeps a plain outline beside it, the daf a chart belongs to is found with the shared reference resolver and linked only when it is exact
(function () {
  'use strict';
  var F = window.IYUN_FLOWCHART,
    R = window.IYUN_REF,
    FLOW = window.IYUN_PERSONAL_FLOW,
    editor = null,
    cur = null;
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function msg(t) {
    $('fc-msg').textContent = t;
  }
  function drawList() {
    var all = F.list(localStorage),
      ul = $('fc-list');
    $('fc-summary').textContent = all.length
      ? all.length + (all.length === 1 ? ' chart' : ' charts') + ' saved on this device.'
      : 'You have no saved charts yet.';
    ul.textContent = '';
    all.forEach(function (c) {
      var li = el('li'),
        b = el(
          'button',
          'btn secondary',
          c.title + ' (' + c.count + (c.count === 1 ? ' step)' : ' steps)')
        );
      b.type = 'button';
      b.addEventListener('click', function () {
        openChart(c.ref);
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
  }
  function drawOutline(nodes) {
    var ul = $('fc-outline');
    ul.textContent = '';
    var lines = F.outline(nodes);
    if (!lines.length) {
      ul.appendChild(el('li', null, 'This chart has no steps yet.'));
      return;
    }
    var stack = [ul];
    lines.forEach(function (l) {
      while (stack.length > l.depth + 1) stack.pop();
      while (stack.length < l.depth + 1) {
        var sub = el('ul'),
          last = stack[stack.length - 1].lastElementChild;
        (last || stack[stack.length - 1]).appendChild(sub);
        stack.push(sub);
      }
      var li = el('li');
      li.appendChild(el('bdi', null, l.label));
      if (l.linked) li.append(' (reader passage ' + (l.segment + 1) + ')');
      stack[stack.length - 1].appendChild(li);
    });
  }
  function openChart(ref) {
    if (!F.parseRef(ref)) return;
    cur = ref;
    $('fc-work').hidden = false;
    $('fc-work-h').textContent = F.title(ref);
    var open = F.openUrl(ref);
    $('fc-open').hidden = !open;
    if (open) $('fc-open').href = open;
    $('fc-editor').textContent = '';
    msg('');
    editor = FLOW.mount($('fc-editor'), {
      key: F.KEY,
      ref: ref,
      linksToPassage: false,
      // the page has no reader, so a step is not linked to a passage from here, the link is made in the reader
      current: function () {
        return -1;
      },
      text: function () {
        return '';
      },
      open: function () {
        if (open) location.href = open;
      },
      onChange: function (nodes) {
        drawOutline(nodes);
        drawList();
      },
    });
    var q = new URLSearchParams(location.search);
    q.set('ref', ref);
    history.replaceState(null, '', location.pathname + '?' + q.toString());
    $('fc-work').scrollIntoView({ block: 'start' });
  }
  $('fc-new').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var r = R.resolve($('fc-ref').value);
    var hit = r && r.status === 'exact' && r.candidates && r.candidates[0];
    var ref = hit ? F.refFromUrl(hit.url) : null;
    if (!ref) {
      $('fc-ref-note').textContent =
        'Choose one daf, for example Berakhot 2a. Charts for other texts are made in the book reader.';
      return;
    }
    $('fc-ref-note').textContent = 'Matches ' + F.title(ref) + '.';
    openChart(ref);
  });
  $('fc-print').addEventListener('click', function () {
    window.print();
  });
  $('fc-delete').addEventListener('click', function () {
    if (!cur || !window.confirm('Delete this chart from this device?')) return;
    if (!editor || !editor.canRemove() || !F.remove(localStorage, editor.ref)) {
      msg('Could not delete this chart. Copy any unsaved work and reopen the chart.');
      return;
    }
    cur = null;
    $('fc-work').hidden = true;
    $('fc-editor').textContent = '';
    drawList();
    var q = new URLSearchParams(location.search);
    q.delete('ref');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : ''));
    $('fc-summary').focus && $('fc-summary').focus();
  });
  drawList();
  var want = new URLSearchParams(location.search).get('ref');
  if (want && F.parseRef(want)) openChart(want);
})();
