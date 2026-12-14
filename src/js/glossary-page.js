// draws the starter glossary (glossary.js) as one table per group on glossary.html
(function () {
  'use strict';
  var G = window.IYUN_GLOSSARY,
    box = document.getElementById('glossary');
  if (!G || !box) return;
  var groups = [];
  G.ENTRIES.forEach(function (e) {
    var last = groups[groups.length - 1];
    if (!last || last.name !== e.g) groups.push((last = { name: e.g, items: [] }));
    last.items.push(e);
  });
  groups.forEach(function (g, i) {
    var h = document.createElement('h2');
    h.id = 'g' + (i + 1);
    h.textContent = g.name;
    var wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    var table = document.createElement('table');
    table.className = 'letter-table gloss-table';
    var cap = document.createElement('caption');
    cap.className = 'visually-hidden';
    cap.textContent = g.name;
    table.appendChild(cap);
    var head = document.createElement('thead');
    head.innerHTML =
      '<tr><th scope="col">Word or phrase</th><th scope="col">Said</th><th scope="col">Meaning</th></tr>';
    table.appendChild(head);
    var body = document.createElement('tbody');
    g.items.forEach(function (e) {
      var tr = document.createElement('tr'),
        he = document.createElement('th'),
        say = document.createElement('td'),
        en = document.createElement('td');
      he.scope = 'row';
      he.lang = 'he';
      he.dir = 'rtl';
      he.className = 'heb-print gloss-he';
      he.textContent = e.he;
      say.textContent = e.say;
      en.textContent = e.en;
      tr.append(he, say, en);
      body.appendChild(tr);
    });
    table.appendChild(body);
    wrap.appendChild(table);
    box.append(h, wrap);
  });
})();
