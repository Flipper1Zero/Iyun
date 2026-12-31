// the collections on the notes page, the rules are in collections.js, saved text is only ever written with textContent
(function () {
  'use strict';
  var C = window.IYUN_COLLECTIONS, place = window.IYUN_NOTES_PLACE, box = document.getElementById('collectionList');
  if (!C || !place || !box) return;
  var empty = document.getElementById('collectionEmpty'), msg = document.getElementById('collectionMsg'), open = Object.create(null);

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(text, label, action) {
    var b = el('button', 'btn secondary', text);
    b.type = 'button';
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', action);
    return b;
  }
  function save(key, items) {
    window.IYUN_ITEMS.save(key, JSON.stringify(items));
  }
  // runs a change, and offers to turn it around, the keyboard goes to undo b/c the button that was pressed is gone
  function change(work, text, undo) {
    msg.replaceChildren();
    try {
      if (work() === false) return render();
    } catch (e) {
      msg.textContent = 'Could not save, the browser storage is full or blocked. Nothing was changed.';
      return render();
    }
    render();
    msg.append(el('span', null, text + ' '));
    if (!undo) return;
    var b = button('Undo', null, function () {
      change(undo, 'Undone.');
      msg.tabIndex = -1;
      msg.focus();
    });
    msg.append(b);
    b.focus();
  }
  function row(group, e) {
    var li = el('li', 'collection-row'), at = e.daf ? place.daf(e.daf) : place.book(e.title, e.section), a = el('a'), where = at.label + ', line ' + (e.segment + 1);
    a.href = at.href + (e.daf ? '&phrase=' : '&seg=') + (e.segment + 1);
    a.textContent = where;
    var text = el('div');
    text.append(a);
    if (e.text) {
      var t = el('span', 'he-text', e.text.slice(0, 120));
      t.dir = 'auto';
      text.append(t);
    }
    var index = -1;
    li.append(text, button('Remove', 'Remove ' + where + ' from ' + group.name, function () {
      change(function () {
        index = C.remove(localStorage, save, e);
        return index >= 0;
      }, 'Removed from ' + group.name + '.', function () { C.putBack(localStorage, save, e, index); });
    }));
    return li;
  }
  function rename(group, opener, typed) {
    var form = el('form', 'row'), label = el('label', null, 'New name'), input = el('input');
    input.maxLength = 80;
    input.value = typed === undefined ? group.name : typed;
    form.dataset.group = group.name;
    input.dir = 'auto';
    label.append(input);
    var ok = el('button', 'btn', 'Save');
    ok.type = 'submit';
    function close() {
      form.remove();
      render(); // another tab may have saved something meanwhile
      var again = Array.prototype.find.call(box.querySelectorAll('button'), function (b) { return b.dataset.rename === group.name; });
      if (again) again.focus();
    }
    form.append(label, ok, button('Cancel', null, close));
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') close();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var changes = [], to = input.value;
      if (!input.value.trim() || input.value.trim() === group.name) return close();
      change(function () {
        changes = C.rename(localStorage, save, group.name, to);
        form.remove();
        if (changes.length) open[changes[0].to.name] = true;
        return changes.length > 0;
      }, 'Renamed.', function () {
        C.swap(localStorage, save, C.back(changes));
        open[group.name] = true;
      });
    });
    opener.replaceWith(form);
    if (typed !== undefined) return;
    input.focus();
    input.select();
  }
  function render() {
    // a name being typed stays through a redraw
    var form = box.querySelector('form'), typing = form && { group: form.dataset.group, text: form.querySelector('input').value },
      groups = [];
    try {
      groups = C.list(localStorage);
    } catch (e) {} // storage is blocked, so nothing can have been saved
    box.replaceChildren();
    empty.hidden = groups.length > 0;
    groups.forEach(function (g) {
      var d = el('details', 'card collection'), s = el('summary', null, g.name + ' '), ul = el('ul');
      s.append(el('span', 'small muted', g.items.length + (g.items.length === 1 ? ' passage' : ' passages')));
      d.open = !!open[g.name] || groups.length === 1;
      d.addEventListener('toggle', function () { open[g.name] = d.open; });
      var edit = button('Rename', 'Rename ' + g.name, function () { rename(g, edit); });
      edit.dataset.rename = g.name;
      g.items.forEach(function (e) { ul.append(row(g, e)); });
      d.append(s, ul, edit);
      box.append(d);
      if (typing && typing.group === g.name) rename(g, edit, typing.text);
    });
  }
  // a change from another tab waits while a name is being typed
  function outside(key) {
    if (key !== null && key !== C.DAF && !C.BOOK.test(key || '')) return;
    if (!box.querySelector('form')) render();
  }
  window.addEventListener('storage', function (e) { outside(e.key); });
  window.addEventListener('iyun:lang', render);
  window.addEventListener('pageshow', function (e) { if (e.persisted) outside(null); });
  render();
  // the library list says where each book is on the menus
  if (window.IYUN_LIB) window.IYUN_LIB.load().then(function () { outside(null); }).catch(function () {});
})();
