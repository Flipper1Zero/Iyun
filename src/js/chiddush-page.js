// chiddush builder page (lrn-06): edit one entry at a time, the place is checked with the shared reference resolver and linked only when it matches exactly one text
(function () {
  'use strict';
  var K = window.IYUN_CHIDDUSH,
    R = window.IYUN_REF,
    cur = null,
    url = '',
    placeCheck = 0;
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
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function say(t) {
    $('cd-msg').textContent = t;
  }
  function addAnswer(a) {
    var box = $('cd-answers');
    if (box.children.length >= K.MAX_ANSWERS) return;
    var n = box.children.length + 1,
      row = el('div', 'cd-answer'),
      t = el('textarea'),
      s = el('input');
    t.rows = 2;
    t.maxLength = K.LIMITS.text;
    t.value = (a && a.text) || '';
    t.setAttribute('aria-label', 'Answer ' + n);
    s.maxLength = K.LIMITS.source;
    s.value = (a && a.source) || '';
    s.setAttribute('aria-label', 'Source of answer ' + n);
    s.placeholder = 'Source, for example Rashi';
    row.appendChild(t);
    row.appendChild(s);
    box.appendChild(row);
  }
  function fill(e) {
    cur = e ? e.id : newId();
    url = e ? e.url : '';
    $('cd-title').value = e ? e.title : '';
    $('cd-place').value = e ? e.place : '';
    $('cd-question').value = e ? e.question : '';
    $('cd-idea').value = e ? e.idea : '';
    $('cd-objection').value = e ? e.objection : '';
    $('cd-ready').checked = !!e && e.status === 'ready';
    $('cd-answers').textContent = '';
    ((e && e.answers) || []).forEach(addAnswer);
    if (!$('cd-answers').children.length) addAnswer();
    checkPlace();
    say('');
  }
  function read() {
    return {
      id: cur,
      title: $('cd-title').value,
      place: $('cd-place').value,
      url: url,
      question: $('cd-question').value,
      answers: Array.prototype.map.call($('cd-answers').children, function (row) {
        return { text: row.children[0].value, source: row.children[1].value };
      }),
      idea: $('cd-idea').value,
      objection: $('cd-objection').value,
      status: $('cd-ready').checked ? 'ready' : 'draft',
    };
  }
  // an exact match is linked, anything less says what is missing and links nothing
  async function checkPlace() {
    var note = $('cd-place-note'),
      text = $('cd-place').value.trim();
    note.textContent = '';
    url = '';
    var check = ++placeCheck;
    if (!text || !R) return;
    var id = cur;
    var r = R.resolve(text);
    if ((r.status === 'unverified' || r.status === 'unavailable')) {
      note.textContent = 'Checking the edition…';
      try {
        r = await R.verify(text);
      } catch (e) {
        r = { status: 'unavailable', message: 'The edition could not be checked. Try again when online.' };
      }
      if (check !== placeCheck || id !== cur || $('cd-place').value.trim() !== text) return;
      note.textContent = '';
    }
    if (r.status === 'exact') {
      url = r.candidates[0].url;
      note.appendChild(document.createTextNode('Matches ' + r.candidates[0].ref + '. '));
      var a = el('a', null, 'Open it');
      a.href = url;
      note.appendChild(a);
      var candidate = r.candidates[0];
      if (candidate.kind === 'daf' && candidate.work === 'Talmud Bavli') {
        var daf = new URLSearchParams(url.split('?')[1]).get('daf');
        if (!/^\d+[ab]$/.test(daf)) return;
        var chart = el('a', null, 'Open my argument map in a new tab');
        chart.href = 'flowchart.html?ref=' + encodeURIComponent('daf:' + candidate.title + ':' + daf);
        chart.target = '_blank';
        chart.rel = 'noopener noreferrer';
        note.append(' · ', chart);
      }
    } else if (r.status === 'ambiguous')
      note.textContent = 'More than one text matches. Add the book or tractate name.';
    else if (r.status === 'section') note.textContent = 'Add a daf, chapter or verse to link it.';
    else note.textContent = 'That is not linked. ' + (r.message || 'It does not match a text in the library.');
  }
  function renderList() {
    var list = K.load(localStorage),
      ul = $('cd-list');
    ul.textContent = '';
    list.forEach(function (e) {
      var li = el('li'),
        b = el(
          'button',
          'btn secondary',
          (e.title || 'Untitled') + (e.status === 'ready' ? ' (finished)' : ' (draft)')
        );
      b.type = 'button';
      b.addEventListener('click', function () {
        fill(e);
        $('cd-title').focus();
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
    $('cd-summary').textContent = list.length
      ? list.length + (list.length === 1 ? ' entry' : ' entries') + ' on this device.'
      : 'You have not written anything yet.';
  }
  $('cd-place').addEventListener('input', checkPlace);
  $('cd-add').addEventListener('click', function () {
    addAnswer();
    var rows = $('cd-answers').children;
    rows[rows.length - 1].children[0].focus();
  });
  $('cd-new').addEventListener('click', function () {
    fill(null);
    $('cd-title').focus();
  });
  $('cd-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var saved = K.save(localStorage, read());
    say(saved ? 'Saved on this device.' : 'Write a title, a question or an idea first, or export and remove an old entry if your collection is full.');
    renderList();
  });
  $('cd-delete').addEventListener('click', function () {
    K.remove(localStorage, cur);
    fill(null);
    renderList();
    say('Deleted.');
  });
  $('cd-sheet').addEventListener('click', function () {
    var D = window.IYUN_SHEET_DRAFT;
    if (!D) return say('Source sheet storage is unavailable.');
    var notes = K.toSheetNotes(read());
    if (!notes.length) return say('Write a title, a question or an idea first.');
    var result = D.addNotes(notes);
    if (result.ok) return say('Added to the source sheet draft. Nothing was published.');
    var messages = {
      full:'The source sheet draft is full. No writing was added.',
      damaged:'The source sheet draft is damaged. Recover it in Notes first.',
      duplicate:'This writing is already in the source sheet draft.',
      storage:'Could not save the source sheet draft. Your writing is still here.'
    };
    say(messages[result.error] || 'Could not add the writing. Nothing was published.');
  });
  $('cd-copy').addEventListener('click', function () {
    var t = K.toText(read());
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(t).then(
        function () {
          say('Copied.');
        },
        function () {
          say('Could not copy. Use Download as text instead.');
        }
      );
    else say('Could not copy. Use Download as text instead.');
  });
  $('cd-download').addEventListener('click', function () {
    var blob = new Blob([K.toText(read())], { type: 'text/plain' }),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'chiddush.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  });
  renderList();
  fill(null);
})();
