// test yourself page (lrn-04): cards come from the shared Chazarah store (read only), the learner marks each answer, only the counts and the ids of missed cards are kept
(function () {
  'use strict';
  var T = window.IYUN_SELFTEST,
    C = window.IYUN_CHAZARAH,
    z = C && C.shared ? C.shared() : null,
    run = null,
    pickedCards = [],
    byId = Object.create(null),
    owner = readOwner();
  function readOwner() {
    try { return localStorage.getItem('iyun.cloud.owner'); } catch (e) { return null; }
  }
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
  function setup(notice) {
    run = null;
    pickedCards = [];
    $('st-front').textContent = '';
    $('st-back').textContent = '';
    $('st-score').textContent = '';
    $('st-miss').replaceChildren();
    var all = cards().filter(function (c) {
        return T.pick([c], { n: 1 }).length;
      }),
      kinds = {};
    all.forEach(function (c) {
      kinds[c.kind] = (kinds[c.kind] || 0) + 1;
    });
    var sel = $('st-kind'), previousKind = sel.value;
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
    if (Object.prototype.hasOwnProperty.call(kinds, previousKind)) sel.value = previousKind;
    $('st-pool').textContent = all.length
      ? plural(all.length, 'card', 'cards') + ' can be tested.'
      : 'You have no cards to test yet. Make cards in the reader, or save words, then come back.';
    if (typeof notice === 'string') $('st-pool').textContent = notice + ' ' + $('st-pool').textContent;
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
    byId = Object.create(null);
    all.forEach(function (c) {
      byId[c.id] = c;
    });
    show('st-setup');
  }
  function sameOwner() {
    if (readOwner() === owner) return true;
    // Never display the previous account's card or write its test into the new account.
    run = null;
    pickedCards = [];
    byId = Object.create(null);
    $('st-front').textContent = '';
    $('st-back').textContent = '';
    $('st-score').textContent = '';
    $('st-miss').replaceChildren();
    $('st-hist').replaceChildren();
    $('st-pool').textContent = 'The account changed. Reloading…';
    $('st-start').disabled = true;
    $('st-weak').hidden = true;
    show('st-setup');
    location.reload();
    return false;
  }
  // The test is a snapshot of the selected questions, not their review schedules.
  // If another tab changed or deleted one of them, the learner must start a new test.
  function currentQuestions() {
    if (!sameOwner()) return false;
    if (!run) return false;
    var latest = z.load().cards;
    if (pickedCards.some(function (c) {
      var fresh = latest[c.id];
      return !fresh || fresh.front !== c.front || fresh.back !== c.back;
    })) {
      setup('Your cards changed in another tab. Start a new test.');
      $('st-start').focus();
      return false;
    }
    return true;
  }
  function begin(opts) {
    if (!sameOwner()) return;
    var picked = T.pick(cards(), opts);
    if (!picked.length) return setup('No matching cards are left.');
    pickedCards = picked;
    byId = Object.create(null);
    picked.forEach(function (c) { byId[c.id] = c; });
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
    if (!currentQuestions()) return;
    if (!run.mark(known)) return;
    if (!run.finished()) return ask();
    var r = run.result(), unsaved = false;
    try { T.record(localStorage, r); } catch (e) { unsaved = true; }
    run = null;
    pickedCards = [];
    show('st-done');
    $('st-score').textContent =
      'You knew ' + r.known + ' of ' + plural(r.asked, 'card', 'cards') + '.' +
      (unsaved ? ' This result could not be saved to your history.' : '');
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
    if (!currentQuestions()) return;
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
  $('st-again').addEventListener('click', function () { if (sameOwner()) setup(); });
  $('st-clear').addEventListener('click', function () {
    if (!sameOwner()) return;
    try { T.clear(localStorage); } catch (e) { return setup('History could not be cleared.'); }
    setup();
  });
  window.addEventListener('storage', function (e) {
    if (e.key === 'iyun.cloud.owner' || !e.key) {
      if (!sameOwner()) return;
    }
    if (e.key && e.key !== 'iyun.chazarah.v1' && e.key !== T.KEY) return;
    if (run) currentQuestions();
    else if (!$('st-setup').hidden) setup();
  });
  setup();
})();
