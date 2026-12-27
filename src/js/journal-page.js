// learning journal page (lrn-11): one entry edited at a time, a list that can be searched and narrowed by tag, text built with textcontent only
(function () {
  'use strict';
  var J = window.IYUN_JOURNAL,
    R = window.IYUN_REF,
    cur = null,
    link = null;
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, text) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text;
    return n;
  }
  function svgEl(tag, attrs) {
    var n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) {
      n.setAttribute(k, attrs[k]);
    });
    return n;
  }
  var narrowMap = window.matchMedia('(max-width: 600px)');
  function shortLabel(t) {
    var cap = narrowMap.matches ? 14 : 20;
    return t.length > cap ? t.slice(0, cap - 1) + '…' : t;
  }
  // draws the linked texts and the shared tags as an svg picture; the list below is the accessible text form
  function drawVisual(all) {
    var box = $('jr-map-visual'),
      graph = J.mapGraph(all, narrowMap.matches),
      layout = J.mapLayout(graph, narrowMap.matches ? 360 : 720, 420);
    box.textContent = '';
    if (!layout.nodes.length) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    var summary =
      (graph.totalNodes > layout.nodes.length ? layout.nodes.length + ' of ' + graph.totalNodes : layout.nodes.length) +
      (graph.totalNodes === 1 ? ' text' : ' texts') +
      ', ' +
      (graph.candidateEdges > layout.edges.length ? layout.edges.length + ' of ' + graph.candidateEdges : layout.edges.length) +
      (graph.candidateEdges === 1 ? ' connection' : ' connections');
    box.appendChild(el('p', 'Showing ' + summary + ' among the displayed texts. The most-linked and most-recent texts are shown first; the full linked-text list is below.'));
    var svg = svgEl('svg', {
      viewBox: '0 0 ' + layout.width + ' ' + layout.height,
      role: 'img',
      'aria-label': 'Knowledge map: ' + summary + ' from your journal links.',
      focusable: 'false',
    });
    var edgeGroup = svgEl('g', { class: 'jr-map-edges' });
    layout.edges.forEach(function (e) {
      edgeGroup.appendChild(
        svgEl('line', {
          class: 'jr-map-edge',
          x1: e.x1,
          y1: e.y1,
          x2: e.x2,
          y2: e.y2,
        })
      );
    });
    svg.appendChild(edgeGroup);
    layout.nodes.forEach(function (n) {
      var g = svgEl('g', { class: 'jr-map-node' });
      var title = svgEl('title');
      title.textContent =
        n.label +
        ': ' +
        n.count +
        (n.count === 1 ? ' entry' : ' entries') +
        (n.tags.length ? '; tags: ' + n.tags.slice(0, 5).join(', ') + (n.tags.length > 5 ? ' (+' + (n.tags.length - 5) + ' more)' : '') : '');
      g.appendChild(title);
      g.appendChild(svgEl('circle', { cx: n.x, cy: n.y, r: n.r }));
      var label = svgEl('text', { x: n.x, y: n.y + n.r + 16, 'text-anchor': 'middle' });
      label.textContent = shortLabel(n.label);
      g.appendChild(label);
      var count = svgEl('text', {
        class: 'jr-map-count',
        x: n.x,
        y: n.y + n.r + 31,
        'text-anchor': 'middle',
      });
      count.textContent = String(n.count);
      g.appendChild(count);
      svg.appendChild(g);
    });
    box.appendChild(svg);
  }
  function today() {
    var d = new Date();
    return (
      d.getFullYear() +
      '-' +
      String(d.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(d.getDate()).padStart(2, '0')
    );
  }
  function newId() {
    return 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function say(t) {
    $('jr-msg').textContent = t;
  }
  // the message says what was deleted and offers it back until something else is said
  function deleted(text, entry) {
    var b = el('button', 'Undo');
    b.type = 'button';
    b.className = 'btn secondary';
    b.addEventListener('click', function () {
      J.save(localStorage, entry);
      draw();
      fill(entry);
      say('Brought back.');
    });
    $('jr-msg').replaceChildren(text + ' ', b);
  }
  function shown() {
    return J.filter(J.load(localStorage), { tag: $('jr-tag').value, query: $('jr-q').value });
  }
  function fill(e) {
    cur = e ? e.id : newId();
    $('jr-date').value = e ? e.date : today();
    $('jr-place').value = e ? e.place : '';
    $('jr-ref').value = e ? e.linkLabel : '';
    link = e ? { url: e.link, label: e.linkLabel } : null;
    $('jr-text').value = e ? e.text : '';
    $('jr-tags').value = e ? e.tags.join(', ') : '';
    $('jr-form-h').textContent = e ? 'Edit this entry' : 'Write';
    say('');
  }
  function tagMenu(all) {
    var sel = $('jr-tag'),
      keep = sel.value;
    sel.textContent = '';
    var o = el('option', 'All tags');
    o.value = '';
    sel.appendChild(o);
    J.tagCounts(all).forEach(function (t) {
      var x = el('option', t.tag + ' (' + t.count + ')');
      x.value = t.tag;
      sel.appendChild(x);
    });
    sel.value = keep;
    if (sel.value !== keep) sel.value = '';
  }
  function draw() {
    var all = J.load(localStorage),
      list = $('jr-list'),
      s = J.streak(all, today());
    tagMenu(all);
    $('jr-summary').textContent = all.length
      ? all.length +
        (all.length === 1 ? ' entry' : ' entries') +
        (s > 1 ? ', written on ' + s + ' days in a row.' : '.')
      : 'You have not written anything yet.';
    var map = J.textMap(all),
      mu = $('jr-map');
    drawVisual(all);
    mu.textContent = '';
    $('jr-map-note').textContent = map.length
      ? ''
      : 'Link an entry to a text and it is listed here.';
    map.forEach(function (m) {
      var li = el('li'),
        a = el('a', m.label);
      a.href = m.url;
      li.appendChild(a);
      li.appendChild(
        el('span', ': ' + m.count + (m.count === 1 ? ' entry' : ' entries') + ', last ' + m.last)
      );
      mu.appendChild(li);
    });
    list.textContent = '';
    var found = shown();
    if (all.length && found.length !== all.length)
      $('jr-summary').textContent = found.length
        ? found.length + ' of ' + all.length + ' entries match.'
        : 'No entry matches. Clear the search or the tag to see all ' + all.length + '.';
    found.forEach(function (e) {
      var li = el('li'),
        b = el('button', e.date + (e.place ? ' · ' + e.place : ''));
      b.type = 'button';
      b.className = 'btn secondary';
      b.addEventListener('click', function () {
        fill(e);
        $('jr-text').focus();
      });
      li.appendChild(b);
      if (e.link) {
        var a = el('a', 'Open ' + (e.linkLabel || 'the text'));
        a.className = 'tap-line';
        a.href = e.link;
        li.appendChild(el('p')).appendChild(a);
      }
      li.appendChild(el('p', e.text.length > 160 ? e.text.slice(0, 160) + '…' : e.text));
      if (e.tags.length) li.appendChild(el('p', 'Tags: ' + e.tags.join(', ')));
      list.appendChild(li);
    });
  }
  $('jr-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    if (!J.validDate($('jr-date').value)) return say('Choose a date.');
    // the text typed in the link field is looked up again only when it changed, an unclear one is not guessed
    var typed = $('jr-ref').value.trim(),
      use = null;
    if (typed && link && link.label === typed) use = link;
    else if (typed) {
      var id = cur;
      var r = R ? R.resolve(typed) : null;
      if (r && (r.status === 'unverified' || r.status === 'unavailable')) {
        say('Checking the edition…');
        r = await R.verify(typed);
        if (id !== cur || $('jr-ref').value.trim() !== typed) return;
      }
      var c =
          r && (r.status === 'exact' || r.status === 'section') && r.candidates && r.candidates[0];
      if (!c)
        return say(
          'That text was not found. Try a name and number such as Berakhot 2a, or clear the field.'
        );
      use = { url: c.url, label: typed };
    }
    var saved = J.save(localStorage, {
      link: use ? use.url : '',
      linkLabel: use ? use.label : '',
      id: cur,
      date: $('jr-date').value,
      place: $('jr-place').value,
      text: $('jr-text').value,
      tags: $('jr-tags').value,
    });
    if (!saved) return say('Could not save. Write something first, or export and remove an old entry if your journal is full.');
    say('Saved on this device.');
    draw();
  });
  $('jr-new').addEventListener('click', function () {
    fill(null);
    $('jr-text').focus();
  });
  $('jr-delete').addEventListener('click', function () {
    var gone = J.load(localStorage).find(function (e) {
      return e.id === cur;
    });
    J.remove(localStorage, cur);
    fill(null);
    draw();
    if (gone) deleted('The entry of ' + gone.date + ' was deleted.', gone);
    else say('Cleared.');
  });
  $('jr-filter').addEventListener('submit', function (ev) {
    ev.preventDefault();
  });
  $('jr-q').addEventListener('input', draw);
  $('jr-tag').addEventListener('change', draw);
  $('jr-copy').addEventListener('click', function () {
    var t = J.toText(shown());
    if (!t) return say('There is nothing to copy.');
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(
      function () {
        say('Copied.');
      },
      function () {
        say('Could not copy.');
      }
    );
  });
  $('jr-download').addEventListener('click', function () {
    var t = J.toText(shown());
    if (!t) return say('There is nothing to download.');
    var a = el('a');
    a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain' }));
    a.download = 'journal.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
  if (narrowMap.addEventListener)
    narrowMap.addEventListener('change', function () { drawVisual(J.load(localStorage)); });
  else if (narrowMap.addListener)
    narrowMap.addListener(function () { drawVisual(J.load(localStorage)); });
  fill(null);
  draw();
})();
