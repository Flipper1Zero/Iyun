// test preparation page (lrn-07): one test edited at a time, the plan is drawn again after every change and uses textcontent only
(function () {
  'use strict';
  var X = window.IYUN_BECHINA,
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
    return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function say(t) {
    $('bc-msg').textContent = t;
  }
  // the message says what was deleted and offers it back until something else is said
  function deleted(text, entry) {
    var b = el('button', 'Undo');
    b.type = 'button';
    b.className = 'btn secondary';
    b.addEventListener('click', function () {
      X.save(localStorage, entry);
      draw();
      fill(entry);
      say('Brought back.');
    });
    $('bc-msg').replaceChildren(text + ' ', b);
  }
  function addTopic(t) {
    var box = $('bc-topics');
    if (box.children.length >= X.MAX_TOPICS) return;
    var n = box.children.length + 1,
      row = el('div'),
      name = el('input'),
      sel = el('select');
    row.className = 'cd-answer';
    name.maxLength = X.LIMITS.topic;
    name.value = (t && t.name) || '';
    name.setAttribute('aria-label', 'Topic ' + n);
    name.placeholder = 'Topic';
    X.READY.forEach(function (label, i) {
      var o = el('option', label);
      o.value = String(i);
      sel.appendChild(o);
    });
    sel.value = String((t && t.ready) || 0);
    sel.setAttribute('aria-label', 'How ready topic ' + n + ' feels');
    row.appendChild(name);
    row.appendChild(sel);
    box.appendChild(row);
  }
  function addQuestion(q) {
    var box = $('bc-questions');
    if (box.children.length >= X.MAX_QUESTIONS) return;
    var n = box.children.length + 1,
      row = el('div'),
      qi = el('input'),
      ki = el('input');
    row.className = 'cd-answer';
    qi.maxLength = X.LIMITS.question;
    qi.value = (q && q.q) || '';
    qi.setAttribute('aria-label', 'Question ' + n);
    qi.placeholder = 'Question';
    ki.maxLength = X.LIMITS.key;
    ki.value = (q && q.key) || '';
    ki.setAttribute('aria-label', 'Your answer to question ' + n);
    ki.placeholder = 'Your answer';
    // earlier results travel with the row so saving again keeps them
    row.dataset.history = JSON.stringify((q && q.history) || []);
    row.appendChild(qi);
    row.appendChild(ki);
    box.appendChild(row);
  }
  function read() {
    return {
      id: cur,
      name: $('bc-name').value,
      date: $('bc-date').value,
      topics: Array.prototype.map.call($('bc-topics').children, function (r) {
        return { name: r.children[0].value, ready: Number(r.children[1].value) };
      }),
      questions: Array.prototype.map.call($('bc-questions').children, function (r) {
        var h = [];
        try {
          h = JSON.parse(r.dataset.history || '[]');
        } catch (e) {}
        return { q: r.children[0].value, key: r.children[1].value, history: h };
      }),
    };
  }
  function drawPlan() {
    var ex = X.clean(read()),
      ol = $('bc-plan');
    ol.textContent = '';
    $('bc-plan-note').textContent = '';
    if (!ex) return;
    var left = X.daysLeft(ex, today());
    if (left < 0) {
      $('bc-plan-note').textContent = 'This test date has passed.';
      return;
    }
    $('bc-plan-note').textContent =
      (left === 0 ? 'The test is today' : left === 1 ? '1 day left' : left + ' days left') +
      ', ' +
      X.readiness(ex) +
      ' percent of topics marked ready.';
    X.plan(ex, today()).forEach(function (d) {
      ol.appendChild(
        el(
          'li',
          d.date + ': ' + (d.review ? 'read through everything' : d.topics.join(', ') || 'rest')
        )
      );
    });
  }
  function fill(e) {
    cur = e ? e.id : newId();
    $('bc-name').value = e ? e.name : '';
    $('bc-date').value = e ? e.date : X.addDays(today(), 7);
    $('bc-topics').textContent = '';
    ((e && e.topics) || []).forEach(addTopic);
    if (!$('bc-topics').children.length) addTopic();
    $('bc-questions').textContent = '';
    ((e && e.questions) || []).forEach(addQuestion);
    if (!$('bc-questions').children.length) addQuestion();
    endRound();
    drawPractice();
    $('bc-form-h').textContent = e ? 'Edit this test' : 'Add a test';
    say('');
    drawPlan();
  }
  function draw() {
    var all = X.load(localStorage),
      ul = $('bc-list');
    $('bc-summary').textContent = all.length
      ? all.length + (all.length === 1 ? ' test' : ' tests') + ' saved.'
      : 'You have not added a test yet.';
    ul.textContent = '';
    all.forEach(function (e) {
      var li = el('li'),
        left = X.daysLeft(e, today()),
        b = el(
          'button',
          e.name +
            ' (' +
            (left < 0 ? 'passed' : left === 0 ? 'today' : left === 1 ? '1 day' : left + ' days') +
            ')'
        );
      b.type = 'button';
      b.className = 'btn secondary';
      b.addEventListener('click', function () {
        fill(e);
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
  }
  $('bc-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!$('bc-name').value.trim()) return say('Write a name for the test.');
    if (!X.validDate($('bc-date').value)) return say('Choose a date.');
    if (!X.save(localStorage, read())) return say('That could not be saved. Export and remove an old test if your collection is full.');
    say('Saved on this device.');
    draw();
    drawPlan();
    drawPractice();
  });
  $('bc-form').addEventListener('input', drawPlan);
  $('bc-add').addEventListener('click', function () {
    addTopic();
  });
  $('bc-new').addEventListener('click', function () {
    fill(null);
  });
  $('bc-delete').addEventListener('click', function () {
    var gone = X.load(localStorage).find(function (e) {
      return e.id === cur;
    });
    X.remove(localStorage, cur);
    fill(null);
    draw();
    if (gone) deleted(gone.name + ' deleted.', gone);
    else say('Cleared.');
  });
  $('bc-copy').addEventListener('click', function () {
    var ex = X.clean(read());
    if (!ex) return say('Choose a date first.');
    (navigator.clipboard
      ? navigator.clipboard.writeText(X.toText(ex, today()))
      : Promise.reject()
    ).then(
      function () {
        say('Copied.');
      },
      function () {
        say('Could not copy.');
      }
    );
  });
  $('bc-add-q').addEventListener('click', function () {
    addQuestion();
  });
  // practice works on the saved copy of the test so results are kept with it
  var round = null;
  function saved() {
    return (
      X.load(localStorage).filter(function (x) {
        return x.id === cur;
      })[0] || null
    );
  }
  function endRound() {
    round = null;
    $('bc-prac').hidden = true;
    $('bc-prac-key').hidden = true;
    $('bc-prac-rate').hidden = true;
  }
  function drawPractice() {
    var ex = saved(),
      n = ex ? ex.questions.length : 0,
      s = ex ? X.stats(ex) : null;
    $('bc-prac-start').disabled = !n;
    $('bc-prac-note').textContent = !ex
      ? 'Save the test to practise its questions.'
      : !n
        ? 'Add a question and save to practise.'
        : n +
          (n === 1 ? ' question: ' : ' questions: ') +
          s.untried +
          ' not tried, ' +
          s.missed +
          ' missed last time, ' +
          s.shaky +
          ' shaky, ' +
          s.knew +
          ' known.';
  }
  function showQuestion() {
    var ex = saved();
    if (!ex || !round) return endRound();
    if (round.pos >= round.order.length) {
      endRound();
      drawPractice();
      $('bc-prac-note').textContent = 'Round finished. ' + $('bc-prac-note').textContent;
      return;
    }
    var q = ex.questions[round.order[round.pos]];
    $('bc-prac').hidden = false;
    $('bc-prac-count').textContent = 'Question ' + (round.pos + 1) + ' of ' + round.order.length;
    $('bc-prac-q').textContent = q.q;
    $('bc-prac-key').textContent = q.key || 'You wrote no answer for this question.';
    $('bc-prac-key').hidden = true;
    $('bc-prac-rate').hidden = true;
    $('bc-prac-show').hidden = false;
    $('bc-prac-show').focus();
  }
  $('bc-prac-start').addEventListener('click', function () {
    var ex = saved();
    if (!ex || !ex.questions.length) return;
    round = { order: X.session(ex, 10), pos: 0 };
    showQuestion();
  });
  $('bc-prac-show').addEventListener('click', function () {
    $('bc-prac-key').hidden = false;
    $('bc-prac-rate').hidden = false;
    $('bc-prac-show').hidden = true;
    $('bc-prac-rate').querySelector('button').focus();
  });
  $('bc-prac-rate').addEventListener('click', function (ev) {
    var r = ev.target.getAttribute && ev.target.getAttribute('data-r');
    if (r == null || !round) return;
    var ex = saved(),
      next = ex && X.record(ex, round.order[round.pos], Number(r), today());
    if (!next) return say('That could not be saved.');
    X.save(localStorage, next);
    round.pos++;
    showQuestion();
  });
  function pack(withKeys) {
    var ex = X.clean(read());
    return ex && ex.questions.length ? X.packText(ex, withKeys) : '';
  }
  $('bc-pack-copy').addEventListener('click', function () {
    var t = pack(false);
    if (!t) return say('Add a question first.');
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(
      function () {
        say('Copied.');
      },
      function () {
        say('Could not copy.');
      }
    );
  });
  $('bc-pack-print').addEventListener('click', function () {
    var t = pack(true);
    if (!t) return say('Add a question first.');
    var box = $('bc-pack');
    box.textContent = t;
    box.hidden = false;
    document.body.classList.add('bc-printing');
    window.addEventListener(
      'afterprint',
      function () {
        box.hidden = true;
        document.body.classList.remove('bc-printing');
      },
      { once: true }
    );
    window.print();
  });
  fill(null);
  draw();
})();
