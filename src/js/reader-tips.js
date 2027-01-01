/* hover help */
// hover help: one small card that says what a button or setting does, its name, one plain line and its key if it has one; it comes after a short pause under the mouse or at once on keyboard focus, never on touch, stays inside the screen, and the browser's own slow title box is held back while it shows
(function () {
  'use strict';
  // [selector, name, what it does, key]
  var TIPS = [
    ['#readerMenuToggle', 'Library', 'Open the library to pick a book or another daf', 'J'],
    ['#searchBtn', 'Search', 'Find a word or phrase in this tractate', '/ or Ctrl K'],
    ['#learnedBtn', 'Learned', 'Mark this amud as learned, press again to undo', 'L'],
    ['#bookmarkBtn', 'Bookmark', 'Save this daf to your bookmarks, press again to remove it', 'B'],
    ['#controlToggle', 'Settings', 'Text size, page colour, commentaries and more', ''],
    ['#tbMore', 'More', 'Copy a link, compare, reading mode and language', ''],
    ['[data-proxy=learnedBtn]', 'Learned', 'Mark this amud as learned, press again to undo', 'L'],
    ['[data-proxy=bookmarkBtn]', 'Bookmark', 'Save this daf to your bookmarks, press again to remove it', 'B'],
    ['#shareDaf', 'Copy link', 'Copy a link to this daf to send to someone', ''],
    ['#tbNotes', 'Notes on this daf', 'The notes you wrote on phrases of this daf. To add one, select words and choose Make a note', ''],
    ['#fabAnnotate', "Shakla v'tarya", 'Show or hide the flow of the argument on the daf: questions, answers, proofs and challenges', 'S'],
    ['#railPrev', 'Previous amud', 'Go back one amud', '['],
    ['#railNext', 'Next amud', 'Go on to the next amud', ']'],
    ['#chipusFab', 'Search this daf', 'Find a word on this amud and jump to it', ''],
    ['#appsToggle', 'Study tools', 'Flash cards, your writing, punctuation, collections and the other tools', ''],
    ['#xlToggle', 'Translation', 'Show or hide the English of the phrase you are reading', 'T'],
    ['#tbClearHl', 'Clear highlights', 'Remove every highlight on this daf, after a check', ''],
    ['#mbClose', "Hide shakla v'tarya", 'Turn the argument colours off', 'S'],
    ['#scopeDaf', 'This daf', 'Search only the amud on screen', ''],
    ['#tbApps', 'Study tools', 'Flash cards, your writing, punctuation, collections and the other tools', ''],
    ['#tbAppsItem', 'Study tools', 'Flash cards, your writing, punctuation, collections and the other tools', ''],
    ['#compareBtn', 'Compare', 'Open this daf next to another text', ''],
    ['#readModeBtn', 'Reading mode', 'The Gemara at a readable size, with Rashi and Tosafos below it', ''],
    ['#langToggle', 'Language', 'Show the site in English or Hebrew', ''],
    ['.wordmark', 'Iyun', 'Go to the home page', ''],
    ['#controlClose', 'Close', 'Close the settings', 'Esc'],
    ['label[for=theme]', 'Page', 'The colour of the page: Day, Sepia or Night', ''],
    ['#ccMainSmaller', 'Smaller Gemara', 'Make the Gemara text smaller', ''],
    ['#ccMainLarger', 'Larger Gemara', 'Make the Gemara text bigger', ''],
    ['#ccCommSmaller', 'Smaller mefarshim', 'Make Rashi and Tosafos smaller', ''],
    ['#ccCommLarger', 'Larger mefarshim', 'Make Rashi and Tosafos bigger', ''],
    ['label[for=ccXl]', 'Translation', 'English, Hebrew, or no translation strip at the bottom', '← →'],
    ['#suggestRow', 'Punctuation', 'Commas and full stops added by a program, not yet checked by a person', ''],
    ['#ccNikudRow', 'Nikud', 'Show the vowels under the letters', ''],
    ['label.cc-pref:has(#ccLines)', 'Line numbers', 'A small number beside every fifth line of the Gemara', ''],
    ['#ccRashiRow', 'Rashi', 'Show or hide Rashi beside the Gemara', ''],
    ['#ccTosafotRow', 'Tosafos', 'Show or hide Tosafos beside the Gemara', ''],
    ['#ccEinRow', 'Ein Mishpat', 'Show or hide the Ein Mishpat notes in the margin', ''],
    ['#ccGilyonRow', 'Gilyon HaShas', 'Show or hide the Gilyon HaShas notes in the margin', ''],
    ['#ccRishRow', 'Margin Rishonim', 'Show or hide Rabbeinu Chananel or Rav Nissim Gaon in the margin', ''],
    ['#ccAwakeRow', 'Keep screen on', 'Stop the screen from going dark while you read', ''],
    ['#printAmud', 'Print this amud', 'Print the amud on the screen, without colours or buttons', ''],
    ['#printBoth', 'Print both sides', 'Print both sides of this daf, one on each page', ''],
    ['#ccPackBtn', 'Offline', 'Save this tractate on this device to read it with no connection, or remove it', ''],
    ['#ccMore > summary', 'More', 'Layout, translation size, arrow keys and Rashi script', ''],
    ['label[for=ccLayout]', 'Layout', 'Daf as printed, the full page, or reading layout', ''],
    ['#ccXlSmaller', 'Smaller translation', 'Make the translation strip text smaller', ''],
    ['#ccXlLarger', 'Larger translation', 'Make the translation strip text bigger', ''],
    ['label[for=ccStep]', 'Arrow keys', 'What the arrow keys step through: phrase, word or markup', '← →'],
    ['label.cc-pref:has(#ccRashiFont)', 'Rashi script', 'Show Rashi and Tosafos in Rashi letters', ''],
    ['#ccReset', 'Reset', 'Put every setting here back to how it started; a saved offline copy stays', '']
  ];
  var tip = document.createElement('div');
  tip.className = 'iy-tip';
  tip.id = 'iyTip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);
  var timer = 0, current = null, lastTouch = 0;

  function find(el) {
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      for (var i = 0; i < TIPS.length; i++) {
        try { if (n.matches(TIPS[i][0])) return { el: n, t: TIPS[i] }; } catch (e) {}
      }
    }
    return null;
  }
  function place(el) {
    var r = el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    var w = tip.offsetWidth, h = tip.offsetHeight, gap = 8;
    var top = r.bottom + gap;
    if (top + h > H - 8) top = Math.max(8, r.top - gap - h);
    var left = Math.round(r.left + r.width / 2 - w / 2);
    left = Math.max(8, Math.min(W - w - 8, left));
    tip.style.top = Math.round(top) + 'px';
    tip.style.left = left + 'px';
  }
  function show(hit) {
    current = hit.el;
    tip.replaceChildren();
    var head = document.createElement('span');
    head.className = 'iy-tip-head';
    var name = document.createElement('strong');
    name.textContent = hit.t[1];
    head.appendChild(name);
    if (hit.t[3]) {
      var k = document.createElement('kbd');
      k.textContent = hit.t[3];
      head.appendChild(k);
    }
    var line = document.createElement('span');
    line.className = 'iy-tip-line';
    line.textContent = hit.t[2];
    tip.append(head, line);
    // the browser's own title box would show the same name a second later, so it waits while this one is up
    if (current.hasAttribute('title')) { current.dataset.tipTitle = current.getAttribute('title'); current.removeAttribute('title'); }
    current.setAttribute('aria-describedby', 'iyTip');
    tip.hidden = false;
    tip.classList.remove('iy-tip-in');
    place(current);
    void tip.offsetWidth;
    tip.classList.add('iy-tip-in');
  }
  function hide() {
    clearTimeout(timer);
    if (!current) return;
    if (current.dataset.tipTitle != null) { current.setAttribute('title', current.dataset.tipTitle); delete current.dataset.tipTitle; }
    current.removeAttribute('aria-describedby');
    current = null;
    tip.hidden = true;
  }
  function later(hit, ms) {
    clearTimeout(timer);
    timer = setTimeout(function () { show(hit); }, ms);
  }
  document.addEventListener('touchstart', function () { lastTouch = Date.now(); hide(); }, { passive: true, capture: true });
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType === 'touch' || Date.now() - lastTouch < 800) return;
    var hit = find(e.target);
    if (!hit) { if (current && !current.contains(e.target)) hide(); return; }
    if (hit.el === current) return;
    hide();
    later(hit, 300);
  }, true);
  document.addEventListener('pointerout', function (e) {
    if (current && e.relatedTarget && current.contains(e.relatedTarget)) return;
    var hit = find(e.target);
    if (hit && (!e.relatedTarget || !hit.el.contains(e.relatedTarget))) hide();
  }, true);
  // keyboard: on focus from the keyboard only, so a mouse click does not leave a card behind
  document.addEventListener('focusin', function (e) {
    var hit = find(e.target);
    if (!hit) return hide();
    var kb = true;
    try { kb = e.target.matches(':focus-visible'); } catch (x) {}
    if (!kb) return;
    hide();
    later(hit, 150);
  }, true);
  document.addEventListener('focusout', function () { hide(); }, true);
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && current) hide(); }, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
})();
