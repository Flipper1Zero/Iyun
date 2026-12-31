// res-01 panel: the related sources of the passage on screen, grouped by link type, with a type filter and the provenance of the data, no data and offline are said plainly, the api is mount(root, { ref, book, getShard: () => Promise<{sections}|null>, resolve: (text) => url|null, label })
(function (root) {
  'use strict';
  function el(tag, cls, text) {
    var n = root.document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function inspectTarget(li, edge, host) {
    var label = el('bdi', null, edge.o);
    li.append(label);
    if (!root.IYUN_REF || !root.IYUN_LIB || !/ [1-9]\d*:[1-9]\d*$/.test(edge.o)) {
      li.append(el('small', 'muted', ' · exact location not checked'));
      return;
    }
    var check = el('button', 'btn secondary', 'Check edition');
    check.type = 'button';
    check.setAttribute('aria-label', 'Check edition for ' + edge.o);
    var note = el('small', 'muted');
    note.setAttribute('role', 'status');
    li.append(' ', check, note);
    check.onclick = async function () {
      check.disabled = true;
      note.textContent = ' Checking the destination…';
      try {
        var result = await root.IYUN_REF.verify(edge.o);
        if (!host.contains(li)) return;
        var candidate = root.IYUN_RELATED.editionTarget(edge.o, result);
        if (!candidate) {
          note.textContent = ' No exact edition and line confirmed.';
          return;
        }
        var lib = root.IYUN_LIB, record = await lib.book(candidate.edition);
        var item = record.outline.find(function (o) { return String(o.id) === candidate.section; });
        var section = item && await lib.section(record, item);
        if (!host.contains(li)) return;
        var line = section && section.pairs && section.pairs.filter(function (p) {
          return p.he || p.en;
        })[candidate.segment - 1];
        var original = section && section.pairs && section.pairs[candidate.segment - 1];
        if (!line || line !== original || !line.he || !record.heV || !record.heV.title) {
          note.textContent = ' The exact Hebrew line and edition could not be confirmed.';
          return;
        }
        var link = el('a', null, edge.o);
        link.href = candidate.url;
        label.replaceWith(link);
        check.remove();
        note.textContent = ' Hebrew edition · ' + lib.licenseText(record.heV) +
          '. Only the destination was checked. The relationship is not rabbi-reviewed.';
      } catch (e) {
        note.textContent = ' The edition could not be loaded. Try again when connected.';
      } finally {
        check.disabled = false;
      }
    };
  }
  function mount(host, o) {
    var R = root.IYUN_RELATED;
    host.replaceChildren();
    var status = el('p', 'small muted', 'Loading related sources…');
    status.setAttribute('role', 'status');
    var filter = el('select');
    filter.setAttribute('aria-label', 'Show link type');
    var list = el('div', 'related-list');
    host.append(el('p', null, 'Related sources for ' + o.ref + '.'), status);
    o.getShard().then(
      function (shard) {
        if (status.parentNode !== host) return;
        if (!shard || shard.book !== o.book) {
          status.textContent = 'No related-source data is available for ' + o.book + ' yet.';
          return;
        }
        var groups = R.forRef(shard.sections, o.ref);
        if (!groups.length) {
          status.textContent = 'No related sources are recorded for this passage.';
          return;
        }
        var total = groups.reduce(function (n, g) {
          return n + g.edges.length;
        }, 0);
        status.textContent =
          total +
          (total === 1 ? ' related source' : ' related sources') +
          ' in ' +
          groups.length +
          (groups.length === 1 ? ' group.' : ' groups.');
        var all = el('option', null, 'All types');
        all.value = '';
        filter.append(all);
        groups.forEach(function (g) {
          var op = el('option', null, g.type + ' (' + g.edges.length + ')');
          op.value = g.type;
          filter.append(op);
        });
        host.append(filter, list);
        host.append(
          el(
            'p',
            'small muted',
            'Links come from the Sefaria links dataset and show where one text points to another. They are not reviewed by Iyun, and a link does not say the two passages agree.'
          )
        );
        function draw() {
          list.replaceChildren();
          groups.forEach(function (g) {
            if (filter.value && filter.value !== g.type) return;
            var sec = el('section');
            sec.setAttribute('aria-label', g.type);
            sec.append(el('h3', null, g.type));
            var ul = el('ul');
            g.edges.forEach(function (e) {
              var li = el('li');
              var url = o.resolve ? o.resolve(e.o) : null;
              if (url) {
                var a = el('a', null, e.o);
                a.href = url;
                li.append(a);
              } else {
                inspectTarget(li, e, host);
              }
              if (e.d === 'in') li.append(el('small', 'muted', ' · points here'));
              ul.append(li);
            });
            sec.append(ul);
            list.append(sec);
          });
        }
        filter.addEventListener('change', draw);
        draw();
      },
      function () {
        status.textContent =
          'Related sources could not be loaded. If you are offline, they appear once you have opened this book with a connection.';
      }
    );
  }
  root.IYUN_RELATED_PANEL = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
