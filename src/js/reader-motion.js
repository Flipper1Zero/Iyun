/* motion */
// the few animations that need a hand from script: a switch's icon pops when it turns on or off, a new highlight is drawn on, a new amud fades in, the translation text fades when it changes, reset gives a small nod, a page colour change eases in, and the notes panel gets a shade behind it; all of it checks the reader's motion setting first
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function still() { return matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.uiMotion === 'off'; }
  function once(el, cls, ms) { if (!el || still()) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(function () { el.classList.remove(cls); }, ms); }
  // switches
  ['fabAnnotate', 'xlToggle'].forEach(function (id) {
    var b = $(id);
    if (b) new MutationObserver(function (list) {
      // the state is written again when the other button is pressed, only a real change moves the icon
      if (list[0].oldValue !== b.getAttribute('aria-pressed')) once(b, 'an-flip', 360);
    }).observe(b, { attributes: true, attributeFilter: ['aria-pressed'], attributeOldValue: true });
  });
  // a highlight set by a press is drawn on (a whole redraw of the page keeps them still)
  var main = $('colMain');
  if (main) new MutationObserver(function (list) {
    list.forEach(function (m) { if (m.type === 'attributes' && m.target.dataset && m.target.dataset.hl) once(m.target, 'an-hl', 320); });
  }).observe(main, { attributes: true, attributeFilter: ['data-hl'], subtree: true });
  // a new amud
  document.addEventListener('cc:daf', function () { once($('daf'), 'an-turn', 240); });
  // the translation line changes
  var xt = $('xlText');
  if (xt) new MutationObserver(function () { once(xt, 'an-swap', 220); }).observe(xt, { childList: true });
  // reset
  var rs = $('ccReset');
  if (rs) rs.addEventListener('click', function () { once(rs, 'an-did', 360); });
  // page colour
  var th = $('theme');
  if (th) th.addEventListener('change', function () {
    if (still()) return;
    var h = document.documentElement;
    h.classList.add('an-xfade');
    setTimeout(function () { h.classList.remove('an-xfade'); }, 320);
  }, true);
  // a shade behind the notes panel, a click on it closes the panel
  var scrim = null;
  new MutationObserver(function () {
    var open = document.querySelector('.pn-listcard');
    if (open && !scrim) {
      scrim = document.createElement('div');
      scrim.className = 'an-scrim';
      scrim.addEventListener('click', function () { var x = document.querySelector('.pn-listcard .pn-x'); if (x) x.click(); });
      document.body.appendChild(scrim);
    } else if (!open && scrim) { scrim.remove(); scrim = null; }
  }).observe(document.body, { childList: true });
})();
