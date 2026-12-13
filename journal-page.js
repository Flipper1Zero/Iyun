// learning journal page (lrn-11): one entry edited at a time, a list that can be searched and narrowed by tag, text built with textcontent only
(function () {
  'use strict';
  var J = window.IYUN_JOURNAL,
    cur = null;
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, text) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text;
    return n;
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
  function shown() {
    return J.filter(J.load(localStorage), { tag: $('jr-tag').value, query: $('jr-q').value });
  }
  function fill(e) {
    cur = e ? e.id : newId();
    $('jr-date').value = e ? e.date : today();
    $('jr-place').value = e ? e.place : '';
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
    list.textContent = '';
    shown().forEach(function (e) {
      var li = el('li'),
        b = el('button', e.date + (e.place ? ' · ' + e.place : ''));
      b.type = 'button';
      b.className = 'btn secondary';
      b.addEventListener('click', function () {
        fill(e);
        $('jr-text').focus();
      });
      li.appendChild(b);
      li.appendChild(el('p', e.text.length > 160 ? e.text.slice(0, 160) + '…' : e.text));
      if (e.tags.length) li.appendChild(el('p', 'Tags: ' + e.tags.join(', ')));
      list.appendChild(li);
    });
  }
  $('jr-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!J.validDate($('jr-date').value)) return say('Choose a date.');
    var saved = J.save(localStorage, {
      id: cur,
      date: $('jr-date').value,
      place: $('jr-place').value,
      text: $('jr-text').value,
      tags: $('jr-tags').value,
    });
    if (!saved) return say('Write something before saving.');
    say('Saved on this device.');
    draw();
  });
  $('jr-new').addEventListener('click', function () {
    fill(null);
    $('jr-text').focus();
  });
  $('jr-delete').addEventListener('click', function () {
    J.remove(localStorage, cur);
    fill(null);
    draw();
    say('Deleted.');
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
  fill(null);
  draw();
})();
