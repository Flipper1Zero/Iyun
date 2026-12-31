// the study backup on the notes page: downloads the work that only this browser has and brings it back, the rules are in backup.js, the tools' own files are loaded only when a button is pressed
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var save = $('backupSave'), pick = $('backupFile'), msg = $('backupMsg'), out = $('backupReport');
  if (!save) return;
  // global name, then the file that sets it
  var NEED = {
    sets: ['IYUN_SETS', 'study-sets.js'], lesson: ['IYUN_LESSON', 'lesson.js'], worksheet: ['IYUN_WORKSHEET', 'worksheet.js'],
    chiddush: ['IYUN_CHIDDUSH', 'chiddush.js'], journal: ['IYUN_JOURNAL', 'journal.js'], plans: ['IYUN_PLANS', 'plans.js'],
    bechina: ['IYUN_BECHINA', 'bechina.js'], selftest: ['IYUN_SELFTEST', 'selftest.js'], board: ['IYUN_BOARD', 'board.js'],
    flowchart: ['IYUN_FLOWCHART', 'flowchart.js'],
  };
  var loading = {};
  function script(src) {
    return (loading[src] = loading[src] || new Promise(function (ok, bad) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = function () {
        delete loading[src];
        s.remove();
        bad(new Error('Part of the page could not load. Check your connection and try again.'));
      };
      document.head.appendChild(s);
    }));
  }
  function modules() {
    var names = Object.keys(NEED);
    return Promise.all(names.map(function (n) { return window[NEED[n][0]] || script(NEED[n][1]); })).then(function () {
      var m = { words: window.IYUN_WORDS };
      names.forEach(function (n) { m[n] = window[NEED[n][0]]; });
      return m;
    });
  }
  function busy(on) {
    save.disabled = pick.disabled = on;
  }
  function show(text, lines) {
    msg.textContent = text;
    out.textContent = '';
    (lines || []).forEach(function (l) {
      var li = document.createElement('li');
      li.textContent = l;
      out.appendChild(li);
    });
    out.hidden = !out.childNodes.length;
  }
  function run(work) {
    busy(true);
    show('Working…');
    modules().then(work).catch(function (e) { show(e.message || 'That did not work.'); }).then(function () { busy(false); });
  }

  save.addEventListener('click', function () {
    run(function (m) {
      var b = window.IYUN_BACKUP.make(localStorage, m, Date.now());
      var lost = b.unreadable.map(function (n) { return n + ': the saved data is damaged and is not in the file.'; });
      if (!b.saved.length) return show('There is nothing to back up in this browser yet.', lost);
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(b.file)], { type: 'application/json' }));
      a.download = 'iyun-study-backup-' + b.file.created.slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 500);
      show('The backup file is ready. It holds:', b.saved.map(function (s) { return s.name + ': ' + s.n; }).concat(lost));
    });
  });

  function line(r) {
    if (r.blocked) return r.name + ': the data here is damaged, so nothing was changed.';
    var parts = [];
    if (r.added) parts.push(r.added + ' added');
    if (r.same) parts.push(r.same + ' already here');
    if (r.kept) parts.push(r.kept + ' differ from the file, the copy here was kept');
    if (r.full) parts.push(r.full + ' did not fit, the list is full');
    if (r.bad) parts.push(r.bad + ' could not be read');
    return parts.length ? r.name + ': ' + parts.join(', ') + '.' : '';
  }
  pick.addEventListener('change', function () {
    var file = pick.files[0];
    if (!file) return;
    run(function (m) {
      if (file.size > window.IYUN_BACKUP.MAX_BYTES) throw new Error('That file is too large to be a study backup.');
      return file.text().then(function (text) {
        var report = window.IYUN_BACKUP.restore(localStorage, m, window.IYUN_BACKUP.parse(text)),
          added = report.reduce(function (n, r) { return n + r.added; }, 0),
          left = report.some(function (r) { return r.kept || r.full || r.bad || r.blocked; });
        show(added ? 'Restored. Pages that were already open show it after a reload.' : left ? 'Nothing was added.' : 'Nothing new was in that file.', report.map(line).filter(Boolean));
        if (added) window.dispatchEvent(new CustomEvent('iyun:words'));
      });
    });
    // clearing the value lets the same file be picked again
    setTimeout(function () { pick.value = ''; }, 0);
  });
})();
