// the chazarah page (chazarah.html) only draws the review, add cards and practice saved words parts, the logic is in chazarah.js; everything goes onto the page with textContent b/c that keeps card text from being read as html
(function () {
  'use strict';
  var C = window.IYUN_CHAZARAH;
  if (!C) return;
  var z;
  try {
    z = C.create({ storage: window.localStorage, FSRS: window.FSRS });
  } catch (e) {
    return;
  }
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function failed(e) {
    $('chz-summary').textContent =
      'Could not save: ' + (e && e.message ? e.message : 'browser storage is full or blocked.');
  }
  var session = [],
    index = 0,
    shown = false;

  // a card still being learned comes back in minutes, so the hour is what matters today
  function comesBack(iso) {
    var d = new Date(iso);
    return d.toDateString() === new Date().toDateString()
      ? 'at ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      : 'on ' + d.toLocaleDateString();
  }
  var wake = null;
  function historyList() {
    var list = $('chz-days');
    list.replaceChildren();
    if (!$('chz-history').open) return;
    z.reviewDays().forEach(function (row) {
      var date = new Date(row.day).toLocaleDateString(undefined, {
        weekday: 'short', day: 'numeric', month: 'short',
      });
      var text = date + ' · ' + row.total + (row.total === 1 ? ' review' : ' reviews');
      if (row.total)
        text += ' · Again ' + row.again + ' · Hard ' + row.hard +
          ' · Good ' + row.good + ' · Easy ' + row.easy;
      list.append(el('li', null, text));
    });
  }
  $('chz-history').addEventListener('toggle', historyList);
  function summary() {
    historyList();
    var s = z.stats(),
      bits = [s.due + ' due', s.new + ' new', s.reviewedToday + ' reviewed today'];
    if (s.recall7d != null)
      bits.push('you recalled ' + Math.round(s.recall7d * 100) + '% of your answers this week');
    if (!s.total)
      $('chz-summary').textContent =
        'No cards yet. Add one below, or practise a word you saved in My words.';
    else if (!s.due && !s.new)
      $('chz-summary').textContent =
        'Nothing is due. ' +
        (s.next
          ? 'The next card comes back ' + comesBack(s.next) + '.'
          : '');
    else $('chz-summary').textContent = bits.join(' · ') + '.';
    // when that minute comes the line says so without a reload
    clearTimeout(wake);
    var wait = s.next ? new Date(s.next) - Date.now() : 0;
    if (wait > 0 && wait < 864e5)
      wake = setTimeout(function () {
        if ($('chz-card').hidden) summary();
      }, wait + 500);
  }
  // quiet: the card changed by itself (deleted somewhere), so the focus stays where the learner is
  function drawCard(quiet) {
    var box = $('chz-card');
    keepAlive();
    if (index >= session.length) {
      box.hidden = true;
      $('chz-summary').textContent = session.length
        ? 'Done: ' + session.length + (session.length === 1 ? ' card' : ' cards') + ' reviewed.' + (z.stats().next && !z.stats().due ? ' The next card comes back ' + comesBack(z.stats().next) + '.' : '')
        : 'Nothing to review right now.';
      lists();
      return;
    }
    var c = session[index];
    box.hidden = false;
    shown = false;
    $('chz-count').textContent = 'Card ' + (index + 1) + ' of ' + session.length;
    $('chz-front').textContent = c.front;
    $('chz-back').textContent = c.back;
    $('chz-back').hidden = true;
    var srcBox = $('chz-source');
    srcBox.textContent = c.source && c.source.label ? 'From ' + c.source.label : '';
    // a card made in the daf reader keeps the address of its daf, only our own reader address is turned into a link
    if (c.source && c.source.label && /^gemara\.html\?tractate=[A-Za-z0-9%_.-]+&daf=[A-Za-z0-9%]+$/.test(c.source.url || '')) {
      var open = el('a', null, 'Open this daf');
      open.href = c.source.url;
      srcBox.append(' · ', open);
    }
    if (c.source && c.source.label && C.bookLink(c.source)) {
      var line = el('a', null, 'Open this line');
      line.href = C.bookLink(c.source);
      srcBox.append(' · ', line);
    }
    var actions = $('chz-actions');
    actions.replaceChildren();
    var show = el('button', 'btn', 'Show answer');
    show.type = 'button';
    show.onclick = reveal;
    actions.append(show);
    if (!quiet) show.focus();
  }
  // cards deleted since the review began (here or in another tab) leave it, so none is shown or rated, and a reworded card has its new words
  function keepAlive() {
    var alive = z.load().cards,
      before = 0;
    session = session.filter(function (c, i) {
      if (!alive[c.id] && i < index) before++;
      return !!alive[c.id];
    }).map(function (c) {
      return alive[c.id];
    });
    index -= before;
  }
  // the cards changed while a review may be open
  function syncReview() {
    var was = session[index] && session[index].id;
    keepAlive();
    if ($('chz-card').hidden) return;
    var c = session[index];
    if (!c || c.id !== was) return drawCard(true);
    $('chz-count').textContent = 'Card ' + (index + 1) + ' of ' + session.length;
    $('chz-front').textContent = c.front;
    $('chz-back').textContent = c.back;
  }
  function reveal() {
    if (shown || !session.length) return;
    shown = true;
    $('chz-back').hidden = false;
    var actions = $('chz-actions');
    actions.replaceChildren();
    [
      ['Again', 1],
      ['Hard', 2],
      ['Good', 3],
      ['Easy', 4],
    ].forEach(function (r) {
      var b = el('button', 'btn' + (r[1] === 1 ? ' secondary' : ''), r[0]);
      b.type = 'button';
      b.onclick = function () {
        rate(r[1]);
      };
      actions.append(b, document.createTextNode(' '));
    });
    var undo = el('button', 'btn secondary', 'Undo last');
    undo.type = 'button';
    undo.onclick = undoLast;
    actions.append(undo);
  }
  function rate(n) {
    try {
      z.review(session[index].id, n);
    } catch (e) {
      return failed(e);
    }
    index++;
    historyList();
    drawCard();
  }
  function undoLast() {
    try {
      if (z.undo() && index > 0) index--;
    } catch (e) {
      return failed(e);
    }
    drawCard();
    summary();
  }
  function start() {
    session = z.queue({ limit: parseInt($('chz-length').value, 10) || 0 });
    index = 0;
    drawCard();
  }
  function lists() {
    summary();
    var cards = Object.values(z.load().cards),
      ul = $('chz-cards'),
      typing = ul.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) ? document.activeElement : null;
    ul.replaceChildren();
    cards
      .sort(function (a, b) {
        return a.created < b.created ? 1 : -1;
      })
      .slice(0, 200)
      .forEach(function (c) {
        var li = el('li');
        if (editing && editing.id === c.id) {
          li.append(editing.form || (editing.form = editForm(c)));
          return ul.append(li);
        }
        li.append(el('span', null, c.front + ' — ' + c.back + ' '));
        var del = el('button', 'btn secondary', 'Delete');
        del.type = 'button';
        del.setAttribute('aria-label', 'Delete card: ' + c.front);
        del.onclick = function () {
          try {
            z.remove(c.id);
          } catch (e) {
            return failed(e);
          }
          dropped.push({ id: c.id, front: c.front });
          syncReview();
          lists();
          $('chz-undo').querySelector('button').focus();
        };
        var ed = el('button', 'btn secondary', 'Edit');
        ed.type = 'button';
        ed.dataset.id = c.id;
        ed.setAttribute('aria-label', 'Edit card: ' + c.front);
        ed.onclick = function () {
          editing = { id: c.id, front: c.front, back: c.back };
          lists();
          ul.querySelector('.chz-edit input').focus();
        };
        li.append(del, ' ', ed);
        ul.append(li);
      });
    if (!cards.length) ul.append(el('li', null, 'No cards yet.'));
    if (typing && typing.isConnected) typing.focus();
    undoLine();
    words();
  }
  // the card open for editing keeps what was typed when the list is drawn again (another tab, a review going on)
  var editing = null,
    dropped = [];
  function editForm(c) {
    var form = el('form', 'chz-edit');
    function field(tag, name, label, max) {
      var p = el('p'),
        l = el('label', null, label),
        f = el(tag);
      f.maxLength = max;
      f.dir = 'auto';
      f.value = editing[name];
      f.oninput = function () {
        editing[name] = f.value;
      };
      l.append(f);
      p.append(l);
      form.append(p);
      return f;
    }
    // a saved word can be the longer side of its card, so both take as much as a card can hold
    field('input', 'front', 'Question', 600);
    field('textarea', 'back', 'Answer', 2100).rows = 3;
    var row = el('p'),
      save = el('button', 'btn', 'Save changes'),
      cancel = el('button', 'btn secondary', 'Cancel'),
      msg = el('span');
    save.type = 'submit';
    cancel.type = 'button';
    msg.setAttribute('role', 'status');
    function close() {
      editing = null;
      lists();
      focusCard(c.id);
    }
    cancel.onclick = close;
    form.onsubmit = function (e) {
      e.preventDefault();
      try {
        z.edit(c.id, editing.front, editing.back);
      } catch (err) {
        msg.textContent = err.message;
        return;
      }
      syncReview();
      close();
    };
    row.append(save, ' ', cancel, ' ', msg);
    form.append(row);
    return form;
  }
  function focusCard(id) {
    [].some.call($('chz-cards').querySelectorAll('button'), function (b) {
      if (b.dataset.id === id) b.focus();
      return b.dataset.id === id;
    });
  }
  // the last card deleted on this page can be brought back, and after it the one before
  function undoLine() {
    var line = $('chz-undo'),
      last = dropped[dropped.length - 1];
    line.replaceChildren();
    if (!last) return;
    var b = el('button', 'btn secondary', 'Undo');
    b.type = 'button';
    b.setAttribute('aria-label', 'Undo deleting: ' + last.front);
    b.onclick = function () {
      try {
        z.restore(last.id);
      } catch (e) {
        return failed(e);
      }
      dropped.pop();
      lists();
      focusCard(last.id);
    };
    line.append('Card deleted: ' + last.front + ' ', b);
  }
  function words() {
    var ul = $('chz-words'),
      list = [];
    ul.replaceChildren();
    try {
      list = (window.IYUN_WORDS && window.IYUN_WORDS.list()) || [];
    } catch (e) {}
    if (!list.length)
      return ul.append(
        el('li', null, 'No saved words yet. In My words on the Notes page, write a word and its meaning, then press “Save word”.')
      );
    list.forEach(function (w) {
      var li = el('li');
      var t = el('span', null, (w.form || w.head) + ' — ' + (w.gloss || w.def || 'no meaning saved') + ' ');
      t.setAttribute('dir', 'auto');
      li.append(t);
      if (w.gloss || w.def) {
        [
          ['Practise', false],
          ['Practise both ways', true],
        ].forEach(function (o) {
          var b = el('button', 'btn secondary', o[0]);
          b.type = 'button';
          b.setAttribute('aria-label', o[0] + ': ' + (w.form || w.head));
          b.onclick = function () {
            try {
              z.addWord(
                {
                  head: w.head,
                  form: w.form,
                  id: w.id,
                  gloss: w.gloss || w.def,
                  ref: (w.source && w.source.url) || '',
                  sourceLabel: (w.source && w.source.label) || '',
                  segment: w.sense || '',
                },
                { reverse: o[1] }
              );
            } catch (e) {
              return failed(e);
            }
            lists();
          };
          li.append(b, document.createTextNode(' '));
        });
      }
      ul.append(li);
    });
  }
  // another tab changed the cards (a delete, a new card, a review): redraw the list and skip dropped cards in a review under way
  window.addEventListener('storage', function (e) {
    if (e.key && e.key !== 'iyun.chazarah.v1') return;
    syncReview();
    lists();
  });
  $('chz-start').onclick = start;
  $('chz-save').onclick = function () {
    var msg = $('chz-add-msg');
    try {
      var r = z.addManual($('chz-q').value, $('chz-a').value);
      msg.textContent = r.added ? 'Saved.' : 'You already have this card.';
      if (r.added) {
        $('chz-q').value = '';
        $('chz-a').value = '';
      }
    } catch (e) {
      msg.textContent = e.message;
    }
    lists();
  };
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT|SUMMARY/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
    if ($('chz-card').hidden) {
      if ((e.key === 'u' || e.key === 'U') && index > 0) undoLast();
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      if (!shown) reveal();
    } else if (shown && /^[1-4]$/.test(e.key)) rate(+e.key);
    else if (e.key === 'u' || e.key === 'U') undoLast();
  });
  // cards made with touchquiz before are copied in once (the old list stays where it was)
  try {
    var rep = z.migrate();
    if (rep.quiz)
      $('chz-summary').textContent = rep.quiz + ' cards from TouchQuiz were brought in.';
  } catch (e) {}
  lists();
})();
