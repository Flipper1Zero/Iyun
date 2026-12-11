// "Test yourself" on the Rashi script page: the table is hidden, the 22 Rashi letters are shown in a new random
// order each time, and you type which letter each one is. A letter can be answered with its Hebrew letter or its name
// in any common spelling (bet, beis, beit; chet, het; tav, sav ...). Nothing is saved or sent anywhere.
(function () {
  'use strict';
  var table = document.getElementById('letterTable');
  var quiz = document.getElementById('letterQuiz');
  var start = document.getElementById('quizStart');
  if (!table || !quiz || !start) return;

  // the 22 letters, read from the table itself so the two can never disagree: [Hebrew letter, name]
  var letters = Array.prototype.map.call(table.querySelectorAll('tbody:first-of-type tr'), function (tr) {
    return [tr.querySelector('.heb-print').textContent.trim(), tr.querySelector('th').textContent.trim()];
  });
  // other spellings people use for each name (all lower case, letters only)
  var ALIASES = {
    alef: ['aleph', 'alef', 'olef'],
    bet: ['bet', 'beis', 'beit', 'beys', 'vet', 'veis', 'beth'],
    gimel: ['gimel', 'gimmel', 'gimmell'],
    dalet: ['dalet', 'daled', 'daleth', 'dalis'],
    he: ['he', 'hey', 'heh'],
    vav: ['vav', 'vov', 'waw', 'vuv'],
    zayin: ['zayin', 'zain', 'zayn'],
    chet: ['chet', 'het', 'cheis', 'chess', 'heth', 'khet'],
    tet: ['tet', 'tes', 'teis', 'teth'],
    yod: ['yod', 'yud', 'yodh'],
    kaf: ['kaf', 'chaf', 'khaf', 'kof'],
    lamed: ['lamed', 'lamid', 'lamedh'],
    mem: ['mem'],
    nun: ['nun'],
    samekh: ['samekh', 'samech', 'sameach', 'samech'],
    ayin: ['ayin', 'ain', 'oyin'],
    pe: ['pe', 'fe', 'peh', 'feh', 'pey', 'fey'],
    tsadi: ['tsadi', 'tzadi', 'tzaddik', 'tsade', 'tzadik', 'sadi', 'tsadik'],
    qof: ['qof', 'kuf', 'kof', 'quf', 'koof'],
    resh: ['resh', 'reish', 'raysh'],
    shin: ['shin', 'sin'],
    tav: ['tav', 'sav', 'taf', 'tof', 'tuv', 'saf', 'taw'],
  };
  function key(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[֑-ׇ]/g, '') // any vowel marks someone types along with the letter
      .replace(/[^a-zא-ת]/g, '');
  }
  function accepts(entry, answer) {
    var a = key(answer);
    if (!a) return false;
    if (a === entry[0]) return true;
    var list = ALIASES[key(entry[1])] || [key(entry[1])];
    return list.indexOf(a) >= 0;
  }
  // a fair shuffle (Fisher-Yates) from the browser's random numbers, so every round is a new order
  function shuffled(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j;
      if (window.crypto && window.crypto.getRandomValues) {
        // reject values that would favour small numbers
        var buf = new Uint32Array(1),
          limit = Math.floor(4294967296 / (i + 1)) * (i + 1);
        do window.crypto.getRandomValues(buf);
        while (buf[0] >= limit);
        j = buf[0] % (i + 1);
      } else j = Math.floor(Math.random() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var order = [],
    cards = [];
  var head = el('div', 'quiz-head');
  var intro = el('p', null, 'Name each letter in Rashi script. Write the Hebrew letter or its name, for example bet or ב. The order is different every time.');
  var grid = el('div', 'quiz-grid');
  var bar = el('div', 'quiz-bar');
  var status = el('p', 'quiz-score');
  status.setAttribute('role', 'status');
  function button(text, cls, fn) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.onclick = fn;
    bar.append(b);
    return b;
  }
  var checkBtn = button('Check my answers', 'btn', check);
  var mixBtn = button('Mix again', 'btn secondary', round);
  button('Back to the table', 'btn secondary', close);
  head.append(el('h2', null, 'Test yourself'), intro);
  quiz.append(head, grid, bar, status);

  function round() {
    order = shuffled(letters);
    cards = [];
    grid.replaceChildren();
    status.textContent = '';
    order.forEach(function (entry, i) {
      var card = el('div', 'quiz-card');
      var glyph = el('div', 'heb-rashi quiz-glyph', entry[0]);
      glyph.lang = 'he';
      glyph.dir = 'rtl';
      glyph.setAttribute('aria-hidden', 'true');
      var input = el('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.autocapitalize = 'none';
      input.spellcheck = false;
      input.setAttribute('aria-label', 'Letter ' + (i + 1) + ' of ' + order.length + ': which letter is this Rashi letter?');
      input.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var next = cards[i + 1];
        if (next) next.input.focus();
        else check();
      });
      var result = el('div', 'quiz-result');
      result.setAttribute('aria-live', 'polite');
      card.append(glyph, input, result);
      grid.append(card);
      cards.push({ entry: entry, input: input, result: result, card: card });
    });
    checkBtn.disabled = false;
  }
  function check() {
    var right = 0,
      blank = 0;
    cards.forEach(function (c) {
      var typed = c.input.value;
      c.card.classList.remove('is-right', 'is-wrong');
      if (!key(typed)) {
        blank++;
        c.result.textContent = 'Answer: ' + c.entry[1] + ' ' + c.entry[0];
        c.card.classList.add('is-wrong');
      } else if (accepts(c.entry, typed)) {
        right++;
        c.result.textContent = '✓ ' + c.entry[1] + ' ' + c.entry[0];
        c.card.classList.add('is-right');
      } else {
        c.result.textContent = 'Not quite. Answer: ' + c.entry[1] + ' ' + c.entry[0];
        c.card.classList.add('is-wrong');
      }
    });
    status.textContent = right + ' of ' + cards.length + ' right' + (blank ? ' (' + blank + ' left empty)' : '') + '. Press “Mix again” for a new order.';
  }
  function open() {
    table.hidden = true;
    quiz.hidden = false;
    start.hidden = true;
    round();
    var first = cards[0];
    if (first) first.input.focus();
    quiz.scrollIntoView({ block: 'start' });
  }
  function close() {
    quiz.hidden = true;
    table.hidden = false;
    start.hidden = false;
    start.focus();
  }
  start.onclick = open;
})();
