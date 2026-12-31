// limud yomi page: every daily learning cycle for one day. The calendar cycles come from texts/calendar.json (sefaria's open calendar), nach yomi, amud yomi and monthly tehillim are worked out in learning-cycles.js. A reading links to the reader only when the library has that text, otherwise it is shown as plain text.
(function () {
  'use strict';
  var $ = function (id) {
    return document.getElementById(id);
  };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function iso(d) {
    var m = d.getMonth() + 1,
      day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  var CYC = window.IYUN_CYCLES,
    CAL = window.IYUN_CALENDAR,
    REF = window.IYUN_REF;
  // a reading's link: the one place the reference resolves to, nothing guessed
  function link(text) {
    try {
      var r = REF && REF.resolve(text, { catalog: window.IYUN_CATALOG });
      if (r && r.candidates && r.candidates.length === 1 && r.candidates[0].url) return r.candidates[0].url;
    } catch (e) {}
    return '';
  }
  // a sefaria reference such as "Mishneh Torah, Oaths 10" or "Mishnah Negaim 10:7-8" in the form the reader's resolver reads
  function plain(ref) {
    return String(ref || '').replace(/^Mishneh Torah, /, '').replace(/^Jerusalem Talmud /, 'Yerushalmi ').replace(/:(\d+)[-–].*$/, ':$1');
  }
  function reader(name, category, group, ref) {
    return 'book.html?name=' + encodeURIComponent(name) + '&category=' + category + '&group=' + encodeURIComponent(group) + '&ref=' + encodeURIComponent(ref);
  }
  // the calendar and the site name some books differently, so these are written out: the siman or chapter the reading starts at
  function bookLink(ref) {
    var m;
    if ((m = /^(Mishneh Torah, .+?) (\d+)/.exec(ref))) return reader(m[1], 'Halacha', 'Popular', m[2]);
    // the live site does not carry the shulchan arukh itself, so its reading opens at sefaria and the card says so
    if ((m = /^(Shulchan Arukh, \D+?) (\d+)/.exec(ref))) return 'https://www.sefaria.org/' + encodeURIComponent(m[1].replace(/ /g, '_')) + '.' + m[2];
    if ((m = /^Arukh HaShulchan, (.+?) (\d+)/.exec(ref))) return reader('Aruch HaShulchan', 'Halacha', 'Acharonim', m[1] + ', ' + m[2]);
    if ((m = /^Tanya, (Part [^:]+?)(?::\d.*)?$/.exec(ref)))
      return reader('Likutei Amarim', 'Chasidut', 'Chabad', m[1].replace(/(Title Page|Foreword|Chinukh Katan) \d+$/, '$1').replace(/ (\d+)$/, ', $1'));
    return '';
  }
  // the spellings the rest of the site uses
  function spell(text) {
    return String(text)
      .replace(/^Jerusalem Talmud /, 'Yerushalmi ')
      .replace(/^Arukh HaShulchan/, 'Aruch HaShulchan')
      .replace(/^Psalms?\b/, 'Tehillim');
  }
  function fromCal(key) {
    return function (ctx) {
      var ref = ctx.cal && ctx.cal[key] && ctx.cal[key][ctx.index];
      if (!ref) return null;
      return { text: ref, url: bookLink(ref) || link(plain(ref)) };
    };
  }
  function dafLink(ref) {
    var m = /^(.*?)\s+(\d+)[ab]?$/.exec(ref);
    return m ? 'gemara.html?tractate=' + encodeURIComponent(m[1]) + '&daf=' + m[2] + 'a' : '';
  }
  function parsha(c) {
    var s = new Date(c.date.getFullYear(), c.date.getMonth(), c.date.getDate() + ((6 - c.date.getDay() + 7) % 7));
    return c.cal && c.cal.parasha && c.cal.parasha[iso(s)];
  }
  // the cycles in the order they are shown, each with the drawing it is shown with and the section it belongs to: name, what it is, drawing, how often, today's reading, section
  var ROWS = [
    ['Daf Yomi', 'One daf a day through the Bavli', 'gemara', function (c) {
      var ref = c.cal && c.cal.daf && c.cal.daf[c.index];
      return ref ? { text: ref, url: dafLink(ref) || link(plain(ref)) } : null;
    }, 'gemara'],
    ['Amud Yomi', 'One amud of the Bavli a day (Dirshu cycle)', 'amud', function (c) {
          var r = CYC && CYC.amudYomi(c.date.getFullYear(), c.date.getMonth(), c.date.getDate());
          if (!r) return null;
          return {
            he: window.IYUN_BOOK_CITE.dailyHebrew(r.tractate + ' ' + r.daf + r.side),
            text: r.cycleName + ' ' + r.daf + r.side,
            url: r.onSite ? 'gemara.html?tractate=' + encodeURIComponent(r.tractate) + '&daf=' + r.daf + r.side : '',
          };
        }, 'gemara'],
    ['Yerushalmi Yomi', 'The Jerusalem Talmud, a page a day', 'jerusalem', function (c) {
          var ref = c.cal && c.cal.yerushalmi && c.cal.yerushalmi[c.index];
          if (!ref) return null;
          // the chapter, and the halachah and line the reading starts at
          var m = /^Jerusalem Talmud (.+?) (\d+):(\d+(?::\d+)?)/.exec(ref),
            u = m ? link('Yerushalmi ' + m[1] + ' ' + m[2]) : '';
          if (u) u += '&halakhah=' + encodeURIComponent(m[3]);
          return { text: ref, url: u };
        }, 'gemara'],
    ['Daf a Week', 'One daf a week, studied in depth', 'week', function (c) {
      var ref = c.cal && c.cal.dafWeek && c.cal.dafWeek[c.index];
      return ref ? { text: ref, url: dafLink(ref) || link(plain(ref)) } : null;
    }, 'gemara'],
    ['Mishnah Yomi', 'Two mishnayos a day, the whole Mishnah in about six years', 'mishnah', fromCal('mishnah'), 'mishnah'],
    ['Weekly Parsha', 'The weekly Torah portion (the coming Shabbat), opened with Rashi beside it', 'torah', function (c) {
      var p = parsha(c),
        m = p && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) (\d+):(\d+)/.exec(p.ref || ''),
        url = m && link(m[1] + ' ' + m[2]);
      if (!p) return null;
      return { he: REF.portionHebrew(p.name) || window.IYUN_BOOK_CITE.dailyHebrew(p.ref), text: (p.name || p.ref) + (url ? ' · with Rashi' : ''), url: url ? url.replace(/&seg=[^&]*/, '') + '&seg=' + m[3] + '&com=Rashi' : '' };
    }, 'tanach'],
    ['Tanach Yomi', 'A section a day through Tanach', 'luchos', fromCal('tanakh'), 'tanach'],
    ['Nach Yomi', 'One chapter of Nevi’im and Ketuvim a day', 'nach', function (c) {
          var r = CYC && CYC.nachYomi(c.date.getFullYear(), c.date.getMonth(), c.date.getDate());
          return r ? { text: r.book + ' ' + r.chapter, url: link(r.book + ' ' + r.chapter) } : null;
        }, 'tanach'],
    ['Tehillim', 'The whole book of Tehillim in a Hebrew month', 'harp', function (c) {
          var T = window.IYUN_TEHILLIM;
          if (!T || !CAL) return null;
          var h = CAL.hebrewDate(c.date.getFullYear(), c.date.getMonth(), c.date.getDate()),
            n = CAL.hebrewDate(c.date.getFullYear(), c.date.getMonth(), c.date.getDate() + 1),
            t = T.forDay(h.day, n.day === 1);
          return t ? { he: window.IYUN_BOOK_CITE.dailyHebrew(T.describe(t)), text: T.describe(t) + (t.joined ? ' (the 29th and 30th together)' : ''), url: T.link(t) } : null;
        }, 'tanach'],
    ['Rambam, 1 Chapter', 'Mishneh Torah, one chapter a day', 'perek1', fromCal('rambam'), 'halacha'],
    ['Rambam, 3 Chapters', 'Mishneh Torah, three chapters a day, one year', 'perek3', fromCal('rambam3'), 'halacha'],
    ['Halacha Yomit', 'Shulchan Arukh, a few sif’im a day', 'scale', fromCal('halakhahYomit'), 'halacha'],
    ['Aruch HaShulchan Yomi', 'Aruch HaShulchan, a section a day', 'table', fromCal('arukhHaShulchan'), 'halacha'],
    ['Tanya Yomi', 'Tanya, a portion a day, the whole book in a year', 'candle', fromCal('tanya'), 'chassidus'],
  ];
  // the sections, in order, with their headings
  var SECTIONS = [
    ['gemara', 'Gemara'],
    ['mishnah', 'Mishnah'],
    ['tanach', 'Torah & Tanach'],
    ['halacha', 'Halacha'],
    ['chassidus', 'Chassidus'],
  ];
  function svg(cls, id) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('class', cls);
    s.setAttribute('aria-hidden', 'true');
    var u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    u.setAttribute('href', '#icon-' + id);
    s.appendChild(u);
    return s;
  }
  // the page is built once, a section for each kind of text and a row for each cycle, and a new day only changes the readings, so the rows keep their place and their motion
  var board = $('ldGroups'),
    rows = [];
  SECTIONS.forEach(function (sec, si) {
    var mine = ROWS.filter(function (r) {
        return r[4] === sec[0];
      }),
      box = el('section', 'ly-sec'),
      head = el('div', 'ly-head'),
      list = el('div', 'ly-list');
    box.style.setProperty('--s', si);
    head.appendChild(el('h2', null, sec[1]));
    head.appendChild(el('span', 'ly-count', mine.length + (mine.length === 1 ? ' cycle' : ' cycles')));
    box.appendChild(head);
    mine.forEach(function (r, ri) {
      // a row is always a link element, it only gets an href when the reading has somewhere to open
      var row = el('a', 'ly-row'),
        logo = el('span', 'meta-icon ly-ic'),
        txt = el('div', 'ly-txt'),
        ref = el('span', 'ly-ref muted', 'Loading…');
      row.style.setProperty('--r', ri);
      row.title = r[1];
      logo.setAttribute('data-icon', r[2]);
      logo.setAttribute('aria-hidden', 'true');
      row.appendChild(logo);
      txt.appendChild(el('h3', 'ly-name', r[0]));
      var pair = el('div', 'daily-pair'), he = el('bdi');
      he.dir = 'rtl';
      he.lang = 'he';
      ref.dir = 'ltr';
      ref.lang = 'en';
      pair.append(ref, he);
      txt.appendChild(pair);
      row.appendChild(txt);
      row.appendChild(svg('ly-go', 'arrow'));
      list.appendChild(row);
      rows.push({ def: r, row: row, ref: ref, he: he });
    });
    box.appendChild(list);
    board.appendChild(box);
  });
  // a section comes in when it scrolls into view, with no observer, or with motion turned off, every section is simply there
  (function () {
    var secs = board.querySelectorAll('.ly-sec');
    if (!('IntersectionObserver' in window)) {
      secs.forEach(function (s) { s.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(
      function (es) {
        es.forEach(function (x) {
          if (x.isIntersecting) {
            x.target.classList.add('in');
            io.unobserve(x.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    secs.forEach(function (s) { io.observe(s); });
  })();
  // replays a one-off animation class on an element
  function replay(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }
  var current = new Date();
  current = new Date(current.getFullYear(), current.getMonth(), current.getDate());
  var volumes = {};
  var cal = null,
    waiting = true; // the calendar file is still on its way
  function render(moved) {
    var d = current,
      index = cal ? Math.round((Date.parse(iso(d)) - Date.parse(cal.start)) / 864e5) : -1,
      asked = false,
      // asked: the cycle needs the calendar file, so with no file its reading is not known, which is not the same as none being published
      ctx = { date: d, index: index, get cal() { asked = true; return cal; } };
    var hd = CAL ? CAL.hebrewDate(d.getFullYear(), d.getMonth(), d.getDate()) : null;
    $('ldDay').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    $('ldHebrew').textContent = hd ? hd.day + ' ' + hd.month + ' ' + hd.year : '';
    if (moved != null) {
      // the date slides in from the side the day moved to
      $('ldDate').style.setProperty('--dx', (moved > 0 ? 16 : moved < 0 ? -16 : 0) + 'px');
      replay($('ldDate'), 'go');
    }
    var shown = 0,
      missing = 0;
    rows.forEach(function (it) {
      var got = null;
      asked = false;
      try {
        got = it.def[3](ctx);
      } catch (e) {}
      if (got) shown++;
      else missing++;
      var away = !!got && /^https:/.test(got.url || ''),
        text = got ? spell(got.text) + (away ? ' · on Sefaria ↗' : '') : !asked || cal ? 'Not published for this day' : waiting ? 'Loading…' : 'Could not be loaded',
        url = (got && got.url) || '';
      if (it.ref.textContent !== text) {
        it.ref.textContent = text;
        if (moved != null || it.ref.dataset.was) replay(it.ref, 'go');
      }
      it.he.textContent = got ? got.he || window.IYUN_BOOK_CITE.dailyHebrew(got.text, volumes) : '';
      it.he.hidden = !it.he.textContent;
      it.ref.dataset.was = '1';
      it.ref.classList.toggle('muted', !got);
      if (url) it.row.setAttribute('href', url);
      else it.row.removeAttribute('href');
      if (away) it.row.rel = 'noopener';
      else it.row.removeAttribute('rel');
    });
    // the count is read out to a screen reader, and is only shown when something is wrong
    var st = $('ldStatus');
    if (waiting) return; // it still says that the calendar is loading
    st.removeAttribute('data-loading');
    st.className = !cal || missing ? 'limud-note' : 'visually-hidden';
    st.textContent = cal
      ? shown + ' readings' + (missing ? ' · ' + missing + ' with no published reading for this day' : '')
      : 'The calendar did not load, so only the cycles worked out on this device are shown.';
    if (!cal) {
      var again = el('button', 'btn', 'Try again');
      again.type = 'button';
      again.addEventListener('click', function () { location.reload(); });
      st.append(' ', again);
    }
  }
  function go(n) {
    current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + n);
    render(n);
  }
  $('ldPrev').addEventListener('click', function () { go(-1); });
  $('ldNext').addEventListener('click', function () { go(1); });
  $('ldToday').addEventListener('click', function () {
    var t = new Date();
    current = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    render(0);
  });
  render();
  // the exact volume title for each rambam reading comes from the bundled directory
  fetch('texts/sections.json').then(r => r.ok ? r.json() : {}).then(dirs => {
    volumes = dirs['Halacha|Popular|Mishneh Torah']?.he || {};
    render();
  }).catch(() => {});
  if (window.IYUN_LIB && window.IYUN_LIB.calendar)
    window.IYUN_LIB.calendar().then(function (c) {
      cal = c || null;
      waiting = false;
      render();
    });
  else {
    waiting = false;
    render();
  }
})();
