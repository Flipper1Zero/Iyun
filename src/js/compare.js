// compare page: two normal reader pages (book.html / gemara.html) side by side in frames, each pane keeps its own place + its own book picker + prev/next, b/c it is the regular reader page (embed.js tells it that its framed so it can hide the extras), this page only holds the two addresses, the swap + layout buttons, and a small picker for the second text
(function () {
  'use strict';
  var $ = function (id) {
    return document.getElementById(id);
  };
  // this page has no shared header, the bar over the two readers still follows the theme they open in
  function theme() {
    try {
      // the readers stay light until a theme was picked by hand, a saved blue alone is only the default
      var saved = JSON.parse(localStorage.getItem('iyun.workspace.appearance.v1') || '{}');
      document.body.dataset.theme = (saved.themePicked && saved.theme) || 'light';
    } catch (e) {
      document.body.dataset.theme = 'light';
    }
  }
  theme();
  window.addEventListener('storage', theme);
  var dialog = $('readings'), results = $('readingList'), status = $('readingStatus');
  function clearComparison() {
    results.replaceChildren();
    status.textContent = '';
  }
  function reading(id) {
    return { edition: $('edition' + id).value, place: $('place' + id).value, text: $('text' + id).value };
  }
  $('showReadings').onclick = function () { dialog.showModal(); };
  $('closeReadings').onclick = function () { dialog.close(); };
  function forget() {
    clearComparison();
    dialog.querySelectorAll('input,textarea').forEach(function (field) { field.value = ''; });
  }
  dialog.addEventListener('close', forget);
  window.addEventListener('pagehide', forget);
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === 'iyun.cloud.owner') forget();
  });
  dialog.addEventListener('input', clearComparison);
  $('compareReadings').onclick = function () {
    clearComparison();
    var sides = [reading('A'), reading('B')];
    var match = window.IYUN_COMMENT_COMPARE.collate($('readingRef').value, sides[0], sides[1]);
    if (match.error) {
      status.textContent = match.error;
      return;
    }
    status.textContent = match.changes.length ? match.changes.length + ' differing passages.' :
      'The words match in order, ignoring spacing.';
    var ref = document.createElement('bdi');
    ref.textContent = match.ref;
    status.append(' ', ref);
    match.changes.forEach(function (pair) {
      var item = document.createElement('li');
      pair.forEach(function (range, i) {
        var row = document.createElement('p'), jump = document.createElement('button');
        jump.type = 'button';
        jump.textContent = 'Select in ' + (i ? 'B' : 'A');
        jump.onclick = function () {
          var field = $(i ? 'textB' : 'textA');
          field.focus();
          field.setSelectionRange(range.start, range.end);
        };
        row.append(jump);
        [sides[i].edition, sides[i].place, range.text || '(gap)'].forEach(function (s) {
          var label = document.createElement('bdi');
          label.textContent = s;
          row.append(' · ', label);
        });
        item.append(row);
      });
      results.append(item);
    });
  };
  var LAYOUT_KEY = 'iyun.compare.stacked';
  // only our own two reader pages can go in a frame, never an address from somebody's link
  var SAFE = /^(book|gemara)\.html\?[^#\s]*$/;
  var params = new URLSearchParams(location.search);
  var state = { a: clean(params.get('a')), b: clean(params.get('b')) };
  if (!state.a) state.a = 'book.html?name=Bereishit&category=Tanach';

  function clean(v) {
    // the address says gemara?daf=2a, an older one gemara.html?daf=2a
    v = String(v || '').replace(/^(book|gemara)\?/, '$1.html?');
    return SAFE.test(v) ? v : '';
  }
  function frameOf(side) {
    return $(side === 'a' ? 'frameA' : 'frameB');
  }
  // the address a frame is at right now (same site so we can read it), minus the file path
  function currentOf(side) {
    try {
      var l = frameOf(side).contentWindow.location;
      var addr = window.IYUN_ADDRESS.file(l.pathname) + l.search;
      return SAFE.test(addr) ? addr : '';
    } catch (e) {
      return '';
    }
  }
  function show(side) {
    var f = frameOf(side);
    if (!state[side]) {
      f.hidden = true;
      f.removeAttribute('src');
      if (side === 'b') $('pick').hidden = false;
      return;
    }
    if (side === 'b') $('pick').hidden = true;
    f.hidden = false;
    if (currentOf(side) !== state[side]) f.src = state[side];
  }
  function syncUrl() {
    var u = new URL(location.href);
    u.search = '';
    if (state.a) u.searchParams.set('a', window.IYUN_ADDRESS.clean(state.a));
    if (state.b) u.searchParams.set('b', window.IYUN_ADDRESS.clean(state.b));
    if (u.toString() !== location.href) history.replaceState(null, '', u.toString());
    $('closeCompare').href = state.a || 'index.html';
  }
  // pick up where each pane is (the readers change the address as you move through the text)
  function poll() {
    ['a', 'b'].forEach(function (side) {
      var now = currentOf(side);
      if (now && now !== state[side]) state[side] = now;
    });
    syncUrl();
  }
  setInterval(poll, 700);
  ['frameA', 'frameB'].forEach(function (id) {
    $(id).addEventListener('load', poll);
  });

  $('swap').addEventListener('click', function () {
    poll();
    var t = state.a;
    state.a = state.b;
    state.b = t;
    if (!state.a) state.a = 'book.html?name=Bereishit&category=Tanach'; // never leave the left side empty
    ['a', 'b'].forEach(function (s) {
      frameOf(s).removeAttribute('src');
      show(s);
    });
    syncUrl();
  });

  // interface strings: hebrew when the reader chose it (i18n.js), english otherwise
  function T(key, en) {
    return window.IYUN_I18N ? window.IYUN_I18N.t(key, en) : en;
  }
  function say(key, en) {
    $('pickMsg').dataset.k = key ? key + '|' + en : '';
    $('pickMsg').textContent = key ? T(key, en) : '';
  }
  window.addEventListener('iyun:lang', function () {
    var k = ($('pickMsg').dataset.k || '').split('|');
    if (k[0]) say(k[0], k.slice(1).join('|'));
    applyLayout($('layout').getAttribute('aria-pressed') === 'true', true);
    $('suggestList').textContent = '';
    suggestParallels();
  });
  function applyLayout(stacked, keep) {
    $('panes').classList.toggle('stacked', stacked);
    $('layout').setAttribute('aria-pressed', stacked ? 'true' : 'false');
    $('layout').textContent = stacked
      ? T('compare.side', 'Put side by side')
      : T('compare.stack', 'Stack top and bottom');
    if (keep) return;
    try {
      localStorage.setItem(LAYOUT_KEY, stacked ? '1' : '0');
    } catch (e) {
      /* storage can be blocked, the layout just wont be remembered */
    }
  }
  $('layout').addEventListener('click', function () {
    applyLayout($('layout').getAttribute('aria-pressed') !== 'true');
  });
  try {
    applyLayout(localStorage.getItem(LAYOUT_KEY) === '1');
  } catch (e) {
    applyLayout(false);
  }

  // second text picker: any single book in the library or any bavli tractate
  var titles = null,
    tractates = {};
  window.IYUN_LIB.load()
    .then(function (s) {
      var books = Object.keys(s.books || {});
      var dafs = Object.keys(s.dafs || {});
      dafs.forEach(function (d) {
        tractates[d] = true;
      });
      tractates.Berakhot = true;
      titles = {};
      books.concat(dafs, ['Berakhot']).forEach(function (t) {
        titles[t] = true;
      });
      var list = $('titleList');
      Object.keys(titles)
        .sort()
        .forEach(function (t) {
          // the names shown everywhere else on the site; the library's own titles still open when typed
          var o = document.createElement('option');
          o.value = window.IYUN_DISPLAY ? window.IYUN_DISPLAY.title(t) : t;
          list.appendChild(o);
        });
    })
    .catch(function () {
      // library list did not load (offline?), the picker says so instead of failing quietly
      say(
        'compare.libfail',
        'The library list could not be loaded. Check your connection and reload to pick a second text.'
      );
    });
  function addressFor(title) {
    if (tractates[title]) return 'gemara.html?tractate=' + encodeURIComponent(title);
    return (
      'book.html?name=' + encodeURIComponent(title) + '&category=' + encodeURIComponent('Library')
    );
  }
  $('pick').addEventListener('submit', function (e) {
    e.preventDefault();
    var typed = $('pickTitle').value.trim();
    if (!titles) {
      say('compare.loading', 'The library is still loading, try again in a second.');
      return;
    }
    var found = window.IYUN_REF.titles(typed, Object.keys(titles));
    if (!found.length) {
      say('compare.unknown', 'That title is not in the library. Pick one from the list.');
      return;
    }
    if (found.length > 1) {
      // more than one book goes by that name, so nothing is guessed
      say('compare.several', 'More than one title goes by that name. Type the full one:');
      $('pickMsg').append(' ' + found.slice(0, 6).join('; '));
      return;
    }
    say();
    state.b = addressFor(found[0]);
    show('b');
    syncUrl();
  });

  // when the left side is a daf, offer the same tractate in the mishnah and the yerushalmi, only the tractate is matched (no chapter mapping exists for a daf), so these open at chapter 1
  function suggestParallels() {
    var m = /^gemara\.html\?(?:[^#]*&)?tractate=([^&#]+)/.exec(state.a || '');
    var BC = window.IYUN_BOOK_CITE,
      J = window.IYUN_DAF_JUMP;
    if (!m || !BC || !window.IYUN_CATALOG || state.b) return;
    var tractate = decodeURIComponent(m[1]);
    var list = $('suggestList');
    [
      ['Mishnah', 'Mishnah '],
      ['Talmud Yerushalmi', 'Yerushalmi '],
    ].forEach(function (c) {
      var hit = BC.parseBookCite(c[1] + tractate + ' 1', window.IYUN_CATALOG, J);
      if (!hit || hit.category !== c[0]) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      var tabName = window.IYUN_I18N ? window.IYUN_I18N.tab(c[0]) : c[0];
      b.textContent = tabName + ' ' + hit.name;
      b.addEventListener('click', function () {
        state.b =
          'book.html?name=' +
          encodeURIComponent(hit.name) +
          '&category=' +
          encodeURIComponent(hit.category) +
          '&group=' +
          encodeURIComponent(hit.group) +
          '&ref=1';
        $('suggest').hidden = true;
        show('b');
        syncUrl();
      });
      list.appendChild(b);
    });
    $('suggest').hidden = !list.children.length;
  }

  show('a');
  show('b');
  syncUrl();
  suggestParallels();
})();
