// worksheet and test page (tch-02): edits one worksheet at a time, the preview is what prints, the answer key goes on its own page and is left out of the printout when the box is off
(function () {
  'use strict';
  var W = window.IYUN_WORKSHEET,
    C = window.IYUN_CHAZARAH,
    z = C && C.shared ? C.shared() : null,
    cur = null,
    qs = [];
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function newId() {
    return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function say(t) {
    $('ws-msg').textContent = t;
  }
  function model() {
    return { id: cur, title: $('ws-title').value, intro: $('ws-intro').value, questions: qs };
  }
  function field(label, node) {
    var p = el('p');
    var l = el('label', null, label);
    p.appendChild(l);
    p.appendChild(document.createTextNode(' '));
    p.appendChild(node);
    return p;
  }
  function renderEditor() {
    var box = $('ws-questions');
    box.textContent = '';
    qs.forEach(function (q, i) {
      var f = el('fieldset', 'ws-q');
      f.appendChild(el('legend', null, 'Question ' + (i + 1)));
      var t = el('textarea');
      t.rows = 2;
      t.maxLength = W.LIMITS.text;
      t.value = q.text;
      t.setAttribute('aria-label', 'Question ' + (i + 1) + ' text');
      t.addEventListener('input', function () {
        q.text = t.value;
        renderPreview();
      });
      f.appendChild(t);
      if (q.type === 'choice') {
        while (q.options.length < 2) q.options.push('');
        q.options.forEach(function (o, j) {
          var row = el('div'),
            r = el('input'),
            inp = el('input');
          r.type = 'radio';
          r.name = 'correct' + i;
          r.checked = q.correct === j;
          r.setAttribute('aria-label', 'Option ' + W.letter(j) + ' is correct');
          r.addEventListener('change', function () {
            q.correct = j;
            renderPreview();
          });
          inp.maxLength = W.LIMITS.option;
          inp.value = o;
          inp.setAttribute('aria-label', 'Option ' + W.letter(j));
          inp.addEventListener('input', function () {
            q.options[j] = inp.value;
            renderPreview();
          });
          row.appendChild(r);
          row.appendChild(inp);
          f.appendChild(row);
        });
        if (q.options.length < W.MAX_OPTIONS) {
          var add = el('button', 'btn secondary', 'Add an option');
          add.type = 'button';
          add.addEventListener('click', function () {
            q.options.push('');
            renderEditor();
          });
          f.appendChild(add);
        }
      } else {
        var a = el('input');
        a.maxLength = W.LIMITS.answer;
        a.value = q.answer;
        a.setAttribute('aria-label', 'Answer to question ' + (i + 1));
        a.addEventListener('input', function () {
          q.answer = a.value;
          renderPreview();
        });
        f.appendChild(
          field(
            q.type === 'blank'
              ? 'Word for the blank (use ___ in the question)'
              : 'Answer for the key',
            a
          )
        );
      }
      var s = el('input');
      s.maxLength = W.LIMITS.source;
      s.value = q.source || '';
      s.setAttribute('aria-label', 'Source of question ' + (i + 1));
      s.addEventListener('input', function () {
        q.source = s.value;
        renderPreview();
      });
      f.appendChild(field('Where it comes from (optional)', s));
      var del = el('button', 'btn secondary', 'Remove question ' + (i + 1));
      del.type = 'button';
      del.addEventListener('click', function () {
        qs.splice(i, 1);
        renderEditor();
      });
      f.appendChild(del);
      box.appendChild(f);
    });
    renderPreview();
  }
  function renderPreview() {
    var m = W.clean(model()) || { title: '', intro: '', questions: [] },
      sheet = $('ws-sheet'),
      key = $('ws-key');
    sheet.textContent = '';
    key.textContent = '';
    sheet.appendChild(el('h3', null, m.title || 'Worksheet'));
    sheet.appendChild(el('p', 'ws-name', 'Name: ______________________   Date: ______________'));
    if (m.intro) sheet.appendChild(el('p', null, m.intro));
    var ol = el('ol');
    m.questions.forEach(function (q) {
      var li = el('li', null, q.text + (q.source ? ' (' + q.source + ')' : ''));
      if (q.type === 'choice') {
        var ul = el('ol', 'ws-options');
        ul.type = 'A';
        q.options.forEach(function (o) {
          ul.appendChild(el('li', null, o));
        });
        li.appendChild(ul);
      } else if (q.type === 'open') {
        for (var k = 0; k < q.lines; k++) li.appendChild(el('div', 'ws-line'));
      }
      ol.appendChild(li);
    });
    sheet.appendChild(ol);
    key.appendChild(el('h3', null, 'Answer key: ' + (m.title || 'Worksheet')));
    var kl = el('ol');
    m.questions.forEach(function (q) {
      kl.appendChild(el('li', null, W.answerLine(q)));
    });
    key.appendChild(kl);
    key.hidden = !$('ws-withkey').checked;
    var p = W.problems(model()),
      box = $('ws-problems');
    box.textContent = '';
    p.forEach(function (x) {
      box.appendChild(el('p', null, x));
    });
  }
  function load(w) {
    cur = w ? w.id : newId();
    qs = w
      ? w.questions.map(function (q) {
          return JSON.parse(JSON.stringify(q));
        })
      : [];
    $('ws-title').value = w ? w.title : '';
    $('ws-intro').value = w ? w.intro : '';
    say('');
    renderEditor();
  }
  function renderList() {
    var list = W.load(localStorage),
      ul = $('ws-list');
    ul.textContent = '';
    list.forEach(function (w) {
      var li = el('li'),
        b = el(
          'button',
          'btn secondary',
          (w.title || 'Untitled') +
            ' (' +
            w.questions.length +
            (w.questions.length === 1 ? ' question)' : ' questions)')
        );
      b.type = 'button';
      b.addEventListener('click', function () {
        load(w);
        $('ws-title').focus();
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
    $('ws-summary').textContent = list.length
      ? list.length + (list.length === 1 ? ' worksheet' : ' worksheets') + ' on this device.'
      : 'You have not made a worksheet yet.';
  }
  document.querySelectorAll('[data-add]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (qs.length >= W.MAX_Q) return say('A worksheet can have up to ' + W.MAX_Q + ' questions.');
      var type = b.getAttribute('data-add');
      qs.push(
        type === 'choice'
          ? { type: type, text: '', options: ['', ''], correct: -1, answer: '', source: '' }
          : { type: type, text: '', answer: '', source: '', lines: 3 }
      );
      renderEditor();
      var f = $('ws-questions').querySelectorAll('textarea');
      f[f.length - 1].focus();
    });
  });
  $('ws-fromcards').addEventListener('click', function () {
    var cards = z ? Object.values(z.load().cards) : [],
      made = W.fromCards(cards, Number($('ws-cards').value));
    if (!made.length) return say('You have no cards to use yet.');
    qs = qs.concat(made).slice(0, W.MAX_Q);
    renderEditor();
    say(made.length + (made.length === 1 ? ' question' : ' questions') + ' added from your cards.');
  });
  $('ws-title').addEventListener('input', renderPreview);
  $('ws-intro').addEventListener('input', renderPreview);
  $('ws-withkey').addEventListener('change', renderPreview);
  $('ws-form').addEventListener('submit', function (e) {
    e.preventDefault();
    say(
      W.save(localStorage, model()) ? 'Saved on this device.' : 'Could not save. Add a title or question, or export and remove an old worksheet if your collection is full.'
    );
    renderList();
  });
  $('ws-new').addEventListener('click', function () {
    load(null);
    $('ws-title').focus();
  });
  $('ws-delete').addEventListener('click', function () {
    W.remove(localStorage, cur);
    load(null);
    renderList();
    say('Deleted.');
  });
  $('ws-print').addEventListener('click', function () {
    var p = W.problems(model());
    if (p.length) return say('Fix the problems listed above before printing.');
    window.print();
  });
  $('ws-copy').addEventListener('click', function () {
    var t = W.toText(model(), $('ws-withkey').checked);
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(t).then(
        function () {
          say('Copied.');
        },
        function () {
          say('Could not copy.');
        }
      );
    else say('Could not copy.');
  });
  renderList();
  load(null);
})();
