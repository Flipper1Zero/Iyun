// first sign-in welcome on the home page: shown once per account on this device, every question is optional and the whole thing can be skipped, nothing here is a permission, the learner can open any tool whatever they pick
(function () {
  'use strict';
  var W = window.IYUN_WELCOME;
  if (!W) return;
  var dlg = null,
    nextCard = null,
    userId = null;
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function close() {
    if (dlg) {
      if (dlg.open) dlg.close();
      dlg.remove();
      dlg = null;
    }
  }
  function field(legend) {
    var f = el('fieldset', 'wl-set');
    f.appendChild(el('legend', null, legend));
    return f;
  }
  function open(id) {
    close();
    userId = id;
    var rec = W.load(localStorage, id);
    dlg = document.createElement('dialog');
    dlg.className = 'welcome';
    dlg.setAttribute('aria-labelledby', 'wl-title');
    var form = el('form');
    form.method = 'dialog';
    var h = el('h2', null, 'Welcome to Iyun');
    h.id = 'wl-title';
    form.appendChild(h);
    form.appendChild(
      el(
        'p',
        null,
        'Iyun is a place to learn Torah. You can read anything without answering a question here. What you choose only decides which short tour is offered, and you can change it later.'
      )
    );
    var a = field('What brings you here? Choose any, or none.');
    W.INTENTS.forEach(function (it) {
      var l = el('label', 'wl-row'),
        c = el('input');
      c.type = 'checkbox';
      c.name = 'intent';
      c.value = it.id;
      c.checked = rec.intents.indexOf(it.id) >= 0;
      l.appendChild(c);
      l.appendChild(document.createTextNode(' ' + it.label));
      a.appendChild(l);
    });
    form.appendChild(a);
    var b = field('How long a tour would you like?');
    W.LENGTHS.forEach(function (it) {
      var l = el('label', 'wl-row'),
        r = el('input');
      r.type = 'radio';
      r.name = 'length';
      r.value = it.id;
      r.checked = rec.length === it.id;
      l.appendChild(r);
      l.appendChild(document.createTextNode(' ' + it.label));
      b.appendChild(l);
    });
    form.appendChild(b);
    var row = el('div', 'tour-row');
    var go = el('button', 'btn primary', 'Start the tour');
    go.type = 'button';
    go.addEventListener('click', function () {
      var intents = Array.prototype.map.call(
          form.querySelectorAll('input[name=intent]:checked'),
          function (x) {
            return x.value;
          }
        ),
        len = (form.querySelector('input[name=length]:checked') || {}).value;
      W.save(localStorage, userId, { intents: intents, length: len });
      close();
      if (window.IYUN_TOUR_PAGE) window.IYUN_TOUR_PAGE.start('home');
    });
    var skip = el('button', 'btn secondary', 'Skip, I will look around');
    skip.type = 'button';
    skip.addEventListener('click', function () {
      W.save(localStorage, userId, { intents: [], length: 'quick' });
      close();
    });
    row.appendChild(go);
    row.appendChild(skip);
    form.appendChild(row);
    dlg.appendChild(form);
    // Escape is the same as skipping, so the welcome never holds the page
    dlg.addEventListener('cancel', function (e) {
      e.preventDefault();
      skip.click();
    });
    document.body.appendChild(dlg);
    if (dlg.showModal) dlg.showModal();
    else dlg.setAttribute('open', '');
    go.focus();
  }
  // asked once the account state is known, a signed out visitor never sees it
  function maybeOpen(c) {
    if (!c || !c.user || !c.user.id) return false;
    if (W.load(localStorage, c.user.id).seen) return false;
    open(c.user.id);
    return true;
  }
  // after a chapter ends, offer the next one in the chosen length, with a way to say not now
  window.addEventListener('iyun:tour-finished', function (e) {
    if (!userId) return;
    var next = W.nextAfter(W.load(localStorage, userId).length, e.detail && e.detail.chapter);
    if (!next) return;
    if (nextCard) nextCard.remove();
    nextCard = el('div', 'tour-card wl-next');
    nextCard.setAttribute('role', 'status');
    nextCard.appendChild(el('p', 'tour-text', 'Next in your tour: the daf reader.'));
    var row = el('div', 'tour-row');
    var go = el('a', 'btn primary', 'Go to the reader');
    go.href = 'gemara.html?tour=' + encodeURIComponent(next);
    var no = el('button', 'btn secondary', 'Not now');
    no.type = 'button';
    no.addEventListener('click', function () {
      nextCard.remove();
      nextCard = null;
    });
    row.appendChild(go);
    row.appendChild(no);
    nextCard.appendChild(row);
    document.body.appendChild(nextCard);
  });
  window.IYUN_WELCOME_PAGE = { open: open, maybeOpen: maybeOpen };
  if (window.IYUN_CLOUD && window.IYUN_CLOUD.ready)
    window.IYUN_CLOUD.ready.then(
      function (c) {
        maybeOpen(c);
      },
      function () {}
    );
})();
