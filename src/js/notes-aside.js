// the copies a sign-in put aside b/c they clashed with what was already here, listed on the notes page so they can be kept as a file, used again or deleted, cloud.js decides whose copies these are
(function () {
  'use strict';
  var cloud = window.IYUN_CLOUD, box = document.getElementById('setAside'), list = document.getElementById('setAsideList'), msg = document.getElementById('setAsideMsg');
  if (!cloud || !cloud.setAside || !box) return;
  var NAMES = {
    'iyun.golem.v1': 'Saved conversations', 'iyun.sets.v1': 'Study sets', 'iyun.words.v1': 'My words', 'iyun.verbs.score.v1': 'Verb practice score',
    'iyun.plans.v1': 'Study plans', 'iyun.chiddush.v1': 'Chiddushim', 'iyun.tests.v1': 'Tests', 'iyun.worksheets.v1': 'Worksheets', 'iyun.lessons.v1': 'Lessons',
    'iyun.journal.v1': 'Journal', 'iyun.board.v1': 'Board', 'iyun.board.sources.v1': 'Board sources', 'iyun.boards.v1': 'More boards', 'iyun.bechina.v1': 'Bechina', 'iyun.workspace.flow.v1': 'Flowcharts',
  };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(text, label, action) {
    var b = el('button', 'btn secondary', text);
    b.type = 'button';
    b.setAttribute('aria-label', text + ': ' + label);
    b.addEventListener('click', action);
    return b;
  }
  function download(copy) {
    var value = copy.value;
    try { value = JSON.parse(value); } catch (e) {} // kept as the text it is
    var a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 'iyun-set-aside', version: 1, key: copy.key, value: value }, null, 2)], { type: 'application/json' }));
    a.download = 'iyun-set-aside-' + copy.key.replace(/^iyun\./, '').replace(/[^\w-]+/g, '-') + '.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  // asks in place of the button that was pressed
  function confirm(row, question, yes, work, done) {
    var ask = el('div', 'row'), old = row.querySelector('.row'), from = document.activeElement;
    function back() {
      ask.replaceWith(old);
      (old.contains(from) ? from : old.querySelector('button')).focus();
    }
    var no = button('Cancel', question, back);
    ask.append(el('p', null, question), button(yes, question, function () {
      var ok = work();
      msg.textContent = ok ? done : 'That did not work. The browser storage may be full or blocked. Nothing was changed.';
      render();
      msg.tabIndex = -1;
      msg.focus();
    }), no);
    ask.addEventListener('keydown', function (e) { if (e.key === 'Escape') back(); });
    old.replaceWith(ask);
    no.focus();
  }
  function render() {
    var copies = cloud.setAside();
    box.hidden = !copies.length && !msg.textContent;
    list.replaceChildren();
    copies.forEach(function (copy) {
      var name = NAMES[copy.key] || 'Other study data (' + copy.key.replace(/^iyun\./, '') + ')', li = el('li', 'card'), row = el('div', 'row');
      li.append(el('h3', null, name), el('p', 'small muted', copy.value.length < 1024 ? 'Less than 1 KB' : Math.round(copy.value.length / 1024) + ' KB'));
      row.append(button('Download', name, function () { download(copy); }));
      if (copy.usable) row.append(button('Use this copy', name, function () {
        confirm(li, 'Use this copy? What is in use now is set aside in its place.', 'Use it', function () {
          if (!cloud.useSetAside(copy)) return false;
          // the browser tells only the other tabs, the lists on this page read the change the same way
          window.dispatchEvent(new StorageEvent('storage', { key: copy.key }));
          return true;
        }, 'This copy is in use now. The other one is listed here.');
      }));
      row.append(button('Delete', name, function () {
        confirm(li, 'Delete this copy? This cannot be undone.', 'Delete it', function () { return cloud.dropSetAside(copy); }, 'Deleted.');
      }));
      li.append(row);
      list.append(li);
    });
  }
  cloud.ready.then(render, function () {});
  window.addEventListener('storage', function (e) {
    if ((e.key === null || /^iyun\.(stash\.|cloud\.owner$)/.test(e.key)) && !list.querySelector('.row p')) render();
  });
})();
