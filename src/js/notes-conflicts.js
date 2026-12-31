// the screen that settles notes two devices changed at once: every version is shown side by side, the reader keeps one, writes a combined note, or (when one side deleted the note) keeps or drops it, nothing on this device or in the account is replaced until the account has saved the choice, text only ever goes in with textContent / .value
(function () {
  'use strict';
  var C = window.IYUN_CLOUD,
    host = document.getElementById('noteConflicts');
  if (!C || !host) return;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  // a readable name for a note id: daf:<id>, pn:<uuid> or bk:<storage key>
  function title(c, versions) {
    if (c.id.indexOf('daf:') === 0) {
      var d = c.id.slice(4),
        i = d.indexOf(':');
      return 'Daf note, ' + (i < 0 ? 'Berakhot ' + d : d.slice(0, i).replace(/-[0-9a-f]{6}$/, '').replace(/-/g, ' ') + ' ' + d.slice(i + 1));
    }
    if (c.id.indexOf('bk:') === 0) {
      var m = /^iyun\.book\.(.+)\.([^.]+)\.(notes|writer)$/.exec(c.id.slice(3));
      return m ? (m[3] === 'writer' ? 'Draft, ' : 'Note, ') + m[1] + ' ' + m[2] : 'Book note';
    }
    var any = versions.filter(function (v) { return v.value && v.value.quote; })[0];
    return 'Phrase note' + (any ? ': “' + String(any.value.quote).slice(0, 60) + '”' : '');
  }
  function textOf(v) {
    return v.deleted ? '' : typeof v.value === 'string' ? v.value : (v.value && v.value.text) || '';
  }
  function say(node, msg, bad) {
    node.textContent = msg;
    node.classList.toggle('is-bad', !!bad);
  }
  // what a mark, highlight or other small item is, in words
  var KINDS = {
    'iyun.daf.highlights.v1': 'Highlight', 'iyun.daf.marks.v4': 'Mark', 'iyun.daf.punctuation.v1': 'Punctuation', 'iyun.marks.v1': 'Mark', 'iyun.notes.organize.v1': 'Folder and tags',
    'iyun.sheet.title': 'Sheet draft title', 'iyun.write.doc': 'Sheet in the writing page',
  };
  var BOOK_KINDS = { marks: 'Mark', punctuation: 'Punctuation', chavruta: 'Chavruta draft' };
  function clashTitle(c) {
    var b = /^iyun\.book\.(.+)\.([^.]+)\.([a-z]+)$/.exec(c.key);
    if (b) return (BOOK_KINDS[b[3]] || 'Saved item') + ', ' + b[1] + ' ' + b[2] + (c.id ? ', line ' + (Number(c.id.split(':')[0]) + 1) + ' word ' + (Number(c.id.split(':')[1]) + 1) : '');
    var where = c.id.split('\n');
    if (/^iyun\.daf\./.test(c.key)) return (KINDS[c.key] || 'Saved item') + ', ' + title({ id: 'daf:' + where[0] }, []).replace('Daf note, ', '') + (where[1] ? ', word ' + (Number(where[1].slice(1)) + 1) : '');
    return (KINDS[c.key] || 'Saved item') + (c.id ? ', ' + c.id.replace(/^iyun\.(book|daf)\./, '').replace(/[\n#]/g, ' ') : '');
  }
  function clashText(v) {
    if (typeof v === 'string') return v;
    if (v && typeof v === 'object' && Array.isArray(v.blocks)) return [v.title].concat(v.blocks.map(function (b) { return b && (b.text || b.ref || b.he || ''); })).filter(Boolean).join('\n');
    if (v && typeof v === 'object' && Array.isArray(v.tags)) return [v.folder].concat(v.tags).filter(Boolean).join(', ') || '(none)';
    return v == null ? '(cleared)' : JSON.stringify(v);
  }
  function renderClashes(list) {
    if (!list.length) return;
    host.appendChild(el('h2', null, 'Changed on two devices'));
    host.appendChild(el('p', 'small', 'These were changed in different ways on two devices. One version is in use and the other is kept here until you choose.'));
    list.forEach(function (c) {
      var card = el('section', 'acct-card nc-clash'),
        status = el('p', 'small'),
        row = el('div', 'nc-versions');
      status.setAttribute('role', 'status');
      card.appendChild(el('h3', null, clashTitle(c)));
      function version(label, gone, value, button, use) {
        var box = el('div', 'nc-version');
        box.appendChild(el('h4', null, label));
        var text = gone ? 'Removed.' : clashText(value),
          show = el(text.length > 60 || text.indexOf('\n') >= 0 ? 'textarea' : 'p', null, text);
        if (show.tagName === 'TEXTAREA') {
          show.readOnly = true;
          show.rows = 6;
          show.setAttribute('aria-label', label);
        } else show.dir = 'auto';
        box.appendChild(show);
        var b = el('button', 'btn secondary', button);
        b.type = 'button';
        b.addEventListener('click', function () {
          C.settleClash(c, use).then(render, function (e) {
            say(status, (e && e.message) || 'Could not save.', true);
          });
        });
        box.appendChild(b);
        row.appendChild(box);
      }
      version('In use', false, c.kept, 'Keep this one', false);
      version('The other version', !('other' in c), c.other, 'other' in c ? 'Use this one instead' : 'Remove it', true);
      card.append(row, status);
      host.appendChild(card);
    });
  }
  var renderedUser;
  function render() {
    var drafts = new Map();
    if (C.user && C.user === renderedUser) {
      host.querySelectorAll('textarea[data-edited]').forEach(function (field) {
        drafts.set(field.dataset.edited, field.value);
      });
    }
    renderedUser = C.user;
    var list = [],
      clashes = [];
    try {
      list = C.noteConflicts();
    } catch (e) {}
    try {
      clashes = C.itemClashes();
    } catch (e) {}
    host.textContent = '';
    host.hidden = !list.length && !clashes.length;
    renderNoteConflicts(list, drafts);
    renderClashes(clashes);
  }
  function renderNoteConflicts(list, drafts) {
    if (!list.length) return;
    host.appendChild(el('h2', null, 'Notes that need a decision'));
    host.appendChild(el('p', 'small', 'These notes were changed on two devices at the same time. Both versions are kept until you choose. Nothing is lost while you decide.'));
    list.forEach(function (c) {
      var account = C.user;
      var card = el('section', 'acct-card'),
        status = el('p', 'small');
      status.setAttribute('role', 'status');
      card.appendChild(el('h3', null, title(c, c.versions)));
      var row = el('div', 'nc-versions');
      c.versions.forEach(function (v, i) {
        var box = el('div', 'nc-version');
        box.appendChild(el('h4', null, v.label + (v.at ? ' · ' + new Date(v.at).toLocaleString() : '')));
        if (v.deleted) box.appendChild(el('p', null, 'This note was deleted here.'));
        else {
          var ta = el('textarea');
          ta.readOnly = true;
          ta.dir = 'auto';
          ta.rows = 6;
          ta.value = textOf(v);
          ta.setAttribute('aria-label', v.label + ' text');
          box.appendChild(ta);
        }
        var keep = el('button', 'btn secondary', v.deleted ? 'Delete the note' : 'Keep this version');
        keep.type = 'button';
        keep.addEventListener('click', function () {
          choose(v.deleted ? { deleted: true } : { value: v.value }, c, status, account);
        });
        box.appendChild(keep);
        row.appendChild(box);
      });
      card.appendChild(row);
      var live = c.versions.filter(function (v) { return !v.deleted; });
      if (live.length) {
        var lab = el('label', null, 'Or combine them yourself'),
          mix = el('textarea');
        mix.rows = 6;
        mix.id = 'ncmix-' + c.id.replace(/[^a-z0-9]/gi, '-');
        lab.setAttribute('for', mix.id);
        mix.value = live
          .map(function (v) { return textOf(v); })
          .filter(function (t, i, a) { return t && a.indexOf(t) === i; })
          .join('\n\n— other version —\n');
        var save = el('button', 'btn', 'Save the combined note');
        mix.dir = 'auto';
        mix.oninput = function () { mix.dataset.edited = c.id; };
        if (drafts.has(c.id)) {
          mix.value = drafts.get(c.id);
          mix.oninput();
          say(status, 'Your unsaved draft is below. Compare it with the latest versions before saving.', true);
        }
        save.type = 'button';
        save.addEventListener('click', function () {
          var text = mix.value;
          if (!text.trim()) return say(status, 'Write something first, or choose Delete the note.', true);
          var base = live[0].value;
          choose({ value: typeof base === 'string' ? text : Object.assign({}, base, { text: text, updated: Date.now() }) }, c, status, account);
        });
        card.append(lab, mix, save);
      }
      card.appendChild(status);
      host.appendChild(card);
    });
  }
  function choose(choice, c, status, account) {
    if (!account || C.user !== account) return render();
    choice.shown = { rev: c.rev, local: c.versions[0].value };
    say(status, 'Saving…');
    C.resolveNote(c.id, choice).then(
      function () {
        render();
      },
      function (e) {
        if (e && e.stale) {
          render();
          if (C.user === account && !host.hidden) {
            var warning = el('p', 'small is-bad', e.message);
            warning.setAttribute('role', 'alert');
            host.prepend(warning);
          }
        } else say(status, (e && e.message) || 'Could not save. Check the connection and try again.', true);
      }
    );
  }
  window.addEventListener('iyun:notesconflicts', render);
  (C.ready || Promise.resolve()).then(render);
})();
