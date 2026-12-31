// learning plans page (lrn-09): makes, lists and removes plans, today's portion and the standing come from plans.js and the learned marks the reader already keeps
(function () {
  'use strict';
  var P = window.IYUN_PLANS,
    C = window.IYUN_CYCLES,
    G = window.IYUN_PROGRESS;
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // the cycle names the tractates a little differently from the reader, the shekalim, kinnim and midot are not in the reader
  var SITE = {
    Berachot: 'Berakhot',
    'Rosh Hashana': 'Rosh Hashanah',
    Gitin: 'Gittin',
    'Baba Kamma': 'Bava Kamma',
    'Baba Metzia': 'Bava Metzia',
    'Baba Batra': 'Bava Batra',
    Bechorot: 'Bekhorot',
    Arachin: 'Arakhin',
  };
  var tractates = C.SHAS.filter(function (t) {
    return ['Shekalim', 'Kinnim', 'Midot'].indexOf(t[0]) < 0;
  }).map(function (t) {
    return { name: SITE[t[0]] || t[0], total: t[1] };
  });
  function totalOf(name) {
    var t = tractates.filter(function (x) {
      return x.name === name;
    })[0];
    return t ? t.total : 0;
  }
  function todayString() {
    var d = new Date();
    return (
      d.getFullYear() +
      '-' +
      ('0' + (d.getMonth() + 1)).slice(-2) +
      '-' +
      ('0' + d.getDate()).slice(-2)
    );
  }
  function learnedFor(name) {
    try {
      var raw = JSON.parse(localStorage.getItem(G.keyFor(G.titleFor(name))) || 'null');
      return raw ? G.learnedList(raw) : [];
    } catch (e) {
      return [];
    }
  }
  function nice(date) {
    var d = new Date(date + 'T12:00:00');
    return d.toLocaleDateString(undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  function range(p) {
    return p.first === p.last ? p.first : p.first + ' to ' + p.last;
  }
  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }
  function card(p) {
    var total = totalOf(p.tractate),
      today = todayString(),
      li = el('li', 'pl-item'),
      title = p.name || p.tractate + ' from ' + p.from;
    li.appendChild(el('h3', null, title));
    var portion = P.portionOn(p, total, today),
      learned = learnedFor(p.tractate),
      remaining = P.remaining(p, total, learned, today),
      s = P.standing(p, total, learned, today),
      siyum = P.siyumDate(p, total);
    if (remaining && !remaining.count) {
      li.appendChild(el('p', null, 'Every amud in this plan is marked as learned.'));
    } else if (today < p.start) {
      li.appendChild(el('p', null, 'Starts ' + nice(p.start) + '.'));
    } else if (portion) {
      var line = el('p', null, 'Today: ' + p.tractate + ' ' + range(portion) + '. ');
      var a = el('a', null, 'Open ' + portion.first);
      a.href = G.href(G.titleFor(p.tractate), portion.first);
      line.appendChild(a);
      li.appendChild(line);
    } else if (today > siyum) {
      li.appendChild(el('p', null, 'The planned finish date has passed.'));
    } else {
      li.appendChild(el('p', null, 'No portion today.'));
    }
    li.appendChild(el('p', null, 'Planned finish: ' + nice(siyum) + '.'));
    var stand;
    if (today < p.start)
      stand = 'You have marked ' + plural(s.done, 'amud', 'amudim') + ' as learned in this range.';
    else if (s.ahead === 0)
      stand = 'You are on time, ' + plural(s.done, 'amud', 'amudim') + ' learned.';
    else if (s.ahead > 0)
      stand = 'You are ' + plural(s.ahead, 'amud', 'amudim') + ' ahead, ' + s.done + ' learned.';
    else
      stand = 'You are ' + plural(-s.ahead, 'amud', 'amudim') + ' behind, ' + s.done + ' learned.';
    li.appendChild(el('p', null, stand));
    if (remaining && remaining.count && today >= p.start) {
      var gap = el('p', null, plural(remaining.count, 'amud', 'amudim') + ' left. ');
      var next = el('a', null, 'Open the first unmarked amud (' + remaining.first + ')');
      next.href = G.href(G.titleFor(p.tractate), remaining.first);
      gap.appendChild(next);
      li.appendChild(gap);
      if (remaining.finish !== siyum)
        li.appendChild(el('p', 'small', 'At your current pace, the remaining work would end on ' +
          nice(remaining.finish) + '.'));
    }
    if (s.ahead < 0 && today <= siyum) {
      var pace = P.catchUpPace(p, total, learned, today);
      if (pace)
        li.appendChild(
          el(
            'p',
            'small',
            'To finish on the same day, learn ' +
              plural(pace, 'amud', 'amudim') +
              ' on each day that is left.'
          )
        );
    }
    var del = el('button', 'btn secondary', 'Remove plan');
    del.type = 'button';
    del.setAttribute('aria-label', 'Remove plan ' + title);
    del.addEventListener('click', function () {
      P.remove(localStorage, p.id);
      render();
      var line = $('pl-undo'),
        b = el('button', 'btn secondary', 'Undo');
      b.type = 'button';
      b.addEventListener('click', function () {
        P.restore(localStorage, p);
        line.textContent = '';
        render();
      });
      line.replaceChildren('Plan removed: ' + title + ' ', b);
    });
    li.appendChild(del);
    return li;
  }
  function render() {
    var list = P.load(localStorage),
      ul = $('pl-list');
    ul.textContent = '';
    list.forEach(function (p) {
      if (totalOf(p.tractate)) ul.appendChild(card(p));
    });
    $('pl-summary').textContent = list.length
      ? plural(list.length, 'plan', 'plans') + ' on this device.'
      : 'You have no plans yet.';
  }
  function setup() {
    var sel = $('pl-tractate');
    tractates.forEach(function (t) {
      var o = el('option', null, t.name);
      o.value = t.name;
      sel.appendChild(o);
    });
    // the start follows the tractate, unless the learner has written another one
    sel.addEventListener('change', function () {
      var from = $('pl-from');
      if (from.dataset.first === undefined ? from.value === '2a' : from.value === from.dataset.first) from.value = P.firstOf(sel.value);
      from.dataset.first = P.firstOf(sel.value);
    });
    var pace = $('pl-pace');
    for (var i = 1; i <= P.MAX_PER_DAY; i++) {
      var o = el('option', null, String(i));
      o.value = String(i);
      if (i === 2) o.selected = true;
      pace.appendChild(o);
    }
    $('pl-start').value = todayString();
    $('pl-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = sel.value,
        r = P.add(
          localStorage,
          {
            id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            name: $('pl-name').value.trim(),
            tractate: name,
            from: $('pl-from').value.trim().toLowerCase(),
            start: $('pl-start').value,
            perDay: Number(pace.value),
            skipShabbat: $('pl-shabbat').checked,
            skipYomTov: $('pl-yomtov').checked,
            region: $('pl-region').value,
          },
          totalOf(name)
        );
      $('pl-error').textContent = r.ok ? '' : r.why;
      ['from', 'start'].forEach(function (f) {
        if (r.ok || r.field !== f) return $('pl-' + f).removeAttribute('aria-invalid');
        $('pl-' + f).setAttribute('aria-invalid', 'true');
        $('pl-' + f).focus();
      });
      if (r.ok) {
        $('pl-name').value = '';
        render();
      }
    });
  }
  setup();
  render();
})();
