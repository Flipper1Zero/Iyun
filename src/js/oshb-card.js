// the "Grammar of this word" part of the dictionary card, for words of the hebrew bible in the book reader, it reads texts/oshb/<Book>.json (built by scripts/build-oshb.mjs), finds the data words behind the word that was tapped (oshb-align.js) and says their tags in plain english (oshb-morph.js), it describes the form of the word only, never what it means in this verse, and says nothing when the verse does not line up, tags: open scriptures hebrew bible, cc by 4.0
(function () {
  'use strict';
  var books = {};
  function load(file) {
    if (!books[file]) {
      books[file] = fetch('texts/oshb/' + file + '.json')
        .then(function (r) {
          if (!r.ok) throw new Error('no data');
          return r.json();
        })
        .catch(function () {
          delete books[file];
          return null;
        });
    }
    return books[file];
  }
  function build(words) {
    var box = document.createElement('div');
    box.className = 'lex-gram';
    var h = document.createElement('h3');
    h.className = 'lex-gram-head';
    h.textContent = 'Grammar of this word';
    box.appendChild(h);
    var ul = document.createElement('ul');
    ul.className = 'lex-gram-list';
    words.forEach(function (w) {
      var parts = w.split('|');
      var d = window.IYUN_OSHB_MORPH.decode(parts[2]);
      if (!d || d.unknown.length) return;
      var li = document.createElement('li');
      var he = document.createElement('span');
      he.className = 'lex-gram-he';
      he.lang = d.lang === 'Aramaic' ? 'arc' : 'he';
      he.dir = 'rtl';
      he.textContent = parts[0];
      li.appendChild(he);
      li.appendChild(
        document.createTextNode(' ' + (d.lang === 'Aramaic' ? 'Aramaic: ' : '') + d.text)
      );
      ul.appendChild(li);
    });
    if (!ul.children.length) return null;
    box.appendChild(ul);
    var note = document.createElement('p');
    note.className = 'lex-note';
    note.textContent =
      'This describes the form of the word. What it means here depends on the verse.';
    box.appendChild(note);
    var credit = document.createElement('p');
    credit.className = 'lex-credit';
    credit.append('Grammar tags: ');
    var a = document.createElement('a');
    a.href = 'https://github.com/openscriptures/morphhb';
    a.rel = 'noopener';
    a.textContent = 'Open Scriptures Hebrew Bible';
    credit.appendChild(a);
    credit.append(' (CC BY 4.0)');
    box.appendChild(credit);
    return box;
  }
  // wordEl is a .word of the book reader; card is the open dictionary card, adds the grammar part when there is one
  function fill(card, wordEl, isCurrent) {
    var B = window.IYUN_BOOK,
      A = window.IYUN_OSHB_ALIGN;
    if (!B || !A || !window.IYUN_OSHB_MORPH || !card || !wordEl) return Promise.resolve(false);
    var file = A.BOOKS[B.canonical];
    var chapter = Number(B.section);
    var si = Number(wordEl.dataset.segment),
      wi = Number(wordEl.dataset.word);
    if (!file || !chapter || !B.segments[si]) return Promise.resolve(false);
    return load(file).then(function (data) {
      if (isCurrent && !isCurrent()) return false;
      var verse = data && data[chapter + ':' + (si + 1)];
      if (!verse) return false;
      var words = A.at(B.segments[si].he, verse, wi);
      if (!words) return false;
      var box = build(words);
      if (!box) return false;
      var old = card.querySelector('.lex-gram');
      if (old) old.remove();
      var none = card.querySelector('.lex-none');
      if (none) none.remove();
      if (!card.querySelector('.lex-close')) {
        var close = document.createElement('button');
        close.className = 'lex-close';
        close.type = 'button';
        close.setAttribute('aria-label', 'Close dictionary');
        close.textContent = '✕';
        close.addEventListener('click', function () {
          if (window.IYUN_LEX) window.IYUN_LEX.close();
          else card.hidden = true;
        });
        card.insertBefore(close, card.firstChild);
      }
      var credit = card.querySelector(':scope > .lex-credit');
      card.insertBefore(box, credit);
      card.hidden = false;
      return true;
    });
  }
  window.IYUN_OSHB_CARD = { fill: fill };
})();
