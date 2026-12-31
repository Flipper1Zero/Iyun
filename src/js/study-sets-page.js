// the study sets page (sets.html): draws the list, import, flashcards, learn, test and match, the logic is in study-sets.js, everything is built with textContent so a pasted term can never run as html
(function () {
  'use strict';
  var S = window.IYUN_SETS;
  if (!S) return;
  var lib = S.create({ storage: window.localStorage });
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(label, fn, cls) {
    var b = el('button', cls || 'btn', label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function say(id, text) {
    $(id).textContent = text;
  }

  var current = null, // set being studied
    mode = 'cards',
    stage = $('ss-stage');

  // ---- list and import ----
  function drawList() {
    var sets = lib.list(), ul = $('ss-sets');
    ul.replaceChildren();
    $('ss-empty').hidden = sets.length > 0;
    sets.forEach(function (s) {
      var li = el('li');
      var open = btn(s.title + ' (' + s.cards.length + ' cards)', function () { openSet(s.id); }, 'btn');
      open.setAttribute('dir', 'auto');
      li.append(open, ' ', btn('Delete', function () {
        if (!window.confirm('Delete “' + s.title + '”? This cannot be undone.')) return;
        lib.remove(s.id);
        drawList();
      }));
      ul.append(li);
    });
  }
  function makeSet(title, text) {
    var r = S.parseTerms(text);
    if (!r.cards.length) {
      say('ss-msg', 'No cards found. Put a term and its meaning on each line, with a tab between them.');
      return;
    }
    try {
      var set = lib.create(title, r.cards);
      say('ss-msg', 'Made “' + set.title + '” with ' + set.cards.length + ' cards' + (r.skipped ? ' (' + r.skipped + ' lines skipped).' : '.'));
      $('ss-text').value = '';
      $('ss-title').value = '';
      drawList();
    } catch (e) {
      say('ss-msg', e.message);
    }
  }
  $('ss-create').addEventListener('click', function () {
    makeSet($('ss-title').value, $('ss-text').value);
  });
  $('ss-file').addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (!f) return;
    if (f.size > 1000000) return say('ss-msg', 'That file is too large, keep it under 1 MB.');
    var rd = new FileReader();
    rd.onload = function () {
      // a file only fills the box, the person looks at it before it becomes a set
      $('ss-text').value = String(rd.result || '');
      if (!$('ss-title').value) $('ss-title').value = f.name.replace(/\.[^.]+$/, '');
      say('ss-msg', 'File loaded. Check the terms, then choose Make the set.');
    };
    rd.onerror = function () { say('ss-msg', 'That file could not be read.'); };
    rd.readAsText(f);
  });

  // ---- one set ----
  // the open set is a copy, another tab can have edited the stored one or put a set-aside copy in its place, and saving this copy over it would lose that
  function changedElsewhere() {
    function text(set) {
      return JSON.stringify([set.title, set.cards.map(function (c) { return [c.id, c.t, c.d]; })]);
    }
    var now = lib.get(current.id);
    return !!now && text(now) !== text(current);
  }
  function openSet(id) {
    current = lib.get(id);
    if (!current) return;
    $('ss-list-view').hidden = true;
    $('ss-set-view').hidden = false;
    $('ss-set-title').textContent = current.title;
    $('ss-set-title').setAttribute('dir', 'auto');
    $('ss-set-count').textContent = current.cards.length + ' cards';
    drawModes();
    show('cards');
    $('ss-set-title').focus();
  }
  $('ss-back').addEventListener('click', function () {
    current = null;
    $('ss-set-view').hidden = true;
    $('ss-list-view').hidden = false;
    stage.replaceChildren();
    drawList();
  });
  var MODES = [['cards', 'Flashcards'], ['learn', 'Learn'], ['test', 'Test'], ['match', 'Match'], ['edit', 'Edit and export']];
  function drawModes() {
    var box = $('ss-modes');
    box.replaceChildren();
    MODES.forEach(function (m) {
      var b = btn(m[1], function () { show(m[0]); });
      b.id = 'ss-mode-' + m[0];
      box.append(b, ' ');
    });
  }
  function show(m) {
    mode = m;
    MODES.forEach(function (x) {
      var b = $('ss-mode-' + x[0]);
      if (b) b.setAttribute('aria-pressed', x[0] === m ? 'true' : 'false');
    });
    stage.replaceChildren();
    ({ cards: flashcards, learn: learn, test: testSetup, match: match, edit: edit })[m]();
  }
  function cardsOf() {
    return current.cards;
  }
  function side(text, cls) {
    var p = el('p', cls, text);
    p.setAttribute('dir', 'auto');
    return p;
  }

  // flashcards: flip, step, shuffle, star, and a term-first or meaning-first switch
  function flashcards() {
    var deck = cardsOf().slice(), i = 0, flipped = false, starsOnly = false, reverse = false;
    var box = el('div', 'ss-card-box'), info = el('p', 'small muted');
    info.setAttribute('role', 'status');
    stage.append(info, box);
    var tools = el('p');
    stage.append(tools);
    function visible() {
      return starsOnly ? deck.filter(function (c) { return c.star; }) : deck;
    }
    function draw() {
      var list = visible();
      box.replaceChildren();
      if (!list.length) {
        info.textContent = 'No starred cards yet.';
        return;
      }
      if (i >= list.length) i = list.length - 1;
      var c = list[i];
      info.textContent = 'Card ' + (i + 1) + ' of ' + list.length + (c.star ? ' · starred' : '');
      var front = reverse ? c.d : c.t, back = reverse ? c.t : c.d;
      var card = el('button', 'ss-flash');
      card.type = 'button';
      card.setAttribute('dir', 'auto');
      card.textContent = flipped ? back : front;
      card.setAttribute('aria-label', (flipped ? 'Answer: ' : 'Question: ') + (flipped ? back : front) + '. Press to flip.');
      card.addEventListener('click', function () { flipped = !flipped; draw(); card.focus(); });
      box.append(card);
      var s = $('ss-flash-star');
      if (s) s.textContent = c.star ? 'Unstar' : 'Star';
    }
    function step(d) {
      var n = visible().length;
      if (!n) return;
      i = (i + d + n) % n;
      flipped = false;
      draw();
    }
    tools.append(
      btn('Previous', function () { step(-1); }), ' ',
      btn('Next', function () { step(1); }), ' ',
      btn('Shuffle', function () { deck = S.shuffle(deck); i = 0; flipped = false; draw(); }), ' ',
      (function () {
        var b = btn('Star', function () {
          var list = visible();
          if (!list[i]) return;
          list[i].star = !list[i].star;
          // a star that was not kept is taken back, and the reason is written after the card is drawn
          var problem = save(deck);
          if (problem) list[i].star = !list[i].star;
          draw();
          if (problem) info.textContent = problem;
        });
        b.id = 'ss-flash-star';
        return b;
      })(), ' ',
      btn('Starred only', function () {
        starsOnly = !starsOnly;
        this.setAttribute('aria-pressed', starsOnly ? 'true' : 'false');
        i = 0;
        flipped = false;
        draw();
      }), ' ',
      btn('Meaning first', function () {
        reverse = !reverse;
        this.setAttribute('aria-pressed', reverse ? 'true' : 'false');
        flipped = false;
        draw();
      })
    );
    stage.append(el('p', 'small muted', 'Press the card to flip it. With a card focused, Space or Enter flips.'));
    function save(list) {
      if (changedElsewhere()) return 'Not saved. This set was changed in another tab. Go back and open it again.';
      // stars live on the set, the shuffled order is only for this sitting
      var byId = {};
      list.forEach(function (c) { byId[c.id] = c; });
      current.cards.forEach(function (c) { if (byId[c.id]) c.star = byId[c.id].star; });
      try { lib.update(current.id, { cards: current.cards }); } catch (e) { return e.message; }
    }
    draw();
  }

  // learn: pick the meaning, then type it, a miss comes back sooner
  function learn() {
    var cards = cardsOf(), st = S.learnStart(cards), byId = {};
    cards.forEach(function (c) { byId[c.id] = c; });
    var prog = el('p', 'small muted');
    prog.setAttribute('role', 'status');
    var box = el('div');
    stage.append(prog, box);
    function next() {
      box.replaceChildren();
      var id = S.learnNext(st);
      prog.textContent = st.done + ' of ' + st.total + ' learned';
      if (!id) {
        box.append(el('p', null, 'All ' + st.total + ' cards learned. Nice work.'), btn('Go again', function () { show('learn'); }));
        return;
      }
      var c = byId[id], m = S.learnMode(st, id);
      var valid = S.answersFor(cards, c, 'd');
      box.append(side(c.t, 'ss-prompt'));
      var feedback = el('p');
      feedback.setAttribute('role', 'status');
      function result(ok) {
        feedback.textContent = ok ? 'Correct.' : 'Check your saved answers. ' + valid.join(' / ');
        S.learnAnswer(st, id, ok);
        box.querySelectorAll('button, input').forEach(function (n) { n.disabled = true; });
        box.append(btn('Continue', next));
        box.querySelector('button:last-child').focus();
      }
      if (m === 'mc') {
        var list = el('div', 'ss-options');
        S.choices(cards, c, 'd', 4).forEach(function (o) {
          var b = btn(o, function () { result(o === c.d); });
          b.setAttribute('dir', 'auto');
          list.append(b);
        });
        box.append(list);
      } else {
        var form = el('form'), inp = el('input');
        inp.type = 'text';
        inp.setAttribute('aria-label', 'Type the meaning');
        inp.setAttribute('dir', 'auto');
        inp.autocomplete = 'off';
        var go = el('button', 'btn', 'Check');
        go.type = 'submit';
        form.append(inp, ' ', go);
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          result(S.accepts(valid, inp.value));
        });
        box.append(form);
        inp.focus();
      }
      box.append(feedback);
    }
    next();
  }

  // test: set up, take, then see the score and what was missed
  function testSetup() {
    var cards = cardsOf();
    var form = el('form');
    var n = el('input');
    n.type = 'number';
    n.min = '1';
    n.max = String(cards.length);
    n.value = String(Math.min(20, cards.length));
    n.id = 'ss-test-n';
    var lbl = el('label', null, 'Questions ');
    lbl.setAttribute('for', 'ss-test-n');
    var rev = el('input');
    rev.type = 'checkbox';
    rev.id = 'ss-test-rev';
    var rl = el('label', null, ' Ask the meaning, answer with the term');
    rl.setAttribute('for', 'ss-test-rev');
    var go = el('button', 'btn', 'Start test');
    go.type = 'submit';
    form.append(lbl, n, el('br'), rev, rl, el('br'), go);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var count = Math.max(1, Math.min(cards.length, parseInt(n.value, 10) || cards.length));
      takeTest(S.buildTest(cards, { count: count, reverse: rev.checked }));
    });
    stage.append(form);
  }
  function takeTest(qs) {
    stage.replaceChildren();
    var form = el('form'), fields = [];
    qs.forEach(function (q, i) {
      var fs = el('fieldset'), lg = el('legend', null, i + 1 + '. ' + (q.kind === 'tf' ? 'True or false: “' + q.prompt + '” means “' + q.shown + '”' : q.prompt));
      lg.setAttribute('dir', 'auto');
      fs.append(lg);
      var get;
      if (q.kind === 'written') {
        var inp = el('input');
        inp.type = 'text';
        inp.autocomplete = 'off';
        inp.setAttribute('dir', 'auto');
        inp.setAttribute('aria-label', 'Your answer to question ' + (i + 1));
        fs.append(inp);
        get = function () { return inp.value; };
      } else {
        var opts = q.kind === 'tf' ? [[true, 'True'], [false, 'False']] : q.options.map(function (o) { return [o, o]; });
        opts.forEach(function (o, k) {
          var r = el('input');
          r.type = 'radio';
          r.name = 'q' + i;
          r.id = 'q' + i + '-' + k;
          var l = el('label', null, ' ' + o[1]);
          l.setAttribute('for', r.id);
          l.setAttribute('dir', 'auto');
          r.addEventListener('change', function () { r.dataset.chosen = '1'; });
          fs.append(r, l, el('br'));
          r._v = o[0];
        });
        get = function () {
          var picked = fs.querySelector('input:checked');
          return picked ? picked._v : undefined;
        };
      }
      fields.push(get);
      form.append(fs);
    });
    var done = el('button', 'btn', 'Finish test');
    done.type = 'submit';
    form.append(done);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var answers = fields.map(function (f) { return f(); });
      showResult(qs, answers);
    });
    stage.append(form);
    if (fields.length) form.querySelector('input').focus();
  }
  function showResult(qs, answers) {
    stage.replaceChildren();
    var r = S.scoreTest(qs, answers);
    var h = el('p', null, 'You got ' + r.right + ' of ' + r.total + ' right.');
    h.setAttribute('role', 'status');
    stage.append(h);
    var ul = el('ul');
    qs.forEach(function (q, i) {
      var a = answers[i];
      var good = S.scoreTest([q], [a]).right === 1;
      if (good) return;
      var li = el('li');
      li.append(el('bdi', null, q.prompt), ' → ', el('bdi', null, q.accepted.join(' / ')));
      if (a === undefined || a === '') li.append(' (no answer)');
      li.setAttribute('dir', 'auto');
      ul.append(li);
    });
    if (ul.children.length) {
      stage.append(el('p', null, 'Review these saved answers'), ul,
        btn('Retry missed questions', function () { takeTest(S.retry(qs, answers)); }), ' ');
    }
    stage.append(btn('Take another test', function () { show('test'); }));
  }

  // match: pair every term with its meaning, a timer shows how fast
  function match() {
    var board = S.matchBoard(cardsOf()), picked = null, pairs = board.length / 2, found = 0, t0 = Date.now();
    var msg = el('p', 'small muted', 'Choose a term, then its meaning.');
    msg.setAttribute('role', 'status');
    var grid = el('div', 'ss-grid');
    stage.append(msg, grid);
    board.forEach(function (tile) {
      var b = el('button', 'btn ss-tile', tile.text);
      b.type = 'button';
      b.setAttribute('dir', 'auto');
      b.addEventListener('click', function () {
        if (b.disabled) return;
        if (!picked) {
          picked = { tile: tile, b: b };
          b.setAttribute('aria-pressed', 'true');
          return;
        }
        if (picked.b === b) {
          b.setAttribute('aria-pressed', 'false');
          picked = null;
          return;
        }
        if (picked.tile.id === tile.id && picked.tile.side !== tile.side) {
          picked.b.disabled = b.disabled = true;
          picked.b.classList.add('ss-found');
          b.classList.add('ss-found');
          found++;
          msg.textContent = found + ' of ' + pairs + ' matched.';
          if (found === pairs) {
            msg.textContent = 'All matched in ' + Math.round((Date.now() - t0) / 1000) + ' seconds.';
            stage.append(btn('Play again', function () { show('match'); }));
          }
        } else {
          msg.textContent = 'Not a pair. Try again.';
        }
        picked.b.setAttribute('aria-pressed', 'false');
        picked = null;
      });
      grid.append(b);
    });
  }

  // edit: rename, change cards as text, export, and put cards into Chazarah
  function edit() {
    var title = el('input');
    title.type = 'text';
    title.maxLength = 120;
    title.value = current.title;
    title.id = 'ss-edit-title';
    var tl = el('label', null, 'Name');
    tl.setAttribute('for', 'ss-edit-title');
    var ta = el('textarea');
    ta.rows = 10;
    ta.id = 'ss-edit-text';
    ta.style.width = '100%';
    ta.setAttribute('dir', 'auto');
    ta.value = S.toTsv(current);
    var ll = el('label', null, 'Cards, one per line, a tab between term and meaning');
    ll.setAttribute('for', 'ss-edit-text');
    var msg = el('p');
    msg.setAttribute('role', 'status');
    function download(name, type, text) {
      var a = el('a');
      a.href = URL.createObjectURL(new Blob([text], { type: type }));
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
    }
    var safeName = (current.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'set').slice(0, 40);
    stage.append(
      el('p', null, ''), tl, el('br'), title, el('p'), ll, el('br'), ta,
      el('p'),
      btn('Save changes', function () {
        if (changedElsewhere()) return (msg.textContent = 'Not saved. This set was changed in another tab. Copy your text, then go back and open the set again.');
        var r = S.parseTerms(ta.value);
        // keep the star on cards whose term is unchanged
        var stars = {};
        current.cards.forEach(function (c) { if (c.star) stars[c.t + '\u0001' + c.d] = 1; });
        r.cards.forEach(function (c) { c.star = !!stars[c.t + '\u0001' + c.d]; });
        try {
          current = lib.update(current.id, { title: title.value, cards: r.cards });
          $('ss-set-title').textContent = current.title;
          $('ss-set-count').textContent = current.cards.length + ' cards';
          msg.textContent = 'Saved ' + current.cards.length + ' cards' + (r.skipped ? ' (' + r.skipped + ' lines skipped).' : '.');
        } catch (e) {
          msg.textContent = e.message;
        }
      }), ' ',
      btn('Download CSV', function () { download(safeName + '.csv', 'text/csv', S.toCsv(current)); }), ' ',
      btn('Download text', function () { download(safeName + '.txt', 'text/plain', S.toTsv(current)); }), ' ',
      btn('Add all to Chazarah', function () {
        var C = window.IYUN_CHAZARAH;
        if (!C) return (msg.textContent = 'Chazarah is not available here.');
        var z, added = 0, had = 0;
        try {
          z = C.create({ storage: window.localStorage, FSRS: window.FSRS });
          current.cards.forEach(function (c) {
            var r = z.addManual(c.t, c.d);
            if (r.added) added++;
            else had++;
          });
          msg.textContent = added + ' cards added to Chazarah' + (had ? ', ' + had + ' were already there.' : '.');
        } catch (e) {
          msg.textContent = added + ' added. ' + e.message;
        }
      }),
      msg
    );
  }

  drawList();
})();
