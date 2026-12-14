// the practice game for the common gemara words shows ten of them in a new random order each time and checks what is typed loosely (see matches in glossary.js), nothing is saved or sent
(function () {
  'use strict';
  var G = window.IYUN_GLOSSARY,
    list = document.getElementById('glossary'),
    quiz = document.getElementById('glossQuiz'),
    start = document.getElementById('glossQuizStart');
  if (!G || !list || !quiz || !start) return;
  var ROUND = 10;

  // a fair shuffle (fisher-yates) from the browser's random numbers, so every round is a new order and a new set of words
  function shuffled(items) {
    var a = items.slice();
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

  var cards = [];
  var head = el('div', 'quiz-head');
  var intro = el(
    'p',
    null,
    'Type what each word or phrase means. Your own words are fine: “its obvious” and “obvious” are both right for the word that means it is obvious.'
  );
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
  button('New words', 'btn secondary', round);
  button('Back to the list', 'btn secondary', close);
  head.append(el('h2', null, 'Test yourself'), intro);
  quiz.append(head, grid, bar, status);

  function round() {
    var picked = shuffled(G.ENTRIES).slice(0, ROUND);
    cards = [];
    grid.replaceChildren();
    status.textContent = '';
    picked.forEach(function (entry, i) {
      var card = el('div', 'quiz-card');
      var word = el('div', 'heb-print quiz-glyph quiz-word', entry.he);
      word.lang = 'he';
      word.dir = 'rtl';
      var input = el('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.autocapitalize = 'none';
      input.spellcheck = false;
      input.setAttribute('aria-label', 'Word ' + (i + 1) + ' of ' + picked.length + ': what does ' + entry.he + ' mean?');
      input.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var next = cards[i + 1];
        if (next) next.input.focus();
        else check();
      });
      var result = el('div', 'quiz-result');
      result.setAttribute('aria-live', 'polite');
      card.append(word, input, result);
      grid.append(card);
      cards.push({ entry: entry, input: input, result: result, card: card, right: false });
    });
    checkBtn.disabled = false;
  }
  // a wrong answer shows the glossary's wording, and a button to count it as right, b/c a loose check can still miss a fair answer
  function mark(c, right) {
    c.right = right;
    c.card.classList.toggle('is-right', right);
    c.card.classList.toggle('is-wrong', !right);
  }
  function score() {
    var right = cards.filter(function (c) {
        return c.right;
      }).length,
      blank = cards.filter(function (c) {
        return !c.input.value.trim();
      }).length;
    status.textContent = right + ' of ' + cards.length + ' right' + (blank ? ' (' + blank + ' left empty)' : '') + '. Press “New words” for another set.';
  }
  function check() {
    cards.forEach(function (c) {
      var typed = c.input.value.trim();
      c.result.replaceChildren();
      if (typed && G.matches(c.entry, typed)) {
        mark(c, true);
        c.result.textContent = '✓ ' + c.entry.en;
        return;
      }
      mark(c, false);
      c.result.append(document.createTextNode((typed ? 'Not quite. Answer: ' : 'Answer: ') + c.entry.en + ' '));
      if (typed) {
        var yes = el('button', 'btn secondary quiz-own', 'I was right');
        yes.type = 'button';
        yes.onclick = function () {
          mark(c, true);
          c.result.textContent = '✓ ' + c.entry.en;
          score();
        };
        c.result.append(yes);
      }
    });
    score();
  }
  function open() {
    list.hidden = true;
    quiz.hidden = false;
    start.hidden = true;
    round();
    if (cards[0]) cards[0].input.focus();
    quiz.scrollIntoView({ block: 'start' });
  }
  function close() {
    quiz.hidden = true;
    list.hidden = false;
    start.hidden = false;
    start.focus();
  }
  start.onclick = open;
})();
