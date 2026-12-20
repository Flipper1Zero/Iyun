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
  function render() {
    var list = [];
    try {
      list = C.noteConflicts();
    } catch (e) {}
    host.textContent = '';
    host.hidden = !list.length;
    if (!list.length) return;
    host.appendChild(el('h2', null, 'Notes that need a decision'));
    host.appendChild(el('p', 'small', 'These notes were changed on two devices at the same time. Both versions are kept until you choose. Nothing is lost while you decide.'));
    list.forEach(function (c) {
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
          ta.rows = 6;
          ta.value = textOf(v);
          ta.setAttribute('aria-label', v.label + ' text');
          box.appendChild(ta);
        }
        var keep = el('button', 'btn secondary', v.deleted ? 'Delete the note' : 'Keep this version');
        keep.type = 'button';
        keep.addEventListener('click', function () {
          choose(v.deleted ? { deleted: true } : { value: v.value }, c, status);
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
        save.type = 'button';
        save.addEventListener('click', function () {
          var text = mix.value;
          if (!text.trim()) return say(status, 'Write something first, or choose Delete the note.', true);
          var base = live[0].value;
          choose({ value: typeof base === 'string' ? text : Object.assign({}, base, { text: text, updated: Date.now() }) }, c, status);
        });
        card.append(lab, mix, save);
      }
      card.appendChild(status);
      host.appendChild(card);
    });
  }
  function choose(choice, c, status) {
    say(status, 'Saving…');
    C.resolveNote(c.id, choice).then(
      function () {
        render();
      },
      function (e) {
        say(status, (e && e.message ? e.message : 'Could not save.') + ' Both versions are still kept.', true);
        if (e && e.stale) render();
      }
    );
  }
  window.addEventListener('iyun:notesconflicts', render);
  (C.ready || Promise.resolve()).then(render);
})();
