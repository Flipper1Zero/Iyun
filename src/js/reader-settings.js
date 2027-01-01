/* new settings panel */
// the small settings card: its controls press the reader's own (size sliders, checkboxes, the language buttons) so gemara.js keeps doing the work and saving the choices, the few new ones (translation off, line numbers, the margin books, keep screen on) are kept here in their own small record
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cc = $('controlCenter');
  if (!cc) return;
  var KEY = 'iyun.daf.view.v1';
  var mine = read(KEY, {});
  if (typeof mine !== 'object' || Array.isArray(mine)) mine = {}; // a damaged value, settings put on it would be lost or throw
  function read(k, fallback) {
    try { return JSON.parse(localStorage.getItem(k)) || fallback; } catch (e) { return fallback; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (e) {}
  }
  function fire(el) {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // every row keeps its rule, the more section and the reset row come after them (kept as a hook for rows that show and hide)
  function tidy() {}

  // two sizes, the gemara and the mefarshim, each stepped through the reader's own slider so gemara.js draws and saves it
  function sizeButtons() {
    cc.querySelectorAll('.cc-step[data-size]').forEach(function (g) {
      var r = $(g.dataset.size), b = g.querySelectorAll('button');
      b[0].disabled = +r.value <= +r.min;
      b[1].disabled = +r.value >= +r.max;
    });
  }
  function size(id, d) {
    var r = $(id), v = Math.max(+r.min, Math.min(+r.max, +r.value + d));
    if (v !== +r.value) { r.value = v; fire(r); }
    sizeButtons();
  }
  cc.querySelectorAll('.cc-step[data-size]').forEach(function (g) {
    var b = g.querySelectorAll('button');
    b[0].addEventListener('click', function () { size(g.dataset.size, -1); });
    b[1].addEventListener('click', function () { size(g.dataset.size, 1); });
  });

  // translation: english and hebrew are the reader's own two buttons, off hides the strip
  function showXl() {
    var lang = (read('iyun.daf.prefs.v4', {}).translationLang) || 'en';
    $('ccXl').value = mine.xlOff ? 'off' : lang;
    document.body.classList.toggle('cc-xl-off', !!mine.xlOff);
  }
  $('ccXl').addEventListener('change', function (e) {
    var v = e.target.value;
    mine.xlOff = v === 'off';
    save();
    if (v === 'en' && $('qsEnglish')) $('qsEnglish').click();
    if (v === 'he' && $('qsHebrew')) $('qsHebrew').click();
    showXl();
  });

  // line numbers: every fifth line of the gemara gets a small number to the right of the line, worked out again whenever the page is drawn or resized
  var daf = null, watching = null, busy = false, timer = 0;
  function clearLines() {
    if (!daf) return;
    daf.querySelectorAll('.cc-ln').forEach(function (n) { n.remove(); });
  }
  function numberLines() {
    daf = daf || $('daf');
    if (!daf) return;
    busy = true;
    clearLines();
    if (mine.lines) {
      var words = daf.querySelectorAll('.w'), line = 0, lastTop = null, lastH = 0;
      words.forEach(function (w) {
        if (!w.offsetParent) return;
        var r = w.getBoundingClientRect();
        if (!r.height) return;
        if (lastTop === null || r.top > lastTop + Math.max(lastH, r.height) * 0.5) {
          line++;
          lastTop = r.top;
          lastH = r.height;
          if (line % 5 === 0) {
            var n = document.createElement('span');
            n.className = 'cc-ln';
            n.dataset.n = line;
            n.setAttribute('aria-hidden', 'true');
            w.parentNode.insertBefore(n, w);
          }
        }
      });
    }
    if (watching) watching.takeRecords();
    busy = false;
  }
  function later() {
    clearTimeout(timer);
    timer = setTimeout(numberLines, 120);
  }
  function watch() {
    daf = $('daf');
    if (!daf || watching || !window.MutationObserver) return;
    watching = new MutationObserver(function () { if (!busy && mine.lines) later(); });
    watching.observe(daf, { childList: true, subtree: true });
    window.addEventListener('resize', function () { if (mine.lines) later(); });
  }
  $('ccLines').checked = !!mine.lines;
  $('ccLines').addEventListener('change', function (e) {
    mine.lines = e.target.checked;
    save();
    watch();
    numberLines();
  });

  // the margin books (ein mishpat, gilyon hashas, rabbeinu chananel or rav nissim gaon) are drawn only by the vilna page layout and only on an amud that has them, so each row shows only then; turning one off draws the page again without it
  window.ccOff = { ein: mine.einOff, gilyon: mine.gilyonOff, rish: mine.rishOff };
  var EN = { 'רבנו חננאל': 'Rabbeinu Chananel', 'רב נסים גאון': 'Rav Nissim Gaon' };
  function margin(id, key) {
    $(id).checked = !window.ccOff[key];
    $(id).addEventListener('change', function (e) {
      window.ccOff[key] = !e.target.checked;
      mine[key + 'Off'] = !e.target.checked;
      save();
      if (window.ccRedraw) window.ccRedraw();
    });
  }
  margin('ccEin', 'ein');
  margin('ccGilyon', 'gilyon');
  margin('ccRish', 'rish');
  var shown = '';
  function onDaf(d) {
    if (!d) return;
    $('ccRashiRow').hidden = !d.rashi;
    $('ccTosafotRow').hidden = !d.tosafot;
    var key = d.t + ' ' + d.d;
    shown = key;
    ['ccEinRow', 'ccGilyonRow', 'ccRishRow'].forEach(function (id) { $(id).hidden = true; });
    tidy();
    if (!d.vilna) return;
    var done = function () { tidy(); };
    if (window.IYUN_EIN_MISHPAT)
      window.IYUN_EIN_MISHPAT.load(d.t, d.d).then(function (x) { if (shown === key) { $('ccEinRow').hidden = !x; done(); } });
    if (window.IYUN_GILYON) {
      window.IYUN_GILYON.load(d.t, d.d).then(function (x) { if (shown === key) { $('ccGilyonRow').hidden = !(x && x.length); done(); } });
      if (window.IYUN_GILYON.loadRishonim)
        window.IYUN_GILYON.loadRishonim(d.t, d.d).then(function (x) {
          if (shown !== key) return;
          $('ccRishRow').hidden = !(x && x.length);
          if (x && x.length) $('ccRishName').textContent = x.map(function (b) { return EN[b.he] || b.he; }).join(' and ');
          done();
        });
    }
  }
  document.addEventListener('cc:daf', function (e) { onDaf(e.detail); if (mine.lines) { watch(); later(); } sizeButtons(); showXl(); look(); showMore(); });
  if (window.ccDaf) onDaf(window.ccDaf);

  // keep screen on: the browser's wake lock, asked for again when the page comes back into view (the browser lets it go when the tab is hidden); the row shows only where the browser has it
  var lock = null;
  function wake() {
    if (!mine.awake || lock || document.visibilityState !== 'visible') return;
    navigator.wakeLock.request('screen').then(function (l) {
      lock = l;
      l.addEventListener('release', function () { lock = null; });
    }).catch(function () {});
  }
  if ('wakeLock' in navigator) {
    $('ccAwakeRow').hidden = false;
    $('ccAwake').checked = !!mine.awake;
    $('ccAwake').addEventListener('change', function (e) {
      mine.awake = e.target.checked;
      save();
      if (mine.awake) wake();
      else if (lock) lock.release().catch(function () {});
    });
    document.addEventListener('visibilitychange', wake);
    wake();
  }

  // offline: the site's own pack code, shown as one short row (the word and a save or remove button, a short note only while it works); the row stays hidden where the site has no pack for this tractate or the browser cannot keep one
  var packs = window.IYUN_PACKS, packTitle = '', packBusy = false;
  function packState(note, btn, pct) {
    $('ccPackNote').textContent = note;
    $('ccPackNote').hidden = !note; // a note only while it saves, removes or fails
    $('ccPackBtn').textContent = btn;
    $('ccPackRow').style.setProperty('--cc-pct', (pct || 0) + '%');
  }
  function packRefresh() {
    packTitle = window.IYUN_TRACTATE || packTitle;
    if (!packs || !packs.supported || !packTitle) { $('ccPackRow').hidden = true; tidy(); return Promise.resolve(); }
    return Promise.all([packs.list(), packs.status(packTitle)]).then(function (both) {
      if (!both[0].tractates[packTitle]) { $('ccPackRow').hidden = true; return; }
      $('ccPackRow').hidden = false;
      $('ccPackBtn').dataset.action = both[1] ? 'remove' : 'save';
      packState('', both[1] ? 'Remove' : 'Save');
    }).catch(function () { $('ccPackRow').hidden = true; }).then(tidy);
  }
  $('ccPackBtn').addEventListener('click', function () {
    if (packBusy) return;
    packBusy = true;
    var b = $('ccPackBtn');
    b.disabled = true;
    var done = function () { packBusy = false; b.disabled = false; };
    if (b.dataset.action === 'remove') {
      packState('Removing', 'Remove');
      packs.remove(packTitle).then(packRefresh, function () { packState('Could not remove it, try again', 'Remove'); }).then(done);
      return;
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    packs.download(packTitle, function (got, total) {
      var pct = total ? Math.round((got / total) * 100) : 0;
      packState('Saving, ' + pct + '%', 'Save', pct);
    }).then(packRefresh, function () { packState('The download stopped, try again', 'Try again'); }).then(done);
  });
  document.addEventListener('cc:daf', function () { if (window.IYUN_TRACTATE && window.IYUN_TRACTATE !== packTitle) packRefresh(); });
  // the page may already be drawn by the time this runs (a browser can run the reader's scripts before reaching this one), so look now as well as on the next draw
  if (window.IYUN_TRACTATE) packRefresh();

  // nikud: the reader turns its box off on a text that has no vowels, then the row is no use and goes, as rashi and tosafos do
  function nikudRow() { $('ccNikudRow').hidden = $('nikud').disabled; tidy(); }
  if (window.MutationObserver) new MutationObserver(nikudRow).observe($('nikud'), { attributes: true, attributeFilter: ['disabled'] });
  nikudRow();

  // the page colour: the reader's own select, and the card takes the same look at once (day and sepia light, night the home page's blue)
  function look() { cc.dataset.look = $('theme').value === 'night' ? 'night' : $('theme').value; }
  $('theme').addEventListener('change', look);

  // more: the old bottom tray's layout, translation size, arrow step and rashi script, each pressing the tray's own button so gemara.js does the work
  function prefs() { return read('iyun.daf.prefs.v4', {}); }
  function showMore() {
    var p = prefs();
    var reading = p.readingMode === 'on' || document.body.classList.contains('reading-mode');
    $('ccLayout').value = reading ? 'read' : p.dafView === 'full' ? 'full' : 'daf';
    $('ccStep').value = p.navMode || 'phrases';
    $('ccRashiFont').checked = p.rashiFont !== false;
    var t = p.translationSize || 16;
    $('ccXlSmaller').disabled = t <= 12;
    $('ccXlLarger').disabled = t >= 24;
  }
  var tray = function (id) { if ($(id)) $(id).click(); showMore(); };
  $('ccLayout').addEventListener('change', function (e) { tray({ daf: 'qsDafView', full: 'qsFullView', read: 'qsReading' }[e.target.value]); });
  $('ccStep').addEventListener('change', function (e) { tray({ phrases: 'qsPhrases', words: 'qsWords', markup: 'qsMarkup' }[e.target.value]); });
  $('ccRashiFont').addEventListener('change', function () { tray('qsRashi'); });
  $('ccXlSmaller').addEventListener('click', function () { tray('qsTextSmaller'); });
  $('ccXlLarger').addEventListener('click', function () { tray('qsTextLarger'); });
  if ($('readModeBtn')) $('readModeBtn').addEventListener('click', function () { setTimeout(showMore, 0); });

  // focus: the card takes the focus when it opens from the gear, escape closes it and puts the focus back on the gear, and on a phone the tab key stays inside the sheet
  cc.tabIndex = -1;
  var wasHidden = document.body.classList.contains('control-hidden');
  if (window.MutationObserver) new MutationObserver(function () {
    var hidden = document.body.classList.contains('control-hidden');
    if (hidden === wasHidden) return;
    wasHidden = hidden;
    if (!hidden) {
      showMore(); sizeButtons(); showXl(); look();
      setTimeout(function () { if (!cc.contains(document.activeElement)) cc.focus({ preventScroll: true }); }, 0);
    }
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  cc.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' || window.innerWidth > 900) return;
    var all = Array.prototype.filter.call(cc.querySelectorAll('button, input, select, summary, [href]'), function (n) { return !n.disabled && n.offsetParent !== null; });
    if (!all.length) return;
    var first = all[0], last = all[all.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === cc)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  // reset: every setting on the card goes back to the reader's own defaults (gemara.js), a saved offline copy is left alone
  var DEFAULTS = { theme: 'light', mainSize: 23, commSize: 20, showRashi: true, showTosafot: true, nikud: false, suggest: false };
  $('ccReset').addEventListener('click', function () {
    $('theme').value = DEFAULTS.theme;
    fire($('theme'));
    ['mainSize', 'commSize'].forEach(function (id) { if (+$(id).value !== DEFAULTS[id]) { $(id).value = DEFAULTS[id]; fire($(id)); } });
    ['showRashi', 'showTosafot', 'nikud', 'suggest'].forEach(function (id) {
      var c = $(id);
      if (c && !c.disabled && c.checked !== DEFAULTS[id]) { c.checked = DEFAULTS[id]; fire(c); }
    });
    // settings with no control on the screen go back as well, otherwise a choice saved earlier could not be undone
    ['punct', 'partCommas', 'partEnds', 'partQuotes', 'nikudLayer', 'showMargins', 'abbrevHelp', 'autoLearn'].forEach(function (id) {
      var c = $(id);
      if (c && c.checked !== c.defaultChecked) { c.checked = c.defaultChecked; fire(c); }
    });
    if ($('qsEnglish')) $('qsEnglish').click();
    mine.xlOff = false;
    save();
    showXl();
    [['ccEin', 'ein'], ['ccGilyon', 'gilyon'], ['ccRish', 'rish']].forEach(function (m) {
      if (!$(m[0]).checked) { $(m[0]).checked = true; fire($(m[0])); }
    });
    if ($('ccLines').checked) { $('ccLines').checked = false; fire($('ccLines')); }
    var p = prefs();
    // the default layout is the daf on a wide screen and reading on a phone, as the reader opens
    if (window.innerWidth <= 900) { if (!document.body.classList.contains('reading-mode')) tray('qsReading'); }
    else if (p.readingMode === 'on' || p.dafView === 'full') tray('qsDafView');
    if (p.navMode && p.navMode !== 'phrases') tray('qsPhrases');
    if (p.rashiFont === false) tray('qsRashi');
    for (var k = 0; k < 20 && (prefs().translationSize || 16) !== 16; k++) tray((prefs().translationSize || 16) > 16 ? 'qsTextSmaller' : 'qsTextLarger');
    look();
    showMore();
    if ($('ccAwake').checked) { $('ccAwake').checked = false; fire($('ccAwake')); }
    sizeButtons();
    $('ccResetNote').textContent = 'Back to the defaults';
    clearTimeout($('ccReset')._t);
    $('ccReset')._t = setTimeout(function () { $('ccResetNote').textContent = ''; }, 2400);
  });

  showXl();
  look();
  showMore();
  tidy();
  if (window.MutationObserver) new MutationObserver(tidy).observe($('suggestRow'), { attributes: true, attributeFilter: ['hidden'] });

  // it closes from the dimmed page on a phone, from a click anywhere outside it on a wide screen, and from the escape key
  $('ccScrim').addEventListener('click', function () { $('controlClose').click(); });
  document.addEventListener('click', function (e) {
    if (document.body.classList.contains('control-hidden') || window.innerWidth <= 900) return;
    if (cc.contains(e.target) || $('controlToggle').contains(e.target)) return;
    $('controlClose').click();
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !document.body.classList.contains('control-hidden')) { $('controlClose').click(); $('controlToggle').focus(); }
  });
})();
