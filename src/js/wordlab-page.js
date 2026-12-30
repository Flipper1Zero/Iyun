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
    if ($('wl-list').querySelector('.word-edit')) return;
    $('wl-q').disabled = $('wl-f').disabled = false;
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
    var box = el('div', 'word-edit');
    var status = el('p', 'small');
    status.setAttribute('role', 'alert');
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
        if (!box.isConnected) return;
        var latest = W.list().find(function (entry) { return entry.id === w.id; });
        if (JSON.stringify(latest) !== JSON.stringify(w)) {
          status.textContent = 'This word changed or is unavailable. Copy your edits before you discard them and reload the list.';
          return;
        }
        if (!W.update(w.id, { gloss: g.value, note: n.value })) {
          status.textContent = 'Could not save. Your edits are still here. Check device storage and try again.';
          return;
        }
        box.remove();
        draw();
      }),
      btn('Discard edits', 'Discard edits to ' + w.head, function () {
        box.remove();
        draw();
      }),
      status
    );
    $('wl-q').disabled = $('wl-f').disabled = true;
    $('wl-list').querySelectorAll('button').forEach(function (button) { button.disabled = true; });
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
  var passage = $('wl-passage'), output = $('wl-occurrences'), note = $('wl-result');
  function clearResults() {
    output.replaceChildren();
    note.textContent = '';
  }
  function showPassage() {
    clearResults();
    var entries = W.passage(passage.value, W.list(), window.IYUN_DAF_SEARCH.normalize,
      $('wl-related').checked ? window.IYUN_LEXROOTS : null);
    if (!entries || !entries.length) {
      note.textContent = entries ? 'Enter Hebrew or Aramaic words first.' : 'Use up to 6,000 characters.';
      passage.focus();
      return;
    }
    var shown = entries.slice(0, 60);
    note.textContent = 'Showing ' + shown.length + ' of ' + entries.length +
      ' distinct words and saved phrases, most frequent first.';
    shown.forEach(function (entry) {
      var li = el('li', 'card');
      var label = el('bdi', 'he-text', entry.form);
      label.dir = 'rtl';
      li.append(label, ' · ' + entry.locations.length +
        (entry.locations.length === 1 ? ' occurrence' : ' occurrences'));
      if (entry.marked) li.append(el('p', 'small', 'Possible abbreviation. Check the context.'));
      var senses = entry.direct.length ? entry.direct : entry.guesses;
      if (!senses.length) li.append(el('p', 'small', 'No match in your saved words.'));
      else {
        li.append(el('p', 'small', entry.direct.length
          ? 'Saved entries with this spelling after normalization'
          : 'Possible related entries. These are guesses.'));
        var list = el('ul');
        senses.forEach(function (word) {
          var item = el('li');
          item.append(el('bdi', null, word.head), ' · ',
            el('bdi', null, word.gloss || word.def || 'No meaning saved.'));
          if (word.exact === false) item.append(' (closest match)');
          if (word.source && word.source.label) item.append(' · ', el('bdi', null, word.source.label));
          list.append(item);
        });
        li.append(list);
      }
      var next = 0;
      var go = btn('Find in passage', 'Find in passage · ' + entry.form, function () {
        var range = entry.locations[next];
        passage.focus();
        passage.setSelectionRange(range[0], range[1]);
        note.textContent = 'Selected occurrence ' + (next + 1) + ' of ' + entry.locations.length + '.';
        next = (next + 1) % entry.locations.length;
      });
      li.append(go);
      output.append(li);
    });
  }
  $('wl-analyze').onclick = showPassage;
  passage.oninput = clearResults;
  $('wl-related').onchange = clearResults;
  function forgetPassage() {
    passage.value = '';
    $('wl-related').checked = false;
    clearResults();
  }
  $('wl-clear').onclick = function () {
    forgetPassage();
    passage.focus();
  };
  window.addEventListener('pagehide', forgetPassage);
  window.addEventListener('iyun:words', clearResults);
  window.addEventListener('storage', function (event) {
    if (event.key === 'iyun.cloud.owner' || event.key == null) {
      forgetPassage();
      $('wl-q').value = '';
      $('wl-list').replaceChildren();
      draw();
    } else if (event.key === W.KEY) {
      clearResults();
      // another tab can invalidate the analysis without changing the reader's own input
      if (!$('wl-list').querySelector('.word-edit')) return draw();
      $('wl-summary').textContent = 'Saved words changed in another tab. Finish or discard your edits to refresh the list.';
    }
  });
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
