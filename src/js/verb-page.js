// the verb stems practice page (verbs.html): a verse with one verb marked, four stems to choose from, then the answer with the full grammar logic is in verb-drill.js; the data is the library's hebrew (texts/b) and the open scriptures grammar tags (texts/oshb)
(function () {
  'use strict';
  var A = window.IYUN_OSHB_ALIGN,
    D = window.IYUN_VERB_DRILL;
  var sel = document.getElementById('drill-book'),
    box = document.getElementById('drill');
  if (!A || !D || !sel || !box) return;
  // the names taught in yeshivos and day schools, with the grammar book's name beside them
  var NAMES = {
    qal: 'kal',
    niphal: 'nifal',
    hiphil: 'hifil',
    hophal: 'hufal',
    hithpael: 'hispael',
    perfect: 'avar',
    imperfect: 'asid',
    wayyiqtol: 'vav hahipuch',
    imperative: 'tzivui',
    participle: 'beinoni',
    infinitive: 'makor',
  };
  function name(key) {
    return NAMES[key] ? NAMES[key] + ' (' + key + ')' : key;
  }
  var show = (window.IYUN_DISPLAY && window.IYUN_DISPLAY.title) || String;
  var HINTS = {
    qal: 'the basic, plain action',
    niphal: 'often passive or reflexive (“was done”, “got itself done”)',
    piel: 'often an intense or repeated version of the action',
    pual: 'the passive of the piel',
    hiphil: 'often causative (“make someone do it”)',
    hophal: 'the passive of the hifil',
    hithpael: 'often reflexive (“do it to oneself”)',
  };
  var FORM_HINTS = {
    perfect: 'a completed action, usually in the past (“he did”)',
    imperfect: 'an action not completed: usually the future or something going on (“he will do”)',
    wayyiqtol: 'the story-telling past (“and he did …”), the usual way a narrative moves on',
    imperative: 'a command (“do!”)',
    participle: 'the doing of an action, like “doing” or “the one who does”',
    infinitive: 'the action as a noun: “to do” or “doing”',
  };
  var HINTS_BY = { stem: HINTS, form: FORM_HINTS };
  var modeSel = document.getElementById('drill-mode');
  var KEY = 'iyun.verbs.score.v1'; // kept in this browser only, and left out of the account sync (cloud.js)
  var score = { right: 0, total: 0 }; // this visit
  function saved() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY));
      return v && typeof v === 'object' ? v : {};
    } catch (e) {
      return {};
    }
  }
  function remember(key, right) {
    try {
      var v = saved();
      var s = v[key] || { right: 0, total: 0 };
      s.total++;
      if (right) s.right++;
      v[key] = s;
      localStorage.setItem(KEY, JSON.stringify(v));
      return s;
    } catch (e) {
      return null; // storage blocked: the visit's own score still shows
    }
  }
  var current = null; // { title, list }
  var loadToken = 0;

  Object.keys(A.BOOKS).forEach(function (title) {
    var o = document.createElement('option');
    o.value = title;
    o.textContent = show(title);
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
    status('Loading ' + show(title) + '…');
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
            show(title) +
            ' is not available here right now. Try another book, or open this page again while online.'
        );
      });
  }
  function clean(piece) {
    return piece.replace(/<[^>]*>/g, '');
  }
  function ask() {
    var key = modeSel && modeSel.value === 'form' ? 'form' : 'stem';
    var q = D.pick(current.list, null, key);
    if (!q) {
      status('This book has no verbs of that kind to ask about. Try another book.');
      return;
    }
    var answer = q[key];
    var verseText = current.he[q.chapter - 1][q.verse - 1];
    var pieces = verseText.split(/\s+/).filter(Boolean);
    box.textContent = '';
    var ref = document.createElement('p');
    ref.className = 'small muted';
    ref.textContent = show(current.title) + ' ' + q.chapter + ':' + q.verse;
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
    lg.textContent =
      key === 'form' ? 'Which form is the marked verb?' : 'Which binyan is the marked verb?';
    fs.appendChild(lg);
    var feedback = document.createElement('div');
    feedback.setAttribute('role', 'status');
    feedback.className = 'drill-feedback';
    D.choices(answer, null, key === 'form' ? D.FORMS : D.STEMS).forEach(function (stem) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn drill-choice';
      b.dataset.value = stem;
      b.textContent = name(stem);
      b.addEventListener('click', function () {
        fs.querySelectorAll('button').forEach(function (x) {
          x.disabled = true;
          if (x.dataset.value === answer) x.classList.add('drill-right');
        });
        score.total++;
        var right = stem === answer;
        var all = remember(key, right);
        if (right) score.right++;
        else b.classList.add('drill-wrong');
        feedback.textContent = '';
        var p1 = document.createElement('p');
        p1.textContent =
          (right ? 'Right. ' : 'Not quite. ') +
          'It is ' +
          name(answer) +
          ', ' +
          HINTS_BY[key][answer] +
          '.';
        var p2 = document.createElement('p');
        p2.className = 'small';
        p2.textContent = 'Full grammar: ' + q.text + '.';
        var p3 = document.createElement('p');
        p3.className = 'small muted';
        p3.textContent =
          'This visit: ' +
          score.right +
          ' of ' +
          score.total +
          ' right.' +
          (all ? ' On this device so far: ' + all.right + ' of ' + all.total + '. ' : ' ');
        var open = document.createElement('a');
        open.href =
          'book.html?name=' +
          encodeURIComponent(current.title) +
          '&category=Tanach&ref=' +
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
        var reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'btn secondary';
        reset.textContent = 'Reset my score';
        reset.addEventListener('click', function () {
          try {
            localStorage.removeItem(KEY);
          } catch (e) {}
          score = { right: 0, total: 0 };
          p3.textContent = 'Score reset. ';
          p3.appendChild(open);
        });
        feedback.append(p1, p2, p3, next, reset);
        next.focus();
      });
      fs.appendChild(b);
    });
    box.append(ref, verse, fs, feedback);
  }
  if (modeSel)
    modeSel.addEventListener('change', function () {
      if (current) ask();
    });
  sel.addEventListener('change', function () {
    load(sel.value);
  });
  load(sel.value);
})();
