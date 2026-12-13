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
  function read() {
    return {
      id: cur,
      name: $('bc-name').value,
      date: $('bc-date').value,
      topics: Array.prototype.map.call($('bc-topics').children, function (r) {
        return { name: r.children[0].value, ready: Number(r.children[1].value) };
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
    if (!X.save(localStorage, read())) return say('That could not be saved.');
    say('Saved on this device.');
    draw();
    drawPlan();
  });
  $('bc-form').addEventListener('input', drawPlan);
  $('bc-add').addEventListener('click', function () {
    addTopic();
  });
  $('bc-new').addEventListener('click', function () {
    fill(null);
  });
  $('bc-delete').addEventListener('click', function () {
    X.remove(localStorage, cur);
    fill(null);
    draw();
    say('Deleted.');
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
  fill(null);
  draw();
})();
