// the contact form on contact.html and privacy.html, messages go to /api/contact where only the admin key can read them
(function () {
  var form = document.getElementById('contactForm');
  if (!form) return;
  var status = document.getElementById('contactStatus');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = document.getElementById('contactMsg').value.trim();
    if (msg.length < 10) {
      status.textContent = 'Please write a few words about what you need.';
      return;
    }
    var btn = document.getElementById('contactSend');
    btn.disabled = true;
    status.textContent = 'Sending…';
    fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        kind: document.getElementById('contactKind').value,
        message: msg,
        replyTo: document.getElementById('contactReply').value,
      }),
    })
      .then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok) throw new Error(j.error || 'Could not send. Try again later.');
        });
      })
      .then(function () {
        form.reset();
        status.textContent = 'Sent. Thank you.';
      })
      .catch(function (err) {
        status.textContent = err.message || 'Could not send. Try again later.';
      })
      .then(function () {
        btn.disabled = false;
      });
  });
})();
