// shiur builder page (tch-01): edits one lesson at a time, the preview is the student copy by default and the teacher view only when it is chosen, a reference is linked only when the shared resolver finds exactly one text
(function () {
  'use strict';
  var S = window.IYUN_LESSON,
    R = window.IYUN_REF,
    cur = null,
    blocks = [];
  var NAMES = { source: 'Source', note: 'Note for me', question: 'Question', activity: 'Activity' };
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
    return 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function say(t) {
    $('ls-msg').textContent = t;
  }
  function model() {
    return { id: cur, title: $('ls-title').value, blocks: blocks };
  }
  function teacherView() {
    return $('ls-view-teacher').checked;
  }
  function field(label, node) {
    var p = el('p');
    p.appendChild(el('label', null, label));
    p.appendChild(document.createTextNode(' '));
    p.appendChild(node);
    return p;
  }
  function input(value, max, label, fn, tag) {
    var n = el(tag || 'input');
    n.maxLength = max;
    n.value = value || '';
    n.setAttribute('aria-label', label);
    if (tag === 'textarea') n.rows = 3;
    n.addEventListener('input', function () {
      fn(n.value);
      renderPreview();
    });
    return n;
  }
  function renderEditor() {
    var box = $('ls-blocks');
    box.textContent = '';
    blocks.forEach(function (b, i) {
      var f = el('fieldset', 'ls-block'),
        n = i + 1;
      f.appendChild(el('legend', null, 'Block ' + n + ': ' + NAMES[b.type]));
      f.appendChild(
        field(
          'Title',
          input(b.title, S.LIMITS.title, 'Block ' + n + ' title', function (v) {
            b.title = v;
          })
        )
      );
      if (b.type === 'source') {
        var note = el('span', 'small'),
          refIn = input(b.ref, S.LIMITS.ref, 'Block ' + n + ' reference', function (v) {
            b.ref = v;
            link();
          });
        var link = async function () {
          note.textContent = '';
          b.url = '';
          var typed = b.ref.trim();
          var r = R && typed ? R.resolve(typed) : null;
          if (r && (r.status === 'unverified' || r.status === 'unavailable')) {
            note.textContent = 'Checking the edition…';
            r = await R.verify(typed);
            if (b.ref.trim() !== typed) return;
            note.textContent = '';
          }
          if (r && r.status === 'exact') {
            b.url = r.candidates[0].url;
            note.appendChild(document.createTextNode('Matches ' + r.candidates[0].ref + '. '));
            var a = el('a', null, 'Open it');
            a.href = b.url;
            note.appendChild(a);
          } else if (r) note.textContent = 'Not linked, it does not match exactly one text.';
        };
        f.appendChild(field('Reference', refIn));
        f.appendChild(note);
        link();
        f.appendChild(
          field(
            'Text you want students to see',
            input(
              b.text,
              S.LIMITS.text,
              'Block ' + n + ' text',
              function (v) {
                b.text = v;
              },
              'textarea'
            )
          )
        );
        f.appendChild(
          field(
            'Which edition or source it is from',
            input(b.attribution, S.LIMITS.attribution, 'Block ' + n + ' source name', function (v) {
              b.attribution = v;
            })
          )
        );
      } else {
        f.appendChild(
          field(
            b.type === 'note'
              ? 'Note, only you see this'
              : b.type === 'question'
                ? 'Question'
                : 'What to do',
            input(
              b.text,
              S.LIMITS.text,
              'Block ' + n + ' text',
              function (v) {
                b.text = v;
              },
              'textarea'
            )
          )
        );
      }
      if (b.type === 'question')
        f.appendChild(
          field(
            'Answer, only you see this',
            input(b.answer, S.LIMITS.answer, 'Block ' + n + ' answer', function (v) {
              b.answer = v;
            })
          )
        );
      var min = input(String(b.minutes || ''), 3, 'Block ' + n + ' minutes', function (v) {
        b.minutes = Math.floor(Number(v)) || 0;
        total();
      });
      min.inputMode = 'numeric';
      f.appendChild(field('Minutes', min));
      [
        ['Move up', -1],
        ['Move down', 1],
      ].forEach(function (d) {
        var m = el('button', 'btn secondary', d[0]);
        m.type = 'button';
        m.setAttribute('aria-label', d[0] + ' block ' + n);
        m.addEventListener('click', function () {
          blocks = S.move(blocks, i, d[1]);
          renderEditor();
          var again = $('ls-blocks').querySelectorAll('.ls-block')[i + d[1]];
          if (again)
            again
              .querySelector('button[aria-label="' + d[0] + ' block ' + (n + d[1]) + '"]')
              .focus();
        });
        f.appendChild(m);
      });
      var del = el('button', 'btn secondary', 'Remove block ' + n);
      del.type = 'button';
      del.addEventListener('click', function () {
        blocks.splice(i, 1);
        renderEditor();
      });
      f.appendChild(del);
      box.appendChild(f);
    });
    total();
    renderPreview();
  }
  function total() {
    $('ls-total').textContent = 'Planned time: ' + S.totalMinutes(model()) + ' minutes.';
  }
  function renderPreview() {
    var out = $('ls-preview'),
      teacher = teacherView(),
      c = S.clean(model()) || { title: '', blocks: [] },
      view = teacher ? c : S.studentCopy(c) || { title: '', blocks: [] };
    out.textContent = '';
    out.appendChild(el('h3', null, view.title || 'Lesson'));
    if (teacher) out.appendChild(el('p', null, 'Teacher view. Do not print this for students.'));
    var ol = el('ol');
    view.blocks.forEach(function (b) {
      var li = el('li');
      li.appendChild(el('strong', null, NAMES[b.type] + (b.title ? ': ' + b.title : '')));
      if (teacher && b.minutes) li.appendChild(document.createTextNode(' (' + b.minutes + ' min)'));
      if (b.ref) li.appendChild(el('div', null, 'Reference: ' + b.ref));
      if (b.text && b.text !== b.title) li.appendChild(el('div', 'ls-text', b.text));
      if (b.attribution) li.appendChild(el('div', 'small', 'From: ' + b.attribution));
      if (teacher && b.answer) li.appendChild(el('div', null, 'Answer: ' + b.answer));
      ol.appendChild(li);
    });
    out.appendChild(ol);
    var box = $('ls-problems');
    box.textContent = '';
    S.problems(model()).forEach(function (p) {
      box.appendChild(el('p', null, p));
    });
  }
  function load(l) {
    cur = l ? l.id : newId();
    $('ls-present').href = 'present.html?id=' + encodeURIComponent(cur);
    blocks = l ? JSON.parse(JSON.stringify(l.blocks)) : [];
    $('ls-title').value = l ? l.title : '';
    say('');
    renderEditor();
  }
  function renderList() {
    var list = S.load(localStorage),
      ul = $('ls-list');
    ul.textContent = '';
    list.forEach(function (l) {
      var li = el('li'),
        b = el(
          'button',
          'btn secondary',
          (l.title || 'Untitled') +
            ' (' +
            l.blocks.length +
            (l.blocks.length === 1 ? ' block)' : ' blocks)')
        );
      b.type = 'button';
      b.addEventListener('click', function () {
        load(l);
        $('ls-title').focus();
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
    $('ls-summary').textContent = list.length
      ? list.length + (list.length === 1 ? ' lesson' : ' lessons') + ' on this device.'
      : 'You have not planned a lesson yet.';
  }
  document.querySelectorAll('[data-add]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (blocks.length >= S.MAX_BLOCKS)
        return say('A lesson can have up to ' + S.MAX_BLOCKS + ' blocks.');
      blocks.push({
        type: b.getAttribute('data-add'),
        title: '',
        text: '',
        ref: '',
        url: '',
        attribution: '',
        answer: '',
        minutes: 0,
      });
      renderEditor();
      var f = $('ls-blocks').querySelectorAll('.ls-block');
      f[f.length - 1].querySelector('input, textarea').focus();
    });
  });
  $('ls-title').addEventListener('input', renderPreview);
  $('ls-view-student').addEventListener('change', renderPreview);
  $('ls-view-teacher').addEventListener('change', renderPreview);
  $('ls-form').addEventListener('submit', function (e) {
    e.preventDefault();
    say(
      S.save(localStorage, model())
        ? 'Saved on this device. You can present it now.'
        : 'Could not save. Add a title or block, or export and remove an old lesson if your collection is full.'
    );
    renderList();
  });
  $('ls-new').addEventListener('click', function () {
    load(null);
    $('ls-title').focus();
  });
  $('ls-copy-lesson').addEventListener('click', function () {
    var d = S.duplicate(model(), newId());
    if (!d) return say('There is nothing to copy yet.');
    if (!S.save(localStorage, d)) return say('The copy could not be saved. Your existing lessons are unchanged.');
    load(d);
    renderList();
    say('A copy was saved. You are now editing the copy.');
  });
  $('ls-delete').addEventListener('click', function () {
    // what is on the page can be ahead of what was saved, so undo brings back both
    var was = JSON.parse(JSON.stringify(model())),
      list = S.load(localStorage),
      index = list.findIndex(function (l) {
        return l.id === was.id;
      }),
      saved = index >= 0 ? list[index] : null;
    // an empty plan that was never saved has nothing to delete
    if (!saved && !was.title.trim() && !was.blocks.length) return say('There is nothing to delete.');
    try {
      S.remove(localStorage, cur);
    } catch (e) {
      return say('Could not delete. Browser storage is full or blocked.');
    }
    load(null);
    renderList();
    say((saved ? 'Deleted' : 'Cleared') + ' “' + (was.title.trim() || 'Untitled') + '”. ');
    var undo = el('button', 'btn secondary', 'Undo');
    undo.type = 'button';
    undo.addEventListener('click', function () {
      var back = false;
      try {
        back = !saved || S.restore(localStorage, saved, index);
      } catch (e) {}
      if (!back) return say('Could not bring it back. Browser storage or the collection is full.');
      load(was);
      renderList();
      say('The lesson is back.');
      $('ls-title').focus();
    });
    $('ls-msg').appendChild(undo);
    undo.focus();
  });
  $('ls-print').addEventListener('click', function () {
    if (S.problems(model()).length) return say('Fix the problems listed above before printing.');
    window.print();
  });
  $('ls-copy').addEventListener('click', function () {
    var t = S.toText(model(), teacherView());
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
