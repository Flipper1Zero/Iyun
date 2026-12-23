// the "My words" part of the notes page: a form to write down a word with its meaning, the saved words, each with a remove button, and a csv download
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
  // a word can be written in either alphabet
  function hebrew(e) {
    if (!/[א-ת]/.test(e.textContent)) return;
    e.lang = 'he';
    e.dir = 'rtl';
  }
  function own(e) {
    e.dir = 'auto';
    return e;
  }
  $('wordForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var word = $('wordNew').value.trim(),
      meaning = $('wordMeaning').value.trim(),
      msg = $('wordMsg');
    if (!word || !meaning) {
      msg.textContent = 'Write the word and its meaning.';
      $(word ? 'wordMeaning' : 'wordNew').focus();
      return;
    }
    // the store keeps the newest words only, so a full list is said out loud instead of dropping the oldest word
    var full = W.list().length >= W.MAX;
    // the same word with another meaning is another word, with the same meaning it is already there
    var sense = 'own-' + W.senseId(meaning.replace(/\s+/g, ' ')),
      saved = !full && W.add({ head: word, form: word, gloss: meaning, sense: sense, source: { label: $('wordPlace').value } });
    msg.textContent = saved
      ? 'Saved.'
      : full
        ? 'The list is full (' + W.MAX + ' words). Remove one first.'
        : W.has(word, word, sense)
          ? 'You already have this word with this meaning.'
          : 'Could not save. Browser storage is full or blocked.';
    if (!saved) return;
    $('wordForm').reset();
    $('wordNew').focus();
  });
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
      hebrew(he);
      head.appendChild(he);
      if (w.form && w.form !== w.head) {
        var seen = el('span', 'small muted', ' seen as ');
        var f = el('span', 'he-text', w.form);
        hebrew(f);
        seen.appendChild(f);
        head.appendChild(seen);
      }
      card.appendChild(head);
      if (w.gloss) card.appendChild(own(el('p', 'small', w.gloss)));
      if (w.def) card.appendChild(el('p', 'small', (w.gloss ? 'Dictionary: ' : '') + w.def));
      if (w.source && (w.source.url || w.source.label)) {
        var met = el('p', 'small muted', 'Met in ');
        if (w.source.url) {
          var a = el('a', null, w.source.label || w.source.url);
          a.href = w.source.url;
          met.appendChild(a);
        } else met.appendChild(own(el('span', null, w.source.label)));
        card.appendChild(met);
      }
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
