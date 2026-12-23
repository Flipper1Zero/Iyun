// the account page: who you are, your role, name and password, and links to your data
(function () {
  var C = window.IYUN_CLOUD;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var NAME_KEY = 'iyun-ui-user';
  // the role is kept as json so it syncs like the other settings; an older plain value still reads
  function readRole() {
    try {
      var raw = localStorage.getItem('iyun.profile.role') || '';
      try {
        return String(JSON.parse(raw) || '');
      } catch (e) {
        return raw;
      }
    } catch (e) {
      return '';
    }
  }
  function say(id, text, bad) {
    var e = $(id);
    if (!e) return;
    e.textContent = text;
    e.classList.toggle('is-bad', !!bad);
  }
  function answered() {
    $('acctWait').hidden = true;
  }
  if (!C) {
    answered();
    $('acctSignedOut').hidden = false;
    return;
  }
  C.ready.then(function (c) {
    answered();
    if (!c || !c.available || !c.user) {
      $('acctSignedOut').hidden = false;
      return;
    }
    $('acctSignedIn').hidden = false;
    // notes two devices changed at once wait for a decision on the notes page, the count shows here too
    function noteCount() {
      var n = 0;
      try {
        n = c.noteConflicts().length + c.itemClashes().length;
      } catch (x) {}
      $('acctNotesCard').hidden = !n;
      $('acctNotesMsg').textContent = n + (n === 1 ? ' note or mark was' : ' notes or marks were') + ' changed on two devices at the same time. Both versions are kept until you choose.';
    }
    noteCount();
    window.addEventListener('iyun:notesconflicts', noteCount);
    // a saved item the server refused for good stays on this device and is listed here, the rest of the account still syncs
    function syncProblems(keys) {
      var list = keys || c.syncProblems || [];
      $('acctSyncCard').hidden = !list.length;
      say(
        'acctSyncMsg',
        list.length
          ? list.length +
              (list.length === 1 ? ' item is' : ' items are') +
              ' too large or not accepted, so ' +
              (list.length === 1 ? 'it is' : 'they are') +
              ' kept only on this device. Everything else is saved. Shorten or remove it to sync again.'
          : '',
        list.length > 0
      );
    }
    window.addEventListener('iyun:syncproblems', function (e) {
      syncProblems(e.detail && e.detail.keys);
    });
    syncProblems();
    $('acctName').value = c.user.name || '';
    $('acctEmail').textContent = c.user.email || '';

    $('acctNameForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = $('acctName').value.trim();
      if (!name) return say('acctNameMsg', 'Enter a name.', true);
      say('acctNameMsg', 'Saving…');
      c.request('account', { method: 'PATCH', body: JSON.stringify({ name: name }) })
        .then(function (r) {
          c.user.name = r.user.name;
          try {
            localStorage.setItem(NAME_KEY, r.user.name);
          } catch (x) {}
          var btn = $('signIn');
          if (btn) btn.textContent = r.user.name;
          say('acctNameMsg', 'Saved.');
        })
        .catch(function (x) {
          say('acctNameMsg', x.message || 'Could not save.', true);
        });
    });

    var role = 'learner';
    try {
      role = readRole() || 'learner';
    } catch (x) {}
    var radios = document.querySelectorAll('input[name=acctRole]');
    radios.forEach(function (r) {
      r.checked = r.value === role;
      r.addEventListener('change', function () {
        try {
          localStorage.setItem('iyun.profile.role', JSON.stringify(r.value));
        } catch (x) {}
        say('acctRoleMsg', 'Saved.');
      });
    });

    $('acctPwForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var old = $('acctPwOld').value,
        next = $('acctPwNew').value;
      if (!old) return say('acctPwMsg', 'Enter your current password.', true);
      if (next.length < 8) return say('acctPwMsg', 'The new password needs at least eight characters.', true);
      say('acctPwMsg', 'Saving…');
      c.request('account/password', { method: 'POST', body: JSON.stringify({ password: old, newPassword: next }) })
        .then(function () {
          $('acctPwOld').value = '';
          $('acctPwNew').value = '';
          say('acctPwMsg', 'Password changed.');
        })
        .catch(function (x) {
          say('acctPwMsg', x.message || 'Could not change the password.', true);
        });
    });

    $('acctAppearance').addEventListener('click', function () {
      if (window.IYUN_SHELL) window.IYUN_SHELL.openSettings();
    });
    $('acctSignOut').addEventListener('click', function () {
      c.signOut();
    });
  });
})();
