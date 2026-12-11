// Media: attach web links (a shiur, a video, an article) to a passage and keep them organised.
// Links open in a new tab; nothing from another site is loaded into the page, so adding a link
// does not tell that site who is reading. Only http(s) addresses without a password are accepted.
//
// IYUN_MEDIA.mount(root, { get(), set(items), current(), label(i), goTo(i) })
//   get / set  this text's attachments: [{ id, title, url, segment }]
(function () {
  'use strict';
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function uid() {
    return window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  // Returns a clean URL object, or an Error saying what is wrong in words a person can act on.
  function check(raw) {
    var text = String(raw || '').trim();
    if (!text) return new Error('Paste a link first.');
    var url;
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text);
    } catch (e) {
      return new Error('That is not a web address. Try one like https://example.org/shiur.');
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return new Error('Only http and https links can be attached.');
    if (url.username || url.password) return new Error('Links with a username or password are not accepted.');
    if (!url.hostname.includes('.') && url.hostname !== 'localhost') return new Error('That address has no site name.');
    return url;
  }
  var KINDS = [
    [/\.(mp3|m4a|wav|ogg|aac)(\?|#|$)/i, 'Audio'],
    [/\.(mp4|webm|mov)(\?|#|$)/i, 'Video'],
    [/\.pdf(\?|#|$)/i, 'PDF'],
    [/(youtube\.com|youtu\.be|vimeo\.com)/i, 'Video'],
    [/(soundcloud\.com|podcasts\.|spotify\.com)/i, 'Audio'],
  ];
  function kindOf(href) {
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0].test(href)) return KINDS[i][1];
    return 'Link';
  }

  window.IYUN_MEDIA = {
    check: check,
    mount: function (root, host) {
      var section = el('section', 'media-tool');
      root.append(section);
      section.append(el('p', null, 'Attach a recording, video or article to the passage you are on. Links open in a new tab and stay in this browser.'));
      var where = el('p', 'ws-clip');
      where.dir = 'auto';
      var title = el('input', 'ws-field');
      title.type = 'text';
      title.maxLength = 120;
      title.placeholder = 'Title (optional)';
      var url = el('input', 'ws-field');
      url.type = 'text';
      url.inputMode = 'url';
      url.placeholder = 'https://…';
      url.setAttribute('aria-label', 'Link');
      var l1 = el('label', 'ws-label', 'Title');
      l1.append(title);
      var l2 = el('label', 'ws-label', 'Link');
      l2.append(url);
      var add = el('button', 'ws-btn primary', 'Attach link');
      add.type = 'button';
      var status = el('p', 'ws-status');
      status.setAttribute('role', 'status');
      var filterRow = el('div', 'ws-toolbar');
      var only = el('input');
      only.type = 'checkbox';
      only.checked = false;
      var onlyLabel = el('label', 'sync-follow');
      onlyLabel.append(only, document.createTextNode(' Only this passage'));
      filterRow.append(onlyLabel);
      var list = el('div', 'media-list');
      section.append(where, l1, l2, add, status, el('h3', null, 'Attachments'), filterRow, list);

      // Attachments are read fresh from storage each time, so two reads give equal but not identical objects.
      function same(a, b) {
        return a.url === b.url && a.segment === b.segment && (a.title || '') === (b.title || '');
      }
      function items() {
        var all = host.get();
        return (Array.isArray(all) ? all : []).filter(function (x) {
          return x && typeof x.url === 'string' && /^https?:\/\//i.test(x.url);
        });
      }
      function refreshWhere() {
        var i = host.current();
        where.textContent = Number.isSafeInteger(i) && i >= 0 ? host.label(i) : '';
      }
      function show() {
        refreshWhere();
        var here = host.current();
        var shown = items().filter(function (x) {
          return !only.checked || x.segment === here;
        });
        list.replaceChildren();
        if (!shown.length) list.append(el('p', 'ws-mini', only.checked ? 'Nothing attached to this passage yet.' : 'No attachments yet.'));
        shown.forEach(function (m) {
          var row = el('div', 'ws-row');
          var info = el('div');
          var link = el('a', null, (m.title || new URL(m.url).hostname) + ' ↗');
          link.href = m.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer nofollow';
          var meta = el('small', null, kindOf(m.url) + ' · ' + new URL(m.url).hostname + (Number.isSafeInteger(m.segment) ? ' · passage ' + (m.segment + 1) : ''));
          info.append(link, meta);
          var acts = el('div', 'ws-toolbar');
          if (Number.isSafeInteger(m.segment)) {
            var go = el('button', 'ws-btn', 'Go to passage');
            go.type = 'button';
            go.onclick = function () {
              host.goTo(m.segment);
            };
            acts.append(go);
          }
          var edit = el('button', 'ws-btn', 'Rename');
          edit.type = 'button';
          edit.onclick = function () {
            var name = window.prompt('Title for this link', m.title || '');
            if (name == null) return;
            host.set(
              items().map(function (x) {
                return same(x, m) ? Object.assign({}, x, { title: name.trim().slice(0, 120) }) : x;
              })
            );
            show();
          };
          var rm = el('button', 'ws-btn', 'Remove');
          rm.type = 'button';
          rm.onclick = function () {
            host.set(
              items().filter(function (x) {
                return !same(x, m);
              })
            );
            status.textContent = 'Link removed.';
            show();
          };
          acts.append(edit, rm);
          row.append(info, acts);
          list.append(row);
        });
      }
      add.onclick = function () {
        var result = check(url.value);
        if (result instanceof Error) {
          status.textContent = result.message;
          url.setAttribute('aria-invalid', 'true');
          return;
        }
        url.removeAttribute('aria-invalid');
        var i = host.current();
        var existing = items();
        if (
          existing.some(function (x) {
            return x.url === result.href && x.segment === i;
          })
        ) {
          status.textContent = 'That link is already attached to this passage.';
          return;
        }
        existing.push({ id: uid(), title: title.value.trim().slice(0, 120), url: result.href, segment: Number.isSafeInteger(i) ? i : null });
        host.set(existing);
        title.value = '';
        url.value = '';
        status.textContent = 'Link attached.';
        show();
      };
      only.onchange = show;
      show();
      return { refresh: show };
    },
  };
})();
