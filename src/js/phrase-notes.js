// phrase notes on the daf: pick a range of words (tap the first, then the last), write a note, find it again later stored client side under iyun.daf.pnotes.v1 = { dafId: [note] } so cloud.js syncs it w/ everything else, no server change note = { id, dafId, start, end, quote, text, created, updated }, see docs/proposals/phrase-notes.md user text only ever goes in w/ textContent / .value, never innerHTML
(function () {
  'use strict';
  var KEY = 'iyun.daf.pnotes.v1',
    MAX_LEN = 2000,
    MAX_PER_DAF = 200;
  var all = read(),
    dafId = null,
    mode = false,
    first = null; // first tapped word while picking a range
  var card = null,
    listCard = null;

  function read() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || '{}');
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) {
      return {};
    }
  }
  function words() {
    return Array.prototype.slice.call(document.querySelectorAll('#colMain .w'));
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function mine() {
    return (all[dafId] = all[dafId] || []);
  }

  function locations(ws) {
    var layers = window.IYUN_LAYERS;
    if (!layers) return function () { return null; };
    var rows = ws.map(function (w) {
      return { key: w.dataset.key, word: layers.letters(w.textContent) };
    });
    return function (note) { return layers.locateNote(note, rows); };
  }

  // underline the words of every note, a word under several notes shows the shortest one (so a small note isn't hidden by a big one)
  function decorate() {
    if (!dafId) return;
    var ws = words(),
      locate = locations(ws),
      best = new Array(ws.length);
    ws.forEach(function (w) {
      delete w.dataset.pn;
      delete w.dataset.pnNote;
      if (w.dataset.pnTitle) {
        w.removeAttribute('title');
        delete w.dataset.pnTitle;
      }
    });
    (all[dafId] || []).forEach(function (n) {
      var r = locate(n);
      n._at = r; // runtime only, stripped on save below
      if (!r) return;
      for (var i = r[0]; i <= r[1]; i++)
        if (!best[i] || r[1] - r[0] < best[i].len) best[i] = { len: r[1] - r[0], note: n };
    });
    best.forEach(function (b, i) {
      if (!b) return;
      ws[i].dataset.pn = '1';
      ws[i].dataset.pnNote = b.note.text.slice(0, 120); // shortest note on top, kept even when a word already has its own title
      if (!ws[i].title) {
        ws[i].title = 'Note: ' + b.note.text.slice(0, 120);
        ws[i].dataset.pnTitle = '1';
      }
    });
    updateCount();
  }
  // ids this tab deleted, so the merge below does not bring them back from what another tab stored
  var gone = {};
  // ids that were stored when this tab last looked, one that is missing now was deleted in another tab
  var stored = idsOf(all);
  function idsOf(map) {
    var out = {};
    Object.keys(map).forEach(function (d) {
      (Array.isArray(map[d]) ? map[d] : []).forEach(function (n) {
        if (n && n.id) out[n.id] = 1;
      });
    });
    return out;
  }
  function storedNote(id) {
    var fresh = read(), found = null;
    Object.keys(fresh).forEach(function (d) {
      (Array.isArray(fresh[d]) ? fresh[d] : []).forEach(function (n) {
        if (n && n.id === id) found = n;
      });
    });
    return found;
  }
  // another tab may have added, changed or deleted notes since this one loaded: fold what is stored right now into this tab's notes before writing, so saving here never throws theirs away (a note this tab deleted stays deleted, and so does one deleted there), keep is the id being saved now
  function fold(keep) {
    var fresh = read(),
      there = idsOf(fresh);
    Object.keys(all).forEach(function (d) {
      if (!Array.isArray(all[d])) return void delete all[d];
      all[d] = all[d].filter(function (n) {
        return n.id === keep || there[n.id] || !stored[n.id];
      });
    });
    Object.keys(fresh).forEach(function (d) {
      var mineList = (all[d] = all[d] || []),
        byId = {};
      mineList.forEach(function (n) {
        byId[n.id] = n;
      });
      (Array.isArray(fresh[d]) ? fresh[d] : []).forEach(function (f) {
        if (!f || typeof f.id !== 'string' || gone[f.id]) return;
        var m = byId[f.id];
        if (!m) mineList.push(f);
        else if ((f.updated || 0) > (m.updated || 0)) {
          m.text = f.text;
          m.updated = f.updated;
        }
      });
    });
  }
  function persist(keep) {
    fold(keep);
    var clean = {};
    Object.keys(all).forEach(function (d) {
      if (!all[d].length) return;
      clean[d] = all[d].map(function (n) {
        return {
          id: n.id,
          dafId: n.dafId,
          start: n.start,
          end: n.end,
          quote: n.quote,
          text: n.text,
          created: n.created,
          updated: n.updated,
        };
      });
    });
    try {
      localStorage.setItem(KEY, JSON.stringify(clean));
      stored = idsOf(clean);
      return true;
    } catch (e) {
      return false;
    }
  }
  function updateCount() {
    var b = document.getElementById('pnList');
    if (b) {
      b.textContent = 'Notes (' + (all[dafId] || []).length + ')';
      b.title = 'Notes on this daf';
      b.setAttribute('aria-label', 'Notes on this daf, ' + (all[dafId] || []).length);
    }
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var back = null;
  // what the focus goes back to when the note or the list closes, a row of the More menu or of the card may be out of sight by then, so its button stands in for it
  function rememberOpener() {
    var a = document.activeElement;
    if (a && (!card || !card.contains(a)) && (!listCard || !listCard.contains(a))) back = a;
  }
  function closeCards() {
    var a = document.activeElement,
      had = (card && card.contains(a)) || (listCard && listCard.contains(a));
    if (card) card.remove();
    if (listCard) listCard.remove();
    card = listCard = null;
    if (!had || !back) return;
    var to = back.closest('#tbMenu') ? document.getElementById('tbMore') : back.closest('#controlCenter') ? document.getElementById('controlToggle') : back;
    if (to && to !== document.body && to.isConnected) to.focus({ preventScroll: true });
  }

  // editor for a new note (n.id missing) or an existing one
  function edit(n, quote) {
    rememberOpener();
    closeCards();
    var opened = n.text || '';
    card = el('div', 'pn-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Phrase note');
    card.appendChild(el('div', 'pn-quote', quote));
    var ta = el('textarea', 'pn-text');
    ta.maxLength = MAX_LEN;
    ta.rows = 4;
    ta.setAttribute('aria-label', 'Your note on this phrase');
    ta.value = n.text || '';
    card.appendChild(ta);
    var row = el('div', 'pn-row');
    var err = el('p', 'pn-error');
    err.setAttribute('role', 'alert');
    var saveB = el('button', 'pn-save', 'Save'),
      cancelB = el('button', 'pn-cancel', 'Cancel');
    saveB.type = cancelB.type = 'button';
    saveB.addEventListener('click', function () {
      var text = ta.value.trim();
      if (!text) return;
      var now = Date.now();
      var prev = { text: n.text, updated: n.updated },
        added = false,
        theirs = n.id && storedNote(n.id);
      if (theirs && theirs.text !== opened && theirs.text !== text) {
        // the note was changed in another tab while this card was open: that version stays and this one is saved beside it as a note of its own on the same words
        n.text = theirs.text;
        n.updated = theirs.updated;
        n = { dafId: n.dafId, start: n.start, end: n.end, quote: n.quote };
        prev = {};
      }
      if (n.id) {
        // this tab may have read the notes again while the card was open, so the change goes to the copy in the list
        var live = mine().filter(function (m) { return m.id === n.id; })[0];
        if (live) n = live;
        else mine().push(n);
        n.text = text;
        n.updated = now;
      } else {
        if (mine().length >= MAX_PER_DAF) {
          alert('This daf already has ' + MAX_PER_DAF + ' phrase notes.');
          return;
        }
        n.id = uuid();
        n.created = n.updated = now;
        n.text = text;
        mine().push(n);
        added = true;
      }
      if (!persist(n.id)) {
        // storage is full or blocked: undo, keep the card open w/ the text so nothing typed is lost
        if (added) {
          all[dafId] = mine().filter(function (m) {
            return m !== n;
          });
          delete n.id;
        } else {
          n.text = prev.text;
          n.updated = prev.updated;
        }
        if (!err.parentNode) card.insertBefore(err, row);
        err.textContent =
          'Could not save this note: this browser is not letting the page store data (storage may be full or blocked). Your text is still here.';
        return;
      }
      closeCards();
      decorate();
    });
    cancelB.addEventListener('click', closeCards);
    row.appendChild(saveB);
    row.appendChild(cancelB);
    card.appendChild(row);
    card.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeCards();
    });
    document.body.appendChild(card);
    if (window.IYUN_UI && window.IYUN_UI.placeNote) window.IYUN_UI.placeNote(card, n);
    ta.focus();
  }

  function showList() {
    rememberOpener();
    closeCards();
    listCard = el('div', 'pn-card pn-listcard');
    listCard.setAttribute('role', 'dialog');
    listCard.setAttribute('aria-label', 'Phrase notes on this daf');
    var x = el('button', 'pn-x', '✕');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closeCards);
    listCard.appendChild(x);
    var ns = all[dafId] || [];
    if (!ns.length)
      listCard.appendChild(
        el('p', 'pn-empty', 'No notes on this daf yet. Select some words and choose Note to add one.')
      );
    var ws = words(), locate = locations(ws);
    ns.forEach(function (n) {
      var r = locate(n);
      var item = el('div', 'pn-item');
      var q = el('button', 'pn-itemquote', n.quote);
      q.type = 'button';
      if (r) {
        q.addEventListener('click', function () {
          closeCards();
          ws[r[0]].scrollIntoView({ block: 'center' });
        });
      } else q.disabled = true;
      item.appendChild(q);
      if (!r)
        item.appendChild(
          el('div', 'pn-detached', 'Detached. The quoted words are missing or the location is unclear.')
        );
      item.appendChild(el('div', 'pn-itemtext', n.text));
      var eb = el('button', 'pn-small', 'Edit'),
        db = el('button', 'pn-small', 'Delete');
      eb.type = db.type = 'button';
      eb.addEventListener('click', function () {
        edit(n, n.quote);
      });
      db.addEventListener('click', function () {
        if (!confirm('Delete this note?')) return;
        gone[n.id] = 1;
        all[dafId] = all[dafId].filter(function (m) {
          return m.id !== n.id;
        });
        persist();
        decorate();
        showList();
      });
      item.appendChild(eb);
      item.appendChild(db);
      listCard.appendChild(item);
    });
    listCard.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeCards();
    });
    document.body.appendChild(listCard);
    x.focus();
  }

  function setMode(on) {
    mode = !!on;
    first = null;
    document.body.classList.toggle('is-phrase-noting', mode);
    var b = document.getElementById('pnStart'),
      hint = document.getElementById('pnHint');
    if (b) b.setAttribute('aria-pressed', mode ? 'true' : 'false');
    if (hint) hint.textContent = mode ? 'Tap the first word of the phrase.' : '';
    Array.prototype.forEach.call(
      document.querySelectorAll('#colMain .w[data-pn-first]'),
      function (w) {
        delete w.dataset.pnFirst;
      }
    );
  }
  // called by the reader on every word tap while the mode is on
  function pick(w) {
    var hint = document.getElementById('pnHint');
    if (!first) {
      first = w;
      w.dataset.pnFirst = '1';
      if (hint) hint.textContent = 'Now tap the last word (or the same word for one word).';
      return;
    }
    var ws = words(),
      a = ws.indexOf(first),
      b = ws.indexOf(w);
    if (a < 0 || b < 0) return setMode(false);
    if (a > b) {
      var t = a;
      a = b;
      b = t;
    }
    var quote = ws
      .slice(a, b + 1)
      .map(function (x) {
        return x.textContent.trim();
      })
      .join(' ');
    var n = {
      dafId: dafId,
      start: ws[a].dataset.key,
      end: ws[b].dataset.key,
      quote: quote,
      text: '',
    };
    setMode(false);
    edit(n, quote);
  }

  function bind() {
    var s = document.getElementById('pnStart'),
      l = document.getElementById('pnList');
    if (s)
      s.addEventListener('click', function () {
        setMode(!mode);
        var gear = document.getElementById('controlToggle');
        if (mode && gear && s.closest('#controlCenter') && !document.body.classList.contains('control-hidden')) gear.click(); // the words are behind the card
      });
    if (l) l.addEventListener('click', showList);
    // the button that started it is in the closed card, so there is a way to stop right here
    var stop = document.getElementById('pnStop');
    if (stop) stop.addEventListener('click', function () { setMode(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && mode) setMode(false);
    });
  }
  function reread() {
    all = read();
    stored = idsOf(all);
    decorate();
    if (listCard) showList();
  }
  // notes another tab saved show here, a note being written stays as it is until it is saved
  window.addEventListener('storage', function (e) {
    if (dafId && (e.key === KEY || e.key === null)) reread();
  });
  window.addEventListener('pageshow', function (e) {
    if (dafId && e.persisted) reread();
  });
  window.addEventListener('iyun:daf', function (e) {
    dafId = e.detail && e.detail.id;
    all = read();
    stored = idsOf(all);
    setMode(false);
    closeCards();
    decorate();
  });

  window.IYUN_PN = {
    active: function () {
      return mode;
    },
    pick: pick,
    // opens the note card for words chosen some other way, such as the selection menu, the words are read in order and the card is the same one the tap route uses
    fromWords: function (ws) {
      ws = (ws || []).filter(function (w) {
        return w && w.dataset && w.dataset.key;
      });
      if (!ws.length) return false;
      var quote = ws
        .map(function (x) {
          return x.textContent.trim();
        })
        .join(' ');
      edit(
        {
          dafId: dafId,
          start: ws[0].dataset.key,
          end: ws[ws.length - 1].dataset.key,
          quote: quote,
          text: '',
        },
        quote
      );
      return true;
    },
    decorate: function (id) {
      if (id) dafId = id;
      decorate();
    },
    notes: function (id) {
      return (read()[id] || []).slice();
    },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
