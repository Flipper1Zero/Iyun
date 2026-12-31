// a small dark toolbar over text selected in the book reader: copy it (hebrew, translation, both, each with its source), share it, add it to the sheet draft
(function () {
  'use strict';
  var B = window.IYUN_BOOK,
    lib = window.IYUN_LIB,
    root = document.getElementById('bookText');
  if (!B || !root) return;
  var bar = null,
    timer = null,
    mouseDown = false;
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () {
      t.classList.remove('show');
    }, 2400);
  }
  function close() {
    if (bar) bar.remove();
    bar = null;
  }
  // the words and lines the selection touches, read when the bar opens (a phone can clear the selection when the bar is tapped)
  function passage() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    var range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return null;
    var words = Array.prototype.filter.call(root.querySelectorAll('.word'), function (w) {
      return range.intersectsNode(w);
    });
    if (!words.length) return null;
    var first = Number(words[0].dataset.segment),
      last = Number(words[words.length - 1].dataset.segment);
    var he = words
      .map(function (w) {
        return w.textContent;
      })
      .join(' ');
    var en = [];
    for (var i = first; i <= last; i++) if (B.segments[i] && B.segments[i].en) en.push(B.segments[i].en);
    var complex = B.outline.some(function (o) {
      return o.pk;
    });
    var ref =
      B.displayName +
      ' ' +
      B.section +
      (B.segments.length
        ? (complex ? ', line ' : ':') + (first + 1) + (last > first ? '–' + (last + 1) : '')
        : '');
    var u = new URL(location.href);
    u.searchParams.set('name', B.displayName);
    u.searchParams.set('category', B.category);
    u.searchParams.set('ref', B.section);
    u.searchParams.set('seg', String(first + 1));
    var rec = B.rec || {},
      lic = [];
    if (rec.heV && lib) lic.push('Hebrew: ' + lib.licenseText(rec.heV));
    var heLicense = lic.join('');
    if (rec.enV && en.length && lib) lic.push('English: ' + lib.licenseText(rec.enV));
    return {
      ref: ref,
      he: he,
      en: en.join(' '),
      url: u.toString(),
      license: lic.join('. '),
      heLicense: heLicense,
      enLicense: lic.slice(heLicense ? 1 : 0).join(''),
      rect: range.getBoundingClientRect(),
    };
  }
  function quote(p, which) {
    var parts = [];
    if (which !== 'en') parts.push(p.he);
    if (which !== 'he' && p.en) parts.push(p.en);
    var tail = '— ' + p.ref + ' (' + p.url + ')';
    var license = which === 'he' ? p.heLicense : which === 'en' ? p.enLicense : p.license;
    if (license) tail += '\n' + license;
    return parts.join('\n') + '\n' + tail;
  }
  function copy(text, done) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      var good = false;
      try {
        good = document.execCommand('copy');
      } catch (e) {
        good = false;
      }
      ta.remove();
      toast(good ? done : 'Copy failed. Select the text and copy it by hand.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(function () {
        toast(done);
      }, fallback);
    else fallback();
  }
  function open(focusFirst) {
    close();
    var p = passage();
    if (!p || !(p.rect.width || p.rect.height)) return;
    bar = document.createElement('div');
    bar.className = 'quote-bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'What to do with the selected text');
    var buttons = [];
    function tool(label, fn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', function () {
        close();
        fn();
      });
      bar.appendChild(b);
      buttons.push(b);
    }
    tool('Copy selection', function () {
      copy(quote(p, 'he'), 'Copied the Hebrew with its source');
    });
    if (p.en) {
      tool('Copy translation', function () {
        copy(quote(p, 'en'), 'Copied the translation with its source');
      });
      tool('Copy both', function () {
        copy(quote(p, 'both'), 'Copied the Hebrew and the translation with their source');
      });
    }
    tool('Share', function () {
      if (navigator.share)
        navigator
          .share({ title: p.ref, text: quote(p, 'both'), url: p.url })
          .catch(function (err) {
            if (!err || err.name !== 'AbortError') copy(quote(p, 'both'), 'Copied with its source');
          });
      else copy(quote(p, 'both'), 'Copied with its source (this browser has no share sheet)');
    });
    tool('Add to sheet', function () {
      var sheet = window.IYUN_SHEET_DRAFT;
      if (!sheet) return toast('The sheet draft is not available on this page.');
      var r = sheet.addPassage({
        type: 'passage',
        ref: p.ref,
        he: p.he,
        en: p.en,
        url: 'book.html' + new URL(p.url).search,
        license: p.license,
      });
      toast(
        r.ok
          ? 'Added to your sheet draft (' + r.count + '). Open Notes or the sheet editor to arrange it.'
          : r.message || (r.error === 'duplicate'
            ? 'That passage is already in your sheet draft.'
            : r.error === 'full'
              ? 'The sheet draft is full. Open Notes to publish or clear it.'
              : r.error === 'damaged' ? 'The saved draft is damaged. Open Notes to recover it.' : 'Could not save the draft.')
      );
      window.getSelection().removeAllRanges();
    });
    if (window.IYUN_WORDS && window.IYUN_WORDS.picked(p.he))
      tool('Save word', function () {
        toast(window.IYUN_WORDS.savePicked(p.he, { url: 'book.html' + new URL(p.url).search, label: p.ref }));
        window.getSelection().removeAllRanges();
      });
    bar.addEventListener('keydown', function (e) {
      var i = buttons.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        close();
        return;
      }
      if (i < 0) return;
      var step = /^Arrow(Right|Down)$/.test(e.key) ? 1 : /^Arrow(Left|Up)$/.test(e.key) ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      buttons[(i + step + buttons.length) % buttons.length].focus();
    });
    document.body.appendChild(bar);
    var h = bar.offsetHeight || 46,
      w = bar.offsetWidth || 200;
    var top = p.rect.top - h - 8;
    if (top < 58) top = p.rect.bottom + 8;
    top = Math.min(top, window.innerHeight - h - 8);
    bar.style.top = Math.max(58, top) + 'px';
    bar.style.left =
      Math.max(8, Math.min(window.innerWidth - w - 8, p.rect.left + p.rect.width / 2 - w / 2)) + 'px';
    if (focusFirst) buttons[0].focus();
  }
  root.addEventListener('mousedown', function () {
    mouseDown = true;
    close();
  });
  document.addEventListener('mouseup', function () {
    mouseDown = false;
  });
  root.addEventListener('mouseup', function (e) {
    if (e.button !== 0) return;
    setTimeout(function () {
      open(false);
    }, 10);
  });
  // a touch selection (long press and handles) never fires mouseup here, so the bar opens once the selection stops changing
  document.addEventListener('selectionchange', function () {
    clearTimeout(timer);
    if (mouseDown) return;
    timer = setTimeout(function () {
      var sel = window.getSelection();
      if (!sel || sel.isCollapsed) close();
      else if (!bar || !bar.contains(document.activeElement)) open(false);
    }, 350);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
  });
  // ctrl/cmd + shift + q opens the bar from the keyboard for a keyboard selection (shift + arrows)
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'q') {
      e.preventDefault();
      open(true);
    }
  });
})();
