/* translation switch, room for the bars, search scope, highlights, panels */
// the translation switch beside the shakla v'tarya one, room under the daf for the bottom bars, the search kept to this daf, ways to take a highlight off, and small fixes for the bar's close, the notes list and the markup status
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body, root = document.documentElement;

  // translation on and off: the same setting as the card's translation row, so the two always agree and reset puts it back
  var xb = $('xlToggle'), xs = $('ccXl');
  var lastLang = xs && xs.value !== 'off' ? xs.value : 'en';
  function syncXl() { if (xb) xb.setAttribute('aria-pressed', body.classList.contains('cc-xl-off') ? 'false' : 'true'); }
  if (xb && xs) {
    xb.addEventListener('click', function () {
      if (xs.value === 'off') xs.value = lastLang || 'en';
      else { lastLang = xs.value; xs.value = 'off'; }
      xs.dispatchEvent(new Event('change', { bubbles: true }));
      syncXl();
      measure();
    });
    xs.addEventListener('change', function () { if (xs.value !== 'off') lastLang = xs.value; syncXl(); });
  }
  function typing(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (e.target.closest && e.target.closest('dialog[open], [aria-modal="true"], [role="dialog"]:not(.pn-card)')) return; // as the reader's other keys do
    if ((e.key === 't' || e.key === 'T') && xb) { e.preventDefault(); xb.click(); }
    // delete or backspace on the open select-words menu takes the highlight off those words
    if ((e.key === 'Delete' || e.key === 'Backspace') && document.querySelector('.sheet-menu .sm-dot-clear')) { e.preventDefault(); document.querySelector('.sheet-menu .sm-dot-clear').click(); }
    // escape closes the notes panel
    if (e.key === 'Escape' && document.querySelector('.pn-listcard .pn-x')) document.querySelector('.pn-listcard .pn-x').click();
  });

  // room under the daf: as tall as the bars that are open right now, nothing when none are
  var barsH = 0;
  function shown(el) {
    if (!el) return false;
    var cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && !el.hidden;
  }
  function measure() {
    var h = 0;
    ['xlation', 'markbar', 'mobileAmud'].forEach(function (id) {
      var el = $(id) || document.querySelector('.' + id);
      if (!shown(el)) return;
      var r = el.getBoundingClientRect();
      if (r.height) h = Math.max(h, window.innerHeight - r.top);
    });
    barsH = Math.max(0, Math.round(h));
    root.style.setProperty('--bars-h', barsH + 'px');
  }
  window.addEventListener('resize', measure);
  if (window.ResizeObserver) { var ro = new ResizeObserver(measure); ['xlation', 'markbar', 'mobileAmud'].forEach(function (id) { var el = $(id) || document.querySelector('.' + id); if (el) ro.observe(el); }); }
  new MutationObserver(function () { syncXl(); measure(); }).observe(body, { attributes: true, attributeFilter: ['class'] });
  // the phrase being read stays above the bars when the arrow keys step through the daf
  function keepInView() {
    var w = document.querySelector('#colMain .w.xl-active');
    if (!w) return;
    var r = w.getBoundingClientRect();
    if (r.bottom > window.innerHeight - barsH - 12 || r.top < 64) w.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') requestAnimationFrame(function () { requestAnimationFrame(keepInView); }); });

  // search: "this daf" keeps the search to the amud on screen
  var sd = $('scopeDaf'), sh = $('scopeHere'), sa = $('scopeAll'), si = $('searchInput');
  function rerun() { if (si && si.value.trim()) si.dispatchEvent(new Event('input', { bubbles: true })); }
  function setDaf(on) {
    window.ccScopeDaf = on;
    if (sd) sd.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on && sh) sh.setAttribute('aria-pressed', 'false');
    if (on && si) si.placeholder = 'Search this amud: Gemara, Rashi, Tosafos…';
  }
  // the three scopes sit together in one slim switch under the field
  if (sd && sh && sa && !document.querySelector('.sx-seg')) {
    var seg = document.createElement('span');
    seg.className = 'sx-seg';
    sd.parentNode.insertBefore(seg, sd);
    var IC = {
      Daf: '<path d="M7 3.5h7.5L18 7v13.5H7z" /><path d="M10 11h5M10 14h5M10 17h3" />',
      Tractate: '<path d="M5.5 4.5h10a2 2 0 0 1 2 2v13h-10a2 2 0 0 1-2-2z" /><path d="M5.5 17.5a2 2 0 0 1 2-2h10" />',
      All: '<path d="M4 20V6M8 20V4M12.5 20l-1.5-15 3-.3 1.5 15zM17 20V7h3v13M3 20h18" />',
    };
    [[sd, 'Daf'], [sh, 'Tractate'], [sa, 'All']].forEach(function (p) {
      p[0].dataset.short = p[1];
      p[0].setAttribute('aria-label', p[0].textContent.trim()); // a phone hides the long name
      p[0].innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[p[1]] + '</svg><span class="sx-t">' + p[0].textContent.trim() + '</span>';
      seg.appendChild(p[0]);
    });
    // a raised thumb slides to the chosen scope
    var moveThumb = function () { var i = [sd, sh, sa].findIndex(function (b) { return b.getAttribute('aria-pressed') === 'true'; }); seg.style.setProperty('--i', Math.max(0, i)); };
    [sd, sh, sa].forEach(function (b) { new MutationObserver(moveThumb).observe(b, { attributes: true, attributeFilter: ['aria-pressed'] }); });
    moveThumb();
  }
  if (sd && sh) {
    sd.addEventListener('click', function () {
      if (sa && sa.getAttribute('aria-pressed') === 'true') sh.click(); // back to the tractate's text first, which holds this amud
      setDaf(true);
      rerun();
    });
    sh.addEventListener('click', function () { setDaf(false); }, true);
    if (sa) sa.addEventListener('click', function () { setDaf(false); }, true);
  }

  // a highlighted word: a click selects the whole highlighted run and opens the select-words menu, where the colours change it and Remove takes it off
  var main = $('colMain');
  if (main) main.addEventListener('click', function (e) {
    var w = e.target.closest && e.target.closest('.w[data-hl], .pk-opener[data-hl]');
    if (!w || body.classList.contains('is-marking') || body.classList.contains('is-highlighting')) return;
    var sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    var all = Array.prototype.slice.call(main.querySelectorAll('.pk-opener, .w')), c = w.dataset.hl, first = w, last = w, i = all.indexOf(w);
    for (var a = i - 1; a >= 0 && all[a].dataset.hl === c; a--) first = all[a];
    for (var b = i + 1; b < all.length && all[b].dataset.hl === c; b++) last = all[b];
    setTimeout(function () {
      var r = document.createRange();
      r.setStartBefore(first);
      r.setEndAfter(last);
      sel.removeAllRanges();
      sel.addRange(r);
      main.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    }, 30);
  });

  // the bar's close: a quiet x at its far end
  var mc = $('mbClose');
  if (mc) { mc.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>'; mc.title = "Hide shakla v'tarya (S)"; mc.setAttribute('aria-label', "Hide shakla v'tarya"); }

  // the owner asked for no review status anywhere in the reader (no tag, chip, line or tip)
  var fab = $('fabAnnotate');
  if (fab) fab.title = "Shakla v'tarya: questions, answers and proofs on the daf, on or off (S)";

  // the empty line where an amud has no map says just that, with no review wording
  var me = $('mbEmpty');
  function plainEmpty() { if (me && /reviewed /i.test(me.textContent)) me.textContent = me.textContent.replace(/reviewed /i, ''); }
  if (me) { plainEmpty(); new MutationObserver(plainEmpty).observe(me, { childList: true, characterData: true, subtree: true }); }

  // apps lives in the top bar now (in More on a phone); the floating button stays in the page, hidden, as the one the study tools open and close
  var ta = $('tbApps'), fa = $('appsToggle');
  if (ta && fa) {
    ta.addEventListener('click', function () { fa.click(); });
    var syncApps = function () { ta.setAttribute('aria-expanded', fa.getAttribute('aria-expanded') === 'true' ? 'true' : 'false'); };
    new MutationObserver(syncApps).observe(fa, { attributes: true, attributeFilter: ['aria-expanded'] });
    syncApps();
  }

  syncXl();
  measure();
  setTimeout(measure, 300);
})();
// role chips only show the marks the daf came with: one press lights up every passage of that role on the whole daf, in its colour, whatever the map mode or the phrase being read, and the rest go back to plain text; the same press again (or esc) shows every role; a role with no passages on this daf is greyed out (no counts shown, the owner asked for none); nothing here paints words
(function () {
  'use strict';
  function words(id) { return document.querySelectorAll('.col-main .w[data-cat="' + id + '"]'); }
  function passages(id) {
    var seen = {}, n = 0, runs = 0, prev = null;
    Array.prototype.forEach.call(document.querySelectorAll('.col-main .w'), function (w) {
      var on = w.dataset.cat === id;
      if (on && w.dataset.range != null && w.dataset.range !== '') { if (!seen[w.dataset.range]) { seen[w.dataset.range] = 1; n++; } }
      else if (on && !prev) runs++;
      prev = on;
    });
    return n || runs;
  }
  function label(c) {
    var t = c.querySelector('.mb-n');
    if (!t) { t = document.createElement('span'); t.className = 'mb-n'; c.appendChild(t); }
    return t;
  }
  var busy = false;
  function counts() {
    if (busy) return;
    busy = true;
    var focus = document.body.dataset.roleFocus;
    Array.prototype.forEach.call(document.querySelectorAll('.mb-cat'), function (c) {
      var id = c.dataset.cat, n = passages(id), name = (c.textContent || '').trim();
      var old = c.querySelector('.mb-n');
      if (old) old.remove();
      c.disabled = !n;
      c.title = n ? 'Show every ' + name + ' passage on this daf' : 'No ' + name + ' passages on this daf';
      c.setAttribute('aria-pressed', id === focus ? 'true' : 'false');
      if (!n && id === focus) delete document.body.dataset.roleFocus;
    });
    busy = false;
  }
  window.ccRoleFocus = function (id) {
    var b = document.body;
    if (!id || b.dataset.roleFocus === id) delete b.dataset.roleFocus;
    else b.dataset.roleFocus = id;
    counts();
    if (!b.dataset.roleFocus) return;
    var ws = words(b.dataset.roleFocus), vh = window.innerHeight || 800, bars = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bars-h')) || 0;
    var inView = Array.prototype.some.call(ws, function (w) { var r = w.getBoundingClientRect(); return r.bottom > 56 && r.top < vh - bars; });
    if (!inView && ws[0] && ws[0].scrollIntoView) ws[0].scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.dataset.roleFocus) window.ccRoleFocus(null);
  });
  var cats = document.getElementById('mbCats');
  if (cats) new MutationObserver(function () { setTimeout(counts, 0); }).observe(cats, { childList: true });
  // a pressed role belongs to the daf it was pressed on, another daf opens with every role showing
  var focusDaf = null;
  document.addEventListener('cc:daf', function (e) {
    var d = e.detail, id = d && typeof d === 'object' ? (d.t || '') + ':' + (d.d || '') : String(d);
    if (focusDaf !== null && id !== focusDaf && document.body.dataset.roleFocus) window.ccRoleFocus(null);
    focusDaf = id;
    setTimeout(counts, 50);
  });
  setTimeout(counts, 0);
  window.ccRoleCounts = counts;
})();
// the daf label between the amud arrows is also a go-to box: click it (or focus it and press enter), type 12a, 12, 12: or the hebrew ב. / ב ע"ב and press enter; esc or clicking away puts it back, a daf this tractate does not have shakes it and says which dafim it does have
(function () {
  'use strict';
  var lab = document.getElementById('railDaf');
  if (!lab) return;
  lab.tabIndex = 0;
  lab.setAttribute('role', 'button');
  lab.setAttribute('aria-label', 'Go to a daf');
  lab.title = 'Go to a daf';
  var HEB = { 'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ך': 20, 'ל': 30, 'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400 };
  function parse(raw) {
    var s = String(raw || '').trim().replace(/[\u0591-\u05C7]/g, '').replace(/[״”]/g, '"').replace(/[׳’]/g, "'");
    if (!s) return null;
    var amud = 'a';
    if (/(ע"?ב|:|b)\s*$/i.test(s)) amud = 'b';
    s = s.replace(/\s*(ע"?[אב]|[.:]|[ab])\s*$/i, '').replace(/^(daf|דף)\s*/i, '').trim();
    var n;
    if (/^\d+$/.test(s)) n = +s;
    else if (/^[\u05D0-\u05EA"']+$/.test(s)) {
      n = 0;
      s.replace(/["']/g, '').split('').forEach(function (c) { n += HEB[c] || 0; });
    } else return null;
    return n ? n + amud : null;
  }
  var box = null;
  function open() {
    if (box || !window.ccDafList) return;
    var list = window.ccDafList(), cur = list[window.ccCurIdx ? window.ccCurIdx() : 0] || lab.textContent;
    box = document.createElement('input');
    box.className = 'rail-go';
    box.type = 'text';
    box.value = cur;
    box.setAttribute('aria-label', 'Go to a daf, for example 12a, 12: or ב.');
    box.setAttribute('autocomplete', 'off');
    box.setAttribute('spellcheck', 'false');
    box.setAttribute('enterkeyhint', 'go');
    lab.classList.add('is-editing');
    lab.parentNode.insertBefore(box, lab.nextSibling);
    box.focus();
    box.select();
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); lab.focus(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(); }
      e.stopPropagation(); // letters typed here are not the reader's shortcuts
    });
    box.addEventListener('blur', function () { setTimeout(close, 0); });
  }
  function close() {
    if (!box) return;
    box.remove();
    box = null;
    lab.classList.remove('is-editing');
    var t = document.querySelector('.rail-go-tip');
    if (t) t.remove();
  }
  function go() {
    var list = window.ccDafList(), want = parse(box.value), i = want ? list.indexOf(want) : -1;
    if (i < 0 && want && /a$/.test(want)) i = list.indexOf(want.replace(/a$/, 'b')); // a tractate that starts on an amud b
    if (i < 0) return bad(list);
    close();
    window.ccGoIdx(i);
    lab.focus();
  }
  function bad(list) {
    box.classList.remove('an-shake');
    void box.offsetWidth;
    box.classList.add('an-shake');
    var t = document.querySelector('.rail-go-tip');
    if (!t) { t = document.createElement('div'); t.className = 'rail-go-tip'; t.setAttribute('role', 'status'); box.parentNode.appendChild(t); }
    t.textContent = 'This tractate runs from ' + list[0] + ' to ' + list[list.length - 1];
  }
  lab.addEventListener('click', open);
  lab.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  window.ccParseDaf = parse;
})();
