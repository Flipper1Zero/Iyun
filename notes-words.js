// the "My words" list on the notes page: the words saved from the dictionary card, each with a remove button, and a csv download
(function () {
  'use strict';
  var W = window.IYUN_WORDS;
  if (!W || !document.getElementById('wordList')) return;
  var $ = function (id) {
    return document.getElementById(id);
  };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function render() {
    var items = W.list().slice().reverse(),
      box = $('wordList');
    box.replaceChildren();
    $('wordEmpty').hidden = items.length > 0;
    $('wordsCsv').hidden = !items.length;
    $('wordCount').textContent = items.length
      ? items.length + (items.length === 1 ? ' word' : ' words')
      : '';
    items.forEach(function (w) {
      var card = el('div', 'card'),
        head = el('div', 'word-head'),
        he = el('span', 'he-text', w.head);
      he.lang = 'he';
      he.dir = 'rtl';
      head.appendChild(he);
      if (w.form && w.form !== w.head) {
        var seen = el('span', 'small muted', ' seen as ');
        var f = el('span', 'he-text', w.form);
        f.lang = 'he';
        f.dir = 'rtl';
        seen.appendChild(f);
        head.appendChild(seen);
      }
      card.appendChild(head);
      if (w.def) card.appendChild(el('p', 'small', w.def));
      var rm = el('button', 'btn secondary', 'Remove');
      rm.type = 'button';
      rm.setAttribute('aria-label', 'Remove ' + w.head + ' from my words');
      rm.addEventListener('click', function () {
        W.remove(w.id);
        render();
      });
      card.appendChild(rm);
      box.appendChild(card);
    });
  }
  $('wordsCsv').addEventListener('click', function () {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + W.csv(W.list())], { type: 'text/csv' }));
    a.download = 'my-words.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 2000);
  });
  window.addEventListener('iyun:words', render);
  window.addEventListener('storage', function (e) {
    if (e.key === W.KEY) render();
  });
  render();
})();
