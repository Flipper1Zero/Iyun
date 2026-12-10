// questions, assignments + session recap for the open group (chavruta.html), the server side is in server.js / worker/index.js
// teacher = the group owner. a student's progress on an assignment is only ever sent when they press the button (opt-in),
// and the owner's list shows only those who did. everything typed is written w/ textContent, never innerHTML
(function () {
  'use strict';
  var cloud = window.IYUN_CLOUD,
    panel = document.getElementById('shiurPanel');
  if (!cloud || !panel) return;
  var room = null,
    isOwner = false;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function btn(label, fn) {
    var b = el('button', 'btn secondary', label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function field(tag, attrs, label) {
    var f = el(tag, 'grow');
    Object.keys(attrs).forEach(function (k) {
      f[k] = attrs[k];
    });
    f.setAttribute('aria-label', label);
    return f;
  }
  function when(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  }
  var path = function (rest) {
    return 'rooms/' + room.id + '/' + rest;
  };
  var qBox, aBox, rBox;

  function paint() {
    panel.replaceChildren();
    var q = el('section', 'card sr-card'),
      a = el('section', 'card sr-card');
    q.appendChild(el('h3', null, 'Questions'));
    qBox = el('div');
    q.appendChild(qBox);
    var ref = field(
        'input',
        { type: 'text', maxLength: 160, placeholder: 'About (optional)' },
        'Passage the question is about'
      ),
      text = field(
        'textarea',
        { rows: 2, maxLength: 1000, placeholder: 'Ask a question…' },
        'Your question'
      ),
      form = el('form', 'sr-form'),
      go = el('button', 'btn', 'Ask');
    go.type = 'submit';
    form.append(ref, text, go);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!text.value.trim()) return;
      cloud
        .request(path('questions'), {
          method: 'POST',
          body: JSON.stringify({ ref: ref.value, body: text.value }),
        })
        .then(function () {
          text.value = '';
          loadQuestions();
        })
        .catch(function (err) {
          alert(err.message);
        });
    });
    q.appendChild(form);
    a.appendChild(el('h3', null, 'Assignments'));
    a.appendChild(
      el(
        'p',
        'small muted',
        isOwner
          ? 'Students choose whether to share that they have read something. You only see the students who did.'
          : 'Marking something as read shares that with the group owner only. Nothing else about your reading is shared, and leaving the group removes it.'
      )
    );
    aBox = el('div');
    a.appendChild(aBox);
    if (isOwner) {
      var f1 = field(
          'input',
          { type: 'text', maxLength: 160, placeholder: 'Passage, e.g. Berakhot 2a' },
          'Passage to assign'
        ),
        f2 = field(
          'input',
          { type: 'text', maxLength: 160, placeholder: 'Up to (optional), e.g. Berakhot 3b' },
          'Assign up to'
        ),
        f3 = field(
          'input',
          { type: 'text', maxLength: 500, placeholder: 'Note (optional)' },
          'Note for students'
        ),
        f4 = field('input', { type: 'date' }, 'Due date (optional)'),
        af = el('form', 'sr-form'),
        ab = el('button', 'btn', 'Assign'),
        am = el('p', 'small');
      ab.type = 'submit';
      am.setAttribute('role', 'status');
      af.append(f1, f2, f3, f4, ab, am);
      af.addEventListener('submit', function (e) {
        e.preventDefault();
        // pressing Assign with nothing in the first box did nothing at all
        if (!f1.value.trim()) {
          am.textContent = 'Write the passage to start from first, for example Berakhot 2a.';
          return;
        }
        am.textContent = '';
        cloud
          .request(path('assignments'), {
            method: 'POST',
            body: JSON.stringify({
              ref: f1.value,
              ref_end: f2.value,
              note: f3.value,
              due_at: f4.value || undefined,
            }),
          })
          .then(function () {
            f1.value = f2.value = f3.value = f4.value = '';
            loadAssignments();
          })
          .catch(function (err) {
            alert(err.message);
          });
      });
      a.appendChild(af);
    }
    // a plain chavrusa group is not a class: the questions and assignments sit folded away for its members, and open
    // for the group owner and in a closed classroom
    var holder = panel;
    if (room.mode !== 'class' && !isOwner) {
      holder = el('details', 'sr-tools');
      holder.appendChild(el('summary', null, 'Questions and assignments (for a shiur or class)'));
      panel.appendChild(holder);
    }
    holder.append(q, a);
    if (isOwner) {
      var r = el('section', 'card sr-card');
      r.appendChild(el('h3', null, 'Session recap'));
      r.appendChild(
        el('p', 'small muted', 'The passages you shared and the questions asked, for you only.')
      );
      rBox = el('div');
      r.append(btn('Show recap', showRecap), rBox);
      panel.appendChild(r);
    }
    loadQuestions();
    loadAssignments();
  }

  // replies a student has already looked at, kept in this browser (question id and the reply text, so an edited reply is new again)
  var SEEN_KEY = 'iyun.seenReplies';
  function seenList() {
    try {
      var v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  }
  function replyKey(x) {
    return x.id + '|' + x.reply;
  }
  function replySeen(x) {
    return seenList().indexOf(replyKey(x)) >= 0;
  }
  function markReplySeen(x) {
    try {
      var list = seenList();
      if (list.indexOf(replyKey(x)) < 0) list.push(replyKey(x));
      localStorage.setItem(SEEN_KEY, JSON.stringify(list.slice(-200)));
    } catch (e) {
      /* storage blocked: the marker just shows again */
    }
  }
  function loadQuestions() {
    var rid = room.id;
    cloud
      .request(path('questions'))
      .then(function (r) {
        if (!room || room.id !== rid) return;
        qBox.replaceChildren();
        if (!r.questions.length) qBox.appendChild(el('p', 'small muted', 'No questions yet.'));
        r.questions.forEach(function (x) {
          var item = el('div', 'sr-item'),
            head = el(
              'div',
              'sr-meta',
              x.name + (x.ref ? ' · ' + x.ref : '') + ' · ' + when(x.created_at)
            );
          if (x.answered_at) head.appendChild(el('span', 'sr-answered', 'answered'));
          item.append(head, el('div', null, x.body));
          if (x.reply) {
            var replyLine = el('div', 'sr-reply', 'Reply: ' + x.reply);
            // a student sees a New marker on a reply they have not seen yet; it counts as seen once it has been on screen a few seconds
            if (!isOwner && !replySeen(x)) {
              replyLine.appendChild(el('span', 'sr-new', 'New'));
              setTimeout(function () {
                markReplySeen(x);
              }, 4000);
            }
            item.appendChild(replyLine);
          }
          if (isOwner && x.answered_at) {
            // the teacher can change or remove a reply, or add one to a question already marked answered
            var edit = el('textarea');
            edit.rows = 2;
            edit.maxLength = 1000;
            edit.value = x.reply || '';
            edit.placeholder = 'Write a reply';
            edit.setAttribute('aria-label', 'Edit the reply to this question');
            var bar = el('div', 'tool-row');
            bar.append(
              btn(x.reply ? 'Save reply' : 'Add reply', function () {
                cloud
                  .request(path('questions/' + x.id + '/answered'), {
                    method: 'POST',
                    body: JSON.stringify({ reply: edit.value }),
                  })
                  .then(loadQuestions);
              })
            );
            if (x.reply)
              bar.append(
                btn('Remove reply', function () {
                  cloud
                    .request(path('questions/' + x.id + '/answered'), {
                      method: 'POST',
                      body: JSON.stringify({ reply: '' }),
                    })
                    .then(loadQuestions);
                })
              );
            item.append(edit, bar);
          }
          if (isOwner && !x.answered_at) {
            // a short reply the asker sees under their question; leave it empty to only mark the question answered
            var box = el('textarea');
            box.rows = 2;
            box.maxLength = 1000;
            box.placeholder = 'Write a reply (optional)';
            box.setAttribute('aria-label', 'Reply to this question');
            var send = btn('Mark answered', function () {
              cloud
                .request(path('questions/' + x.id + '/answered'), {
                  method: 'POST',
                  body: JSON.stringify({ reply: box.value }),
                })
                .then(loadQuestions);
            });
            box.addEventListener('input', function () {
              send.textContent = box.value.trim() ? 'Send reply' : 'Mark answered';
            });
            item.append(box, send);
          }
          qBox.appendChild(item);
        });
      })
      .catch(function () {});
  }

  // the teacher's grading panel for one assignment: every student in the class with a grade box and a comment box. Nobody but the teachers and
  // that one student sees a grade, and there are no averages, ranks or totals anywhere
  function gradesPanel(x) {
    var box = el('div', 'sr-grades'),
      list = el('div'),
      msg = el('p', 'small muted'),
      open = false;
    box.hidden = false;
    var toggle = btn('Grades', function () {
      open = !open;
      list.hidden = !open;
      if (open) load();
    });
    list.hidden = true;
    function load() {
      Promise.all([
        cloud.request('rooms/' + room.id + '/members'),
        cloud.request(path('assignments/' + x.id + '/grades')),
      ])
        .then(function (res) {
          var given = {};
          res[1].grades.forEach(function (g) {
            given[g.userId] = g;
          });
          list.replaceChildren(
            el(
              'p',
              'small muted',
              'Only you and the student can see their grade. It is deleted if they leave the class or the assignment is deleted.'
            )
          );
          var students = res[0].members.filter(function (m) {
            return m.role === 'member';
          });
          if (!students.length) list.appendChild(el('p', 'small muted', 'No students yet.'));
          students.forEach(function (m) {
            var row = el('div', 'row'),
              g = given[m.id] || {},
              grade = document.createElement('input'),
              comment = document.createElement('input');
            grade.type = comment.type = 'text';
            grade.maxLength = 20;
            comment.maxLength = 300;
            grade.size = 6;
            grade.value = g.grade || '';
            comment.value = g.comment || '';
            grade.setAttribute('aria-label', 'Grade for ' + m.name);
            comment.setAttribute('aria-label', 'Comment for ' + m.name);
            comment.placeholder = 'Comment (optional)';
            grade.placeholder = 'Grade'; // the box had a label for a screen reader only: nothing on screen said what to type
            var rowMsg = el('span', 'small muted');
            rowMsg.setAttribute('role', 'status');
            row.appendChild(el('span', null, m.name));
            row.appendChild(grade);
            row.appendChild(comment);
            row.appendChild(
              btn('Save', function () {
                var v = grade.value.trim();
                (v
                  ? cloud.request(path('assignments/' + x.id + '/grades/' + m.id), {
                      method: 'PUT',
                      body: JSON.stringify({ grade: v, comment: comment.value }),
                    })
                  : cloud.request(path('assignments/' + x.id + '/grades/' + m.id), {
                      method: 'DELETE',
                    })
                )
                  .then(function () {
                    // said beside the row that was saved, not only under the whole list
                    rowMsg.textContent = v ? 'Saved' : 'Removed';
                    msg.textContent = v
                      ? 'Saved the grade for ' + m.name + '.'
                      : 'Removed the grade for ' + m.name + '.';
                  })
                  .catch(function (e) {
                    rowMsg.textContent = 'Not saved';
                    msg.textContent = e.message;
                  });
              })
            );
            row.appendChild(rowMsg);
            list.appendChild(row);
          });
          list.appendChild(msg);
        })
        .catch(function (e) {
          msg.textContent = e.message;
          list.appendChild(msg);
        });
    }
    box.append(toggle, list);
    return box;
  }
  function loadAssignments() {
    var rid = room.id;
    cloud
      .request(path('assignments'))
      .then(function (r) {
        if (!room || room.id !== rid) return;
        aBox.replaceChildren();
        if (!r.assignments.length)
          aBox.appendChild(el('p', 'small muted', 'Nothing assigned yet.'));
        if (isOwner && r.assignments.length)
          aBox.appendChild(
            btn('Download progress (CSV)', function () {
              // one request per assignment, then a file made in the browser; only students who chose to share are in it
              var statuses = {};
              Promise.all(
                r.assignments.map(function (a) {
                  return cloud.request(path('assignments/' + a.id + '/status')).then(function (s) {
                    statuses[a.id] = s;
                  });
                })
              ).then(function () {
                var link = document.createElement('a');
                link.href = URL.createObjectURL(
                  new Blob(['\ufeff' + window.IYUN_SHIUR.progressCsv(r.assignments, statuses)], {
                    type: 'text/csv',
                  })
                );
                link.download = 'iyun-class-progress.csv';
                document.body.appendChild(link);
                link.click();
                link.remove();
              });
            })
          );
        r.assignments.forEach(function (x) {
          var item = el('div', 'sr-item');
          item.appendChild(el('strong', null, x.ref + (x.ref_end ? ' to ' + x.ref_end : '')));
          if (x.due_at)
            item.appendChild(el('div', 'sr-meta', 'Due ' + when(x.due_at).replace(/,.*$/, '')));
          if (x.note) item.appendChild(el('div', null, x.note));
          if (isOwner) {
            var who = el('div', 'small');
            item.append(
              btn('See who shared', function () {
                cloud.request(path('assignments/' + x.id + '/status')).then(function (s) {
                  who.textContent = s.shared.length
                    ? s.shared
                        .map(function (m) {
                          return m.name + (m.done_at ? ' (done)' : ' (opened)');
                        })
                        .join(', ') +
                      ' · ' +
                      s.shared.length +
                      ' of ' +
                      s.members +
                      ' shared'
                    : 'Nobody has shared progress yet.';
                });
              }),
              btn('Delete', function () {
                if (!confirm('Delete this assignment?')) return;
                cloud
                  .request(path('assignments/' + x.id), { method: 'DELETE' })
                  .then(loadAssignments);
              }),
              who
            );
            // grades, where the site has them on: a grade and a short comment for each student, seen only by the teachers and that student
            if (cloud.grades && room.mode === 'class') item.appendChild(gradesPanel(x));
          } else {
            if (x.grade) {
              var mark = el(
                'div',
                'sr-meta',
                'Your grade: ' + x.grade.grade + (x.grade.comment ? ' · ' + x.grade.comment : '')
              );
              mark.setAttribute('data-grade', '');
              item.appendChild(mark);
            }
            var done = !!(x.mine && x.mine.done_at);
            item.appendChild(
              btn(
                done ? 'Undo: I have read this' : 'I have read this (tell the group owner)',
                function () {
                  cloud
                    .request(path('assignments/' + x.id + '/status'), {
                      method: 'POST',
                      body: JSON.stringify({ done: !done }),
                    })
                    .then(loadAssignments);
                }
              )
            );
          }
          aBox.appendChild(item);
        });
      })
      .catch(function () {});
  }

  function showRecap() {
    cloud.request(path('recap')).then(function (r) {
      var lines = ['Passages covered:'];
      r.passages.forEach(function (p) {
        lines.push('  ' + when(p.shared_at) + '  ' + p.ref);
      });
      if (!r.passages.length) lines.push('  (none shared yet)');
      lines.push('', 'Questions:');
      r.questions.forEach(function (x) {
        lines.push(
          '  ' +
            x.name +
            (x.ref ? ' (' + x.ref + ')' : '') +
            ': ' +
            x.body +
            (x.answered_at ? '  [answered]' : '')
        );
      });
      if (!r.questions.length) lines.push('  (none)');
      rBox.replaceChildren(el('pre', 'sr-recap', lines.join('\n')));
    });
  }

  window.addEventListener('iyun:roomselect', function (e) {
    room = e.detail.room;
    // the owner and a co-teacher have the teacher's tools, only the owner can rename or delete the class (cloud.js)
    isOwner = room.role === 'owner' || room.role === 'coteacher';
    paint();
    // a student who joins late learns where the teacher is
    cloud
      .request(path('state'))
      .then(function (s) {
        if (!s.current || s.owner) return;
        window.dispatchEvent(
          new CustomEvent('iyun:cloudlive', {
            detail: {
              roomId: room.id,
              ref: s.current.ref,
              segment: s.current.segment,
              url: s.current.url,
              from: 'The teacher',
            },
          })
        );
      })
      .catch(function () {});
  });
  window.addEventListener('iyun:cloudquestion', function (e) {
    if (room && e.detail && e.detail.roomId === room.id) loadQuestions();
  });
  window.addEventListener('iyun:cloudassignment', function (e) {
    if (room && e.detail && e.detail.roomId === room.id) loadAssignments();
  });
})();
