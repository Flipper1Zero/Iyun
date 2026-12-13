// test yourself page (lrn-04): cards come from the shared Chazarah store (read only), the learner marks each answer, only the counts and the ids of missed cards are kept
(function () {
  'use strict';
  var T = window.IYUN_SELFTEST,
    C = window.IYUN_CHAZARAH,
    z = C && C.shared ? C.shared() : null,
    run = null,
    byId = {};
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, text) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text;
    return n;
  }
  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }
  var LABEL = { manual: 'Cards I wrote', word: 'Saved words' };
  function cards() {
    return z ? Object.values(z.load().cards) : [];
  }
  function show(id) {
    ['st-setup', 'st-run', 'st-done'].forEach(function (s) {
      $(s).hidden = s !== id;
    });
  }
  function setup() {
    var all = cards().filter(function (c) {
        return T.pick([c], { n: 1 }).length;
      }),
      kinds = {};
    all.forEach(function (c) {
      kinds[c.kind] = (kinds[c.kind] || 0) + 1;
    });
    var sel = $('st-kind');
    sel.textContent = '';
    var o = el('option', 'All my cards (' + all.length + ')');
    o.value = '';
    sel.appendChild(o);
    Object.keys(kinds)
      .sort()
      .forEach(function (k) {
        var x = el('option', (LABEL[k] || 'Other cards') + ' (' + kinds[k] + ')');
        x.value = k;
        sel.appendChild(x);
      });
    $('st-pool').textContent = all.length
      ? plural(all.length, 'card', 'cards') + ' can be tested.'
      : 'You have no cards to test yet. Make cards in the reader, or save words, then come back.';
    $('st-start').disabled = !all.length;
    var weak = T.weakIds(T.load(localStorage)),
      weakCount = all.filter(function (c) {
        return weak[c.id];
      }).length;
    $('st-weak').hidden = !weakCount;
    $('st-weak').textContent = 'Practise what I missed (' + weakCount + ')';
    var h = $('st-hist');
    h.textContent = '';
    var hist = T.load(localStorage).slice(0, 10);
    hist.forEach(function (r) {
      h.appendChild(
        el(
          'li',
          new Date(r.at).toLocaleDateString() + ': ' + r.known + ' of ' + r.asked + ' known.'
        )
      );
    });
    if (!hist.length) h.appendChild(el('li', 'No tests yet.'));
    byId = {};
    all.forEach(function (c) {
      byId[c.id] = c;
    });
    show('st-setup');
  }
  function begin(opts) {
    var picked = T.pick(cards(), opts);
    if (!picked.length) return;
    run = T.start(picked, opts.kind || (opts.only ? 'missed' : 'all'));
    show('st-run');
    ask();
  }
  function ask() {
    var c = run.current(),
      p = run.progress();
    $('st-n').textContent = p.done + 1 + ' of ' + p.total;
    $('st-front').textContent = c.front;
    $('st-back').textContent = c.back;
    $('st-back').hidden = true;
    $('st-known').hidden = true;
    $('st-missed').hidden = true;
    $('st-show').hidden = false;
    $('st-show').focus();
  }
  function mark(known) {
    run.mark(known);
    if (!run.finished()) return ask();
    var r = T.record(localStorage, run.result());
    show('st-done');
    $('st-score').textContent =
      'You knew ' + r.known + ' of ' + plural(r.asked, 'card', 'cards') + '.';
    var ul = $('st-miss');
    ul.textContent = '';
    r.missed.forEach(function (id) {
      var c = byId[id];
      if (!c) return;
      var li = el('li', c.front + ' (' + c.back + ')');
      if (c.source && c.source.label) {
        li.appendChild(document.createTextNode(' From '));
        var u = c.source.url;
        if (typeof u === 'string' && /^(gemara|book)\.html\?/.test(u)) {
          var a = el('a', c.source.label);
          a.href = u;
          li.appendChild(a);
        } else li.appendChild(document.createTextNode(c.source.label));
      }
      ul.appendChild(li);
    });
    if (!r.missed.length) ul.appendChild(el('li', 'You missed none.'));
    $('st-score').focus && $('st-score').setAttribute('tabindex', '-1');
    $('st-score').focus();
  }
  $('st-start').addEventListener('click', function () {
    begin({
      n: Number($('st-count').value),
      kind: $('st-kind').value,
      weak: T.weakIds(T.load(localStorage)),
    });
  });
  $('st-weak').addEventListener('click', function () {
    var weak = T.weakIds(T.load(localStorage));
    begin({ n: Number($('st-count').value), only: Object.keys(weak), weak: weak });
  });
  $('st-show').addEventListener('click', function () {
    $('st-back').hidden = false;
    $('st-show').hidden = true;
    $('st-known').hidden = false;
    $('st-missed').hidden = false;
    $('st-known').focus();
  });
  $('st-known').addEventListener('click', function () {
    mark(true);
  });
  $('st-missed').addEventListener('click', function () {
    mark(false);
  });
  $('st-again').addEventListener('click', setup);
  $('st-clear').addEventListener('click', function () {
    T.clear(localStorage);
    setup();
  });
  setup();
})();
