// public study sheet viewer, served at /s/<id>, builds the page with textContent only, and links passages only to this site's own readers
(function () {
  'use strict';
  var $ = function (id) {
    return document.getElementById(id);
  };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // the id comes from the /s/<id> path, or from ?id= when the page is opened directly
  var match = /\/s\/([0-9a-f]{12,40})/.exec(location.pathname),
    id = match ? match[1] : new URLSearchParams(location.search).get('id');
  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('show');
    }, 2400);
  }
  function fail(msg, title) {
    $('title').textContent = title || 'Sheet unavailable';
    // a dead end needs a way out
    var back = el('p', 'small');
    var home = el('a', 'btn', 'Go to the home page');
    home.href = 'index.html';
    var notes = el('a', '', 'Write a sheet of your own');
    notes.href = 'write.html';
    if (/sign in/i.test(msg)) {
      var signin = el('a', 'btn', 'Sign in');
      signin.href = 'index.html#signin';
      back.append(signin, document.createTextNode(' '));
    }
    back.append(home, document.createTextNode(' '), notes);
    $('status').replaceChildren(el('p', 'notice', msg), back);
  }
  if (!id || !/^[0-9a-f]{12,40}$/.test(id)) {
    fail('That link is not a valid sheet address.');
    return;
  }
  fetch('/api/sheets/' + id, { credentials: 'same-origin' })
    .then(function (r) {
      // an error response may not be json, so a failed parse is treated as an empty body
      return r
        .json()
        .catch(function () {
          return {};
        })
        .then(function (data) {
          return { ok: r.ok, status: r.status, data: data };
        });
    })
    .then(function (res) {
      if (!res.ok) {
        // a 410 response gets its own page title, "Sheet hidden"
        fail(
          res.data.error ||
            (res.status === 404
              ? 'This sheet does not exist or was deleted.'
              : 'This sheet could not be loaded.'),
          res.status === 410 ? 'Sheet hidden' : 'Sheet unavailable'
        );
        return;
      }
      showSheet(res.data.sheet);
    })
    .catch(function () {
      fail('This sheet could not be loaded. Check your connection and try again.');
    });

  function showSheet(sheet) {
    document.title = sheet.title + ' · Iyun';
    $('title').textContent = sheet.title;
    // a classmate's sheet comes without a name
    $('byline').textContent =
      (sheet.author ? 'By ' + sheet.author + ' · ' : sheet.classOnly ? 'By a student in ' + sheet.classOnly + ' · ' : '') +
      new Date(sheet.created_at).toLocaleDateString();
    // a dedication and a class-only notice come before the sources
    var intro = [];
    if (sheet.dedication) intro.push(el('p', 'notice', sheet.dedication));
    if (sheet.classOnly)
      intro.push(
        el(
          'p',
          'small muted',
          'Shared only with members of ' + sheet.classOnly + '. Do not pass the link on.'
        )
      );
    if (intro.length) $('byline').after.apply($('byline'), intro);
    if (sheet.hidden)
      $('status').replaceChildren(
        el(
          'p',
          'notice',
          'This sheet is hidden from the public after reports. Only you can see it.'
        )
      );
    var box = $('blocks');
    sheet.blocks.forEach(function (b) {
      box.appendChild(blockCard(b));
    });
    $('actions').hidden = false;
    if (sheet.mine) $('deleteBtn').hidden = false;
    if (sheet.allowQuestions) setupQuestions(sheet);
  }
  // questions from signed-in readers: the author sees all of them and can answer, a reader sees only their own thread
  function setupQuestions(sheet) {
    var box = $('askBox'),
      list = $('askList'),
      msg = $('askMsg'),
      api = '/api/sheets/' + id + '/questions';
    box.hidden = false;
    function call(url, opts) {
      return fetch(
        url,
        Object.assign(
          { credentials: 'same-origin', headers: { 'content-type': 'application/json' } },
          opts
        )
      ).then(function (r) {
        return r
          .json()
          .catch(function () {
            return {};
          })
          .then(function (d) {
            if (!r.ok) throw new Error(d.error || 'That did not work.');
            return d;
          });
      });
    }
    function render(rows) {
      list.replaceChildren();
      rows.forEach(function (q) {
        var li = el('li');
        li.appendChild(el('p', null, (q.name ? q.name + ': ' : '') + q.body));
        if (q.reply) li.appendChild(el('p', 'small muted', 'Answer: ' + q.reply));
        else if (sheet.mine) {
          var ta = el('textarea');
          ta.rows = 2;
          ta.maxLength = 1000;
          ta.setAttribute('aria-label', 'Your answer');
          var send = el('button', 'btn secondary', 'Answer');
          send.type = 'button';
          send.addEventListener('click', function () {
            call(api + '/' + q.id + '/reply', {
              method: 'POST',
              body: JSON.stringify({ reply: ta.value }),
            })
              .then(load)
              .catch(function (e) {
                msg.textContent = e.message;
              });
          });
          li.appendChild(ta);
          li.appendChild(send);
        }
        var del = el('button', 'btn secondary', 'Delete');
        del.type = 'button';
        del.addEventListener('click', function () {
          if (!confirm('Delete this question?')) return;
          call(api + '/' + q.id, { method: 'DELETE' })
            .then(load)
            .catch(function (e) {
              msg.textContent = e.message;
            });
        });
        li.appendChild(del);
        list.appendChild(li);
      });
    }
    function load() {
      call(api)
        .then(function (d) {
          msg.textContent = '';
          render(d.questions);
        })
        .catch(function (e) {
          // not signed in (401) is the normal state for a visitor
          msg.textContent = '';
          $('askNote').textContent = /sign in/i.test(e.message)
            ? 'Sign in from the home page to send the author a question.'
            : e.message;
        });
    }
    if (sheet.mine) {
      $('askNote').textContent =
        'Signed-in readers can send you questions here. Only you and the person who asked can see a question and its answer.';
    } else {
      $('askNote').textContent =
        'Only you and the author can see your question and the answer. Do not include private information.';
      $('askForm').hidden = false;
      $('askSend').addEventListener('click', function () {
        msg.textContent = 'Sending…';
        call(api, { method: 'POST', body: JSON.stringify({ body: $('askText').value }) })
          .then(function () {
            $('askText').value = '';
            msg.textContent = 'Sent. The author will see it here.';
            load();
          })
          .catch(function (e) {
            msg.textContent = /Sign in/i.test(e.message)
              ? 'Sign in from the home page to send the author a question.'
              : e.message;
          });
      });
    }
    load();
  }
  function blockCard(b) {
    var card = el('div', 'card');
    if (b.type === 'passage') {
      appendPassage(card, b);
    } else {
      // paragraphs are split on blank lines, pre-wrap keeps single line breaks inside them
      b.text.split(/\n{2,}/).forEach(function (para) {
        var p = el('p', null, para);
        p.style.whiteSpace = 'pre-wrap';
        card.appendChild(p);
      });
    }
    return card;
  }
  function appendPassage(card, b) {
    var head = el('h3');
    // only this site's readers are linked, a sheet cannot send visitors to other sites through its url field
    if (b.url && /^(book|gemara)\.html\?/.test(b.url)) {
      var a = el('a', null, b.ref);
      a.href = b.url;
      head.appendChild(a);
    } else head.textContent = b.ref;
    card.appendChild(head);
    if (b.he) {
      var he = el('div', 'he-text', b.he);
      he.lang = 'he';
      he.dir = 'rtl';
      card.appendChild(he);
    }
    if (b.en) card.appendChild(el('p', null, b.en));
    if (b.license) card.appendChild(el('p', 'small muted', b.license));
  }

  // where the clipboard api is missing or refused, the link is shown in the toast so it can be copied by hand
  $('copyLink').addEventListener('click', function () {
    var u = location.origin + '/s/' + id;
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(
      function () {
        toast('Link copied');
      },
      function () {
        toast(u);
      }
    );
  });
  $('printBtn').addEventListener('click', function () {
    window.print();
  });
  $('reportBtn').addEventListener('click', function () {
    $('reportBox').hidden = !$('reportBox').hidden;
    if (!$('reportBox').hidden) $('reason').focus();
  });
  $('sendReport').addEventListener('click', function () {
    var msg = $('reportMsg');
    msg.textContent = 'Sending…';
    fetch('/api/sheets/' + id + '/report', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: $('reason').value }),
    })
      .then(function (r) {
        return r.json().then(function (d) {
          if (!r.ok) throw new Error(d.error || 'Could not send the report.');
        });
      })
      .then(function () {
        msg.textContent = 'Thank you. The report was recorded.';
        $('sendReport').disabled = true;
      })
      .catch(function (e) {
        msg.textContent = e.message;
      });
  });
  $('deleteBtn').addEventListener('click', function () {
    if (!confirm('Delete this sheet permanently? Its link will stop working.')) return;
    fetch('/api/sheets/' + id, { method: 'DELETE', credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('Could not delete it.');
        location.href = 'notes.html#sheet';
      })
      .catch(function (e) {
        toast(e.message);
      });
  });
})();
