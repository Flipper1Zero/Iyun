// reader extras for book.html: the commentary panel, find in text, cite and share a verse, print, keyboard shortcuts and the source-sheet draft, reads book.js through window.IYUN_BOOK and the library index, adds no network calls of its own
(function () {
  'use strict';
  var B = window.IYUN_BOOK,
    lib = window.IYUN_LIB;
  if (!B || !lib) return;
  var $ = function (id) {
    return document.getElementById(id);
  };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var T = window.IYUN_SEARCH_TEXT;

  // toast: a polite live region that announces short messages
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('show');
    }, 2200);
  }

  // cite and share: copy a reference with the verse text, or hand the link to the web share api
  function citeLabel() {
    var seg = B.active + 1,
      complex = B.outline.some(function (o) {
        return o.pk;
      });
    return (
      B.displayName + ' ' + B.section + (B.segments.length ? (complex ? ', line ' : ':') + seg : '')
    );
  }
  function verseUrl() {
    var u = new URL(location.href);
    u.searchParams.set('name', B.displayName);
    u.searchParams.set('category', B.category);
    u.searchParams.set('ref', B.section);
    u.searchParams.set('seg', String(B.active + 1));
    return u.toString();
  }
  function citeText() {
    var s = B.segments[B.active] || {},
      parts = [citeLabel()];
    if (s.he) parts.push(s.he);
    if (s.en) parts.push(s.en);
    parts.push(verseUrl());
    var rec = B.rec || {};
    if (s.he && rec.heV) parts.push('Hebrew: ' + lib.licenseText(rec.heV));
    if (s.en && rec.enV) parts.push('English: ' + lib.licenseText(rec.enV));
    return parts.join('\n');
  }
  // uses the async clipboard api when it exists, execCommand covers older browsers and insecure contexts
  function copy(text, okMsg) {
    function fallback() {
      var ta = el('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        toast(okMsg);
      } catch (e) {
        toast('Copy failed. Select the text and copy it manually.');
      }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(function () {
        toast(okMsg);
      }, fallback);
    else fallback();
  }
  // the button itself says what happened for two seconds, so the answer is where the eyes already are (the toast sits at the bottom of the screen)
  function flash(btn, text) {
    var label = btn.querySelector('[data-i18n]') || btn.lastElementChild;
    if (!label) return;
    if (!btn._was) btn._was = label.textContent;
    label.textContent = text;
    btn.classList.add('done');
    clearTimeout(btn._t);
    btn._t = setTimeout(function () {
      label.textContent = btn._was;
      btn._was = null;
      btn.classList.remove('done');
    }, 2000);
  }
  if ($('citeBtn'))
    $('citeBtn').addEventListener('click', function () {
      copy(citeText(), 'Copied: ' + citeLabel());
      flash($('citeBtn'), 'Copied');
    });
  if ($('shareBtn'))
    $('shareBtn').addEventListener('click', function () {
      var data = {
        title: citeLabel(),
        text: citeText(),
        url: verseUrl(),
      };
      if (navigator.share)
        navigator.share(data).catch(function () {
          /* user cancelled */
        });
      else {
        // no share sheet here, so copy the same text the share sheet would get (words, link and edition credit), not just the bare link
        copy(citeText(), 'Copied with its source');
        flash($('shareBtn'), 'Copied');
      }
    });
  if ($('printBtn'))
    $('printBtn').addEventListener('click', function () {
      window.print();
    });

  // find in text: marks matching lines and words, then steps through the matching lines
  var found = [],
    foundPos = -1;
  function clearFind() {
    document.querySelectorAll('.verse.found-verse').forEach(function (v) {
      v.classList.remove('found-verse');
    });
    document.querySelectorAll('.word.hit').forEach(function (w) {
      w.classList.remove('hit');
    });
    found = [];
    foundPos = -1;
    if ($('findCount')) $('findCount').textContent = '';
  }
  function runFind() {
    clearFind();
    var q = T.plain($('findInput').value);
    if (!q) return;
    B.segments.forEach(function (s, i) {
      if (T.plain(s.he).indexOf(q) >= 0 || T.plain(s.en).indexOf(q) >= 0) found.push(i);
    });
    found.forEach(function (i) {
      var row = document.querySelector('.verse[data-segment="' + i + '"]');
      if (row) row.classList.add('found-verse');
    });
    var rows = {};
    B.words().forEach(function (w) {
      (rows[w.dataset.segment] = rows[w.dataset.segment] || []).push(w);
    });
    found.forEach(function (i) {
      var row = rows[i] || [];
      T.hits(row.map(function (w) { return w.textContent; }), q).forEach(function (n) { row[n].classList.add('hit'); });
    });
    $('findCount').textContent = found.length
      ? found.length + (found.length === 1 ? ' line' : ' lines')
      : 'No matches in this section';
    if (found.length) stepFind(1);
  }
  function stepFind(dir) {
    if (!found.length) return;
    foundPos = (foundPos + dir + found.length) % found.length;
    B.goSegment(found[foundPos]);
    $('findCount').textContent = foundPos + 1 + ' / ' + found.length + ' lines';
  }
  var findOpener = null,
    commentOpener = null;
  function openFind() {
    var bar = $('findBar');
    if (!bar) return;
    if (bar.hidden) findOpener = document.activeElement;
    bar.hidden = false;
    $('findInput').focus();
    $('findInput').select();
  }
  function closeFind() {
    var bar = $('findBar');
    if (!bar) return;
    var wasOpen = !bar.hidden;
    bar.hidden = true;
    if (wasOpen && window.IYUN_SHELL) window.IYUN_SHELL.focusBack(bar, findOpener, $('findToggle'));
    clearFind();
    $('findInput').value = '';
  }
  if ($('findToggle'))
    $('findToggle').addEventListener('click', function () {
      $('findBar').hidden ? openFind() : closeFind();
    });
  if ($('findInput')) {
    $('findInput').addEventListener('input', runFind);
    $('findInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        stepFind(e.shiftKey ? -1 : 1);
      }
      if (e.key === 'Escape') closeFind();
    });
    $('findNext').addEventListener('click', function () {
      stepFind(1);
    });
    $('findPrev').addEventListener('click', function () {
      stepFind(-1);
    });
    $('findClose').addEventListener('click', closeFind);
  }
  // re-run the search after the section changes, but only while the find bar is open
  window.addEventListener('iyun:book-loaded', function () {
    if ($('findBar') && !$('findBar').hidden) runFind();
  });

  // commentary panel, the commentator the reader picked is remembered in this browser
  var chosen = null;
  try {
    chosen = localStorage.getItem('iyun.book.commentator');
  } catch (e) {
    /* storage unavailable */
  }
  var asked = false;
  function commentatorName(title) {
    return title.replace(/ on .*$/, '');
  }
  var PRIORITY = [
    'Rashi',
    'Ramban',
    'Ibn Ezra',
    'Sforno',
    'Rashbam',
    'Radak',
    'Or HaChaim',
    'Kli Yakar',
    'Bartenura',
    'Ikar Tosafot Yom Tov',
    'Tosafot Yom Tov',
    'Rambam',
  ];
  function rank(t) {
    var i = PRIORITY.indexOf(commentatorName(t));
    return i < 0 ? 99 : i;
  }
  function refreshCommentators() {
    var list = lib
        .commentaries(B.canonical)
        .slice()
        .sort(function (a, b) {
          return rank(a) - rank(b) || a.localeCompare(b);
        }),
      sel = $('commentSelect'),
      btn = $('commentToggle');
    if (!sel || !btn) return;
    btn.hidden = !list.length;
    sel.replaceChildren();
    list.forEach(function (t) {
      var o = el('option', null, commentatorName(t));
      o.value = t;
      sel.appendChild(o);
    });
    var keep =
      list.filter(function (t) {
        return commentatorName(t) === chosen;
      })[0] || list[0];
    if (keep) sel.value = keep;
    if (!list.length) closeComments();
    // a link can ask for a commentary to be open (the daily learning parsha card asks for rashi)
    var want = new URLSearchParams(location.search).get('com');
    if (want && !asked) {
      var found = list.filter(function (t) {
        return commentatorName(t) === want;
      })[0];
      if (found) {
        asked = true;
        sel.value = found;
        openComments();
      }
    }
  }
  // paired by lib.pair, so a comment without english does not take the english of the next one
  function appendCommentItems(body, pairs, rec) {
    pairs.forEach(function (p) {
      var box = el('div', 'comment-item'),
        drawnHe = lib.drawing(rec, 'he', p.he),
        drawnEn = lib.drawing(rec, 'en', p.en);
      if (p.he) {
        var hh = el('div', 'comment-he', p.he);
        hh.lang = 'he';
        hh.dir = 'rtl';
        box.appendChild(hh);
      }
      if (drawnHe) box.appendChild(drawnHe);
      if (p.en) box.appendChild(el('div', 'comment-en', p.en));
      if (drawnEn) box.appendChild(drawnEn);
      body.appendChild(box);
    });
  }
  // credit line for the hebrew and english editions, the non-commercial note is shown for nc licenses
  function creditText(rec) {
    return (
      'Hebrew: ' +
      lib.licenseText(rec.heV, 'edition not stated') +
      (rec.enV
        ? '. English: ' +
          lib.licenseText(rec.enV) +
          (rec.enV.nc ? ' (non-commercial use only)' : '')
        : '. No openly licensed English for this commentary.')
    );
  }
  function renderComments() {
    var panel = $('commentPanel'),
      body = $('commentBody'),
      sel = $('commentSelect');
    if (!panel || panel.hidden || !sel.value) return;
    var item = B.outline.filter(function (o) {
      return o.id === B.section;
    })[0];
    body.replaceChildren();
    if (!item || item.i == null) {
      body.appendChild(
        el('p', 'comment-note', 'Commentary is shown for books divided into chapters and verses.')
      );
      return;
    }
    // an introduction has its own chapter 1, the comments are those of chapter 1 of the book
    if (item.pk && item.pk.join('')) {
      body.appendChild(el('p', 'comment-note', 'Commentary is not shown for this part of the book.'));
      return;
    }
    body.appendChild(el('p', 'comment-note', 'Loading…'));
    var seg = B.active,
      title = sel.value, section = B.section;
    Promise.all([lib.commentaryChapter(title, item.i), lib.section(B.rec, item)]).then(
      function (both) {
        var rec = both[0], place = both[1].places[seg] || [seg];
        if (title !== sel.value || seg !== B.active || section !== B.section || panel.hidden) return;
        body.replaceChildren();
        var heNode = rec.he,
          enNode = rec.en;
        if (rec.at === 'apart') {
          body.appendChild(el('h3', 'comment-ref', commentatorName(title) + ' on ' + B.displayName));
          body.appendChild(el('p', 'comment-note', 'This commentary has its own order and does not follow the daf.'));
          var link = el('a', null, 'Open it');
          link.href = 'book.html?name=' + encodeURIComponent(title) + '&category=Talmud' + (rec.first ? '&ref=' + encodeURIComponent(rec.first) : ''); // without a ref the reader goes to 2a, here a third chapter
          body.appendChild(link);
          return;
        }
        // these count their comments through the section, so entry 3 is not the one on line 3 (scripts/lib/comment-places.mjs)
        var whole = rec.at === 'section', placed = Array.isArray(rec.at);
        function pick(node, line) {
          return whole ? node : placed ? (node || []).filter(function (_, k) { return (rec.at[k] == null ? null : rec.at[k]) === line; }) : place.reduce(function (n, i) { return Array.isArray(n) ? n[i] : undefined; }, node);
        }
        var pairs = lib.pair(pick(heNode, seg), pick(enNode, seg));
        body.appendChild(el('h3', 'comment-ref', commentatorName(title) + ' on ' + (whole ? B.displayName + ' ' + section : citeLabel())));
        if (!pairs.length) {
          body.appendChild(
            el('p', 'comment-note', whole ? 'No comments here.' : 'No comment on this verse. Use the arrows to move to another.')
          );
        } else if (whole) body.appendChild(el('p', 'comment-note', 'All the comments on this section. They are not matched to single lines.'));
        appendCommentItems(body, pairs, rec);
        // a few have no mark in the text, they are kept and not put on a line by guess
        var loose = placed ? lib.pair(pick(heNode, null), pick(enNode, null)) : [];
        if (loose.length) {
          var more = el('details', 'comment-loose');
          more.appendChild(el('summary', null, loose.length === 1 ? '1 comment here is not matched to a line' : loose.length + ' comments here are not matched to a line'));
          appendCommentItems(more, loose, rec);
          body.appendChild(more);
        }
        body.appendChild(el('p', 'comment-credit', creditText(rec)));
      },
      function (err) {
        if (title !== sel.value || seg !== B.active || section !== B.section || panel.hidden) return;
        body.replaceChildren();
        body.appendChild(
          el('p', 'comment-note', 'This commentary could not be loaded: ' + err.message)
        );
      }
    );
  }
  function openComments() {
    var p = $('commentPanel');
    if (!p) return;
    if (p.hidden) commentOpener = document.activeElement;
    p.hidden = false;
    document.body.classList.add('comment-open'); // the text moves over so the panel does not sit on it (book.css)
    $('commentToggle').setAttribute('aria-expanded', 'true');
    renderComments();
  }
  function closeComments() {
    var p = $('commentPanel');
    if (!p) return;
    var wasOpen = !p.hidden;
    p.hidden = true;
    if (wasOpen && window.IYUN_SHELL) window.IYUN_SHELL.focusBack(p, commentOpener, $('commentToggle'));
    document.body.classList.remove('comment-open');
    if ($('commentToggle')) $('commentToggle').setAttribute('aria-expanded', 'false');
  }
  if ($('commentToggle')) {
    $('commentToggle').addEventListener('click', function () {
      $('commentPanel').hidden ? openComments() : closeComments();
    });
    $('commentClose').addEventListener('click', closeComments);
    $('commentSelect').addEventListener('change', function () {
      chosen = commentatorName($('commentSelect').value);
      try {
        localStorage.setItem('iyun.book.commentator', chosen);
      } catch (e) {
        /* storage unavailable */
      }
      renderComments();
    });
  }
  window.addEventListener('iyun:book-loaded', function () {
    refreshCommentators();
    renderComments();
  });
  window.addEventListener('iyun:book-segment', renderComments);

  // keyboard help dialog and single-key shortcuts
  var helpOpener = null;
  function toggleHelp(open) {
    var h = $('helpDialog');
    if (!h) return;
    var wasOpen = !h.hidden;
    h.hidden = open === undefined ? wasOpen : !open;
    if (!h.hidden) {
      if (!wasOpen) helpOpener = document.activeElement;
      $('helpClose').focus();
    } else if (wasOpen && window.IYUN_SHELL) window.IYUN_SHELL.focusBack(h, helpOpener, $('helpBtn'));
  }
  if ($('helpBtn'))
    $('helpBtn').addEventListener('click', function () {
      toggleHelp();
    });
  if ($('helpClose'))
    $('helpClose').addEventListener('click', function () {
      toggleHelp(false);
    });
  document.addEventListener('keydown', function (e) {
    // leave browser and os shortcuts alone
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    // the help dialog is modal: its one control keeps focus and only closing keys work
    if ($('helpDialog') && !$('helpDialog').hidden) {
      if (e.key === 'Escape' || e.key === '?') toggleHelp(false);
      else if (e.key === 'Tab') {
        e.preventDefault();
        $('helpClose').focus();
      }
      return;
    }
    // typing in a field must not trigger these keys
    var t = e.target && e.target.tagName;
    if (/input|textarea|select/i.test(t || '') || e.target.isContentEditable) return;
    if (e.key === '/') {
      e.preventDefault();
      openFind();
    } else if (e.key === 'c' && $('commentToggle') && !$('commentToggle').hidden)
      $('commentToggle').click();
    else if (e.key === 'y') {
      copy(citeText(), 'Copied: ' + citeLabel());
    } else if (e.key === 'n') {
      if ($('controls').hidden) $('settingsToggle').click();
      $('notes').focus();
      e.preventDefault();
    } else if (e.key === '?') toggleHelp();
    else if (e.key === 'Escape') {
      if (!$('commentPanel').hidden) closeComments();
      if ($('findBar') && !$('findBar').hidden) closeFind();
    }
  });
  // sheet draft: the sheet button appends the selected line to a list in localStorage, notes.html reads that list and publishes it as a sheet
  if ($('sheetBtn'))
    $('sheetBtn').addEventListener('click', function () {
      var s = B.picked ? B.segments[B.active] : null;
      if (!s || (!s.he && !s.en)) {
        toast('Select a line first.');
        return;
      }
      var rec = B.rec || {},
        lic = [];
      if (rec.heV) lic.push('Hebrew: ' + lib.licenseText(rec.heV));
      if (rec.enV && s.en) lic.push('English: ' + lib.licenseText(rec.enV));
      var u = new URL(verseUrl());
      var rel = 'book.html' + u.search;
      var sheet = window.IYUN_SHEET_DRAFT;
      if (!sheet) {
        toast('Sheet draft is not available on this page.');
        return;
      }
      var result = sheet.addPassage({
        type: 'passage',
        ref: citeLabel(),
        he: s.he || '',
        en: s.en || '',
        url: rel,
        license: lic.join('. '),
      });
      if (result.ok)
        toast('Added to your sheet draft (' + result.count + '). Open Notes to publish.');
      else if (result.message) toast(result.message);
      else if (result.error === 'duplicate') toast('That line is already in your sheet draft.');
      else if (result.error === 'full')
        toast('The sheet draft is full. Open Notes to publish or clear it.');
      else if (result.error === 'damaged') toast('The saved draft is damaged. Open Notes to recover it.');
      else toast('Could not save the draft (storage is full or blocked).');
    });

  // live chip cycles off, follow, lead, it needs a signed-in account and a group picked on the chavruta page
  var chip = $('liveChip');
  function paintChip() {
    var c = window.IYUN_CLOUD;
    if (!chip || !c) return;
    var mode = c.liveMode();
    chip.textContent =
      '● Live: ' + (mode === 'follow' ? 'following' : mode === 'lead' ? 'leading' : 'off');
    chip.setAttribute('aria-pressed', String(mode !== 'off'));
    chip.classList.toggle('live-on', mode !== 'off');
  }
  if (chip && window.IYUN_CLOUD) {
    window.IYUN_CLOUD.ready.then(function (c) {
      if (!c.available || !c.user) return;
      chip.hidden = false;
      paintChip();
      chip.addEventListener('click', function () {
        if (!c.liveRoom()) {
          toast('Choose a group for Live on the Chavruta page first.');
          return;
        }
        var next = c.liveMode() === 'off' ? 'follow' : c.liveMode() === 'follow' ? 'lead' : 'off';
        c.setLiveMode(next);
        paintChip();
        if (next === 'lead') B.goSegment(B.active); // announce my place immediately
      });
      window.addEventListener('iyun:livemode', paintChip);
    });
  }

  // sections drawer for small screens, picking a section closes it
  if ($('sectionsToggle')) {
    $('sectionsToggle').addEventListener('click', function (e) {
      var open = $('sectionsPane').classList.toggle('open');
      this.setAttribute('aria-expanded', String(open));
      // opened from the keyboard: go to the current section, the list sits far down the tab order
      var current = $('sectionsList').querySelector('.current') || $('sectionsList').querySelector('a');
      if (open && e.detail === 0 && current) current.focus();
    });
    $('sectionsList').addEventListener('click', function () {
      $('sectionsPane').classList.remove('open');
      $('sectionsToggle').setAttribute('aria-expanded', 'false');
    });
  }
  refreshCommentators();
})();
