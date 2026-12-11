(function () {
  var C = window.IYUN_CLOUD;
  if (!C) return;
  C.ready.then(function (c) {
    if (!c.available || !c.user) return;
    ['exportBox', 'deleteBox'].forEach(function (id) {
      var e = document.getElementById(id);
      if (e) e.hidden = false;
    });
    var hint = document.getElementById('deleteHint');
    if (hint) hint.hidden = true;
    document.getElementById('deleteWho').textContent = 'Signed in as ' + c.user.name + '.';
    document.getElementById('deleteBtn').addEventListener('click', function () {
      var msg = document.getElementById('deleteMsg'),
        pw = document.getElementById('deletePw').value;
      if (!pw) {
        msg.textContent = 'Enter your password to confirm.';
        return;
      }
      if (!confirm('Permanently delete your account and all data stored on the server?')) return;
      c.request('account', { method: 'DELETE', body: JSON.stringify({ password: pw }) })
        .then(function () {
          Object.keys(localStorage)
            .filter(function (k) {
              return k.indexOf('iyun.') === 0;
            })
            .forEach(function (k) {
              localStorage.removeItem(k);
            });
          msg.textContent = 'Your account and server data were deleted.';
          setTimeout(function () {
            location.href = 'index.html';
          }, 1400);
        })
        .catch(function (e) {
          msg.textContent = e.message;
        });
    });
  });
})();
