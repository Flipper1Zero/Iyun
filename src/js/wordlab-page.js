// word lab page (lrn-02): the words saved in my words, with the chosen meaning, the learner own wording and note, the place each was met, and cards made in chazarah
(function () {
  'use strict';
  var W = window.IYUN_WORDS,
    C = window.IYUN_CHAZARAH,
    z = C && C.shared ? C.shared() : null;
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(text, label, fn) {
    var b = el('button', 'btn secondary', text);
    b.type = 'button';
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', fn);
    return b;
  }
  function cardsFor(id) {
    if (!z) return [];
    return Object.values(z.load().cards).filter(function (c) {
      return c.wordId === id;
    });
  }
  function wordArg(w) {
    return {
      head: w.head,
      form: w.form,
      id: w.id,
      gloss: w.gloss || w.def,
      ref: (w.source && w.source.url) || '',
      sourceLabel: (w.source && w.source.label) || '',
      segment: w.sense || '',
    };
  }
  function draw() {
    var list = $('wl-list'),
      all = W.list().slice().reverse(),
      f = $('wl-f').value,
      shown = W.search(all, {
        q: $('wl-q').value,
        exact: f === 'exact' ? true : f === 'guess' ? false : undefined,
        note: f === 'note' ? true : undefined,
      });
    list.replaceChildren();
    $('wl-summary').textContent = all.length
      ? shown.length +
        (shown.length === 1 ? ' word' : ' words') +
        (shown.length !== all.length ? ' of ' + all.length : '') +
        '.'
      : 'No saved words yet. In My words on the Notes page, write a word and its meaning, then press “Save word”.';
    shown.forEach(function (w) {
      var li = el('li', 'card');
      var h = el('div', 'word-head');
      var he = el('span', 'he-text', w.head);
      he.lang = 'he';
      he.dir = 'rtl';
      h.append(he);
      if (w.form && w.form !== w.head) {
        var seen = el('span', 'small muted', ' seen as ');
        var fm = el('span', 'he-text', w.form);
        fm.lang = 'he';
        fm.dir = 'rtl';
        seen.append(fm);
        h.append(seen);
      }
      if (w.exact === false) h.append(el('span', 'small', ' · closest match, check it fits'));
      li.append(h);
      if (w.def) li.append(el('p', 'small', 'Dictionary: ' + w.def));
      else if (!w.gloss) li.append(el('p', 'small', 'No meaning yet. Press Edit to write yours.'));
      if (w.gloss) li.append(el('p', 'small', 'My meaning: ' + w.gloss));
      if (w.note) li.append(el('p', 'small', 'Note: ' + w.note));
      if (w.source && (w.source.url || w.source.label)) {
        var p = el('p', 'small muted', 'Met in ');
        if (w.source.url) {
          var a = el('a', null, w.source.label || w.source.url);
          a.href = w.source.url;
          p.append(a);
        } else p.append(w.source.label);
        li.append(p);
      }
      var mine = cardsFor(w.id);
      var due = mine.filter(function (c) {
        return C.isDue(c, new Date());
      }).length;
      li.append(
        el(
          'p',
          'small',
          mine.length
            ? 'In Chazarah: ' +
                mine.length +
                (mine.length === 1 ? ' card' : ' cards') +
                (due ? ', ' + due + ' due' : '') +
                '.'
            : 'Not in Chazarah yet.'
        )
      );
      var row = el('p');
      if (z && !mine.length && (w.gloss || w.def)) {
        row.append(
          btn('Practise', 'Practise, make a card for ' + w.head, function () {
            make(w, false);
          })
        );
        row.append(' ');
        row.append(
          btn('Practise both ways', 'Practise both ways, make forward and reverse cards for ' + w.head, function () {
            make(w, true);
          })
        );
        row.append(' ');
      }
      row.append(
        btn('Edit', 'Edit ' + w.head, function () {
          edit(li, w);
        })
      );
      row.append(' ');
      row.append(
        btn('Remove', 'Remove ' + w.head + ' from my words', function () {
          // a card made from the word stays in chazarah, removing a word never deletes the learner review history
          if (!W.remove(w.id)) {
            $('wl-summary').textContent = 'Could not remove this word. Check storage and try again.';
            return;
          }
          draw();
        })
      );
      li.append(row);
      list.append(li);
    });
  }
  function make(w, reverse) {
    try {
      z.addWord(wordArg(w), { reverse: reverse });
    } catch (e) {
      $('wl-summary').textContent = e.message;
      return;
    }
    draw();
  }
  function edit(li, w) {
    var box = el('div');
    var g = el('input');
    g.type = 'text';
    g.maxLength = 300;
    g.value = w.gloss || '';
    g.setAttribute('aria-label', 'My meaning of ' + w.head);
    g.setAttribute('dir', 'auto');
    var n = el('textarea');
    n.rows = 2;
    n.maxLength = 500;
    n.value = w.note || '';
    n.setAttribute('aria-label', 'Note on ' + w.head);
    n.setAttribute('dir', 'auto');
    box.append(
      el('p', 'small', 'Your own wording of the meaning' + (w.def ? ' (the dictionary text stays as it is)' : '') + ':'),
      g,
      el('p', 'small', 'Note:'),
      n,
      btn('Save changes', 'Save changes to ' + w.head, function () {
        if (!W.update(w.id, { gloss: g.value, note: n.value }))
          $('wl-summary').textContent = 'Could not save. The device storage may be full.';
        draw();
      })
    );
    li.append(box);
    g.focus();
  }
  function common() {
    var ul = $('wl-common');
    var G = window.IYUN_GLOSSARY;
    ul.replaceChildren();
    if (!G || !z) return ul.append(el('li', null, 'The common words are not available right now.'));
    var have = {};
    Object.values(z.load().cards).forEach(function (c) {
      if (c.source && c.source.ref === 'glossary') have[c.front] = 1;
    });
    G.ENTRIES.slice(0, 40).forEach(function (e) {
      var li = el('li');
      var he = el('span', 'he-text', e.he);
      he.lang = 'he';
      he.dir = 'rtl';
      li.append(he, ' — ' + e.en + ' ');
      if (have[e.he]) li.append(el('small', 'muted', '(in Chazarah)'));
      else
        li.append(
          btn('Practise', 'Practise, make a card for ' + e.he, function () {
            try {
              z.addManual(e.he, e.en, {
                ref: 'glossary',
                segment: '',
                label: 'Common words in the Gemara',
              });
            } catch (err) {
              $('wl-summary').textContent = err.message;
            }
            common();
            draw();
          })
        );
      ul.append(li);
    });
  }
  if (!W) return ($('wl-summary').textContent = 'Saved words are not available in this browser.');
  $('wl-q').addEventListener('input', draw);
  $('wl-f').addEventListener('change', draw);
  $('wl-csv').addEventListener('click', function () {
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
  window.addEventListener('iyun:words', draw);
  draw();
  common();
})();
