// the verb stems practice page (verbs.html): a verse with one verb marked, four stems to choose from, then the answer with the full grammar
// logic is in verb-drill.js; the data is the library's Hebrew (texts/b) and the Open Scriptures grammar tags (texts/oshb)
(function () {
  'use strict';
  var A = window.IYUN_OSHB_ALIGN,
    D = window.IYUN_VERB_DRILL;
  var sel = document.getElementById('drill-book'),
    box = document.getElementById('drill');
  if (!A || !D || !sel || !box) return;
  var HINTS = {
    qal: 'the basic, plain action',
    niphal: 'often passive or reflexive (“was done”, “got itself done”)',
    piel: 'often an intense or repeated version of the action',
    pual: 'the passive of the piel',
    hiphil: 'often causative (“make someone do it”)',
    hophal: 'the passive of the hiphil',
    hithpael: 'often reflexive (“do it to oneself”)',
  };
  var score = { right: 0, total: 0 };
  var current = null; // { title, list }
  var loadToken = 0;

  Object.keys(A.BOOKS).forEach(function (title) {
    var o = document.createElement('option');
    o.value = title;
    o.textContent = title;
    sel.appendChild(o);
  });
  sel.value = 'Genesis';

  function status(text) {
    box.textContent = '';
    var p = document.createElement('p');
    p.id = 'drill-status';
    p.setAttribute('role', 'status');
    p.textContent = text;
    box.appendChild(p);
  }
  function getJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('missing');
      return r.json();
    });
  }
  function load(title) {
    var token = ++loadToken;
    status('Loading ' + title + '…');
    return getJson('texts/names.json')
      .then(function (names) {
        var slug = names.books && names.books[title];
        if (!slug) throw new Error('missing');
        return Promise.all([
          getJson('texts/b/' + slug + '.json'),
          getJson('texts/oshb/' + A.BOOKS[title] + '.json'),
        ]);
      })
      .then(function (r) {
        if (token !== loadToken) return;
        var list = D.candidates(r[0].he, r[1]);
        if (!list.length) throw new Error('none');
        current = { title: title, he: r[0].he, list: list };
        ask();
      })
      .catch(function () {
        if (token !== loadToken) return;
        current = null;
        status(
          'The grammar data for ' +
            title +
            ' is not available here right now. Try another book, or open this page again while online.'
        );
      });
  }
  function clean(piece) {
    return piece.replace(/<[^>]*>/g, '');
  }
  function ask() {
    var q = D.pick(current.list);
    var verseText = current.he[q.chapter - 1][q.verse - 1];
    var pieces = verseText.split(/\s+/).filter(Boolean);
    box.textContent = '';
    var ref = document.createElement('p');
    ref.className = 'small muted';
    ref.textContent = current.title + ' ' + q.chapter + ':' + q.verse;
    var verse = document.createElement('p');
    verse.className = 'heb-print drill-verse';
    verse.lang = 'he';
    verse.dir = 'rtl';
    pieces.forEach(function (piece, i) {
      var text = clean(piece).replace(/\{[^}]*\}/g, '');
      if (!text) return;
      var span = document.createElement(i === q.raw ? 'mark' : 'span');
      span.textContent = text;
      verse.appendChild(span);
      verse.appendChild(document.createTextNode(' '));
    });
    var fs = document.createElement('fieldset');
    fs.className = 'drill-choices';
    var lg = document.createElement('legend');
    lg.textContent = 'Which stem is the marked verb?';
    fs.appendChild(lg);
    var feedback = document.createElement('div');
    feedback.setAttribute('role', 'status');
    feedback.className = 'drill-feedback';
    D.choices(q.stem).forEach(function (stem) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn drill-choice';
      b.textContent = stem;
      b.addEventListener('click', function () {
        fs.querySelectorAll('button').forEach(function (x) {
          x.disabled = true;
          if (x.textContent === q.stem) x.classList.add('drill-right');
        });
        score.total++;
        var right = stem === q.stem;
        if (right) score.right++;
        else b.classList.add('drill-wrong');
        feedback.textContent = '';
        var p1 = document.createElement('p');
        p1.textContent =
          (right ? 'Right. ' : 'Not quite. ') + 'It is ' + q.stem + ', ' + HINTS[q.stem] + '.';
        var p2 = document.createElement('p');
        p2.className = 'small';
        p2.textContent = 'Full grammar: ' + q.text + '.';
        var p3 = document.createElement('p');
        p3.className = 'small muted';
        p3.textContent = 'So far this visit: ' + score.right + ' of ' + score.total + ' right. ';
        var open = document.createElement('a');
        open.href =
          'book.html?name=' +
          encodeURIComponent(current.title) +
          '&category=Tanakh&ref=' +
          q.chapter +
          '&seg=' +
          q.verse;
        open.textContent = 'Read this verse';
        p3.appendChild(open);
        var next = document.createElement('button');
        next.type = 'button';
        next.className = 'btn';
        next.id = 'drill-next';
        next.textContent = 'Next verb';
        next.addEventListener('click', ask);
        feedback.append(p1, p2, p3, next);
        next.focus();
      });
      fs.appendChild(b);
    });
    box.append(ref, verse, fs, feedback);
  }
  sel.addEventListener('change', function () {
    load(sel.value);
  });
  load(sel.value);
})();
