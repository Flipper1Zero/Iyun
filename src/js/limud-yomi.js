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
  function fromCal(key, prefix) {
    return function (ctx) {
      var ref = ctx.cal && ctx.cal[key] && ctx.cal[key][ctx.index];
      if (!ref) return null;
      return { text: ctx.show ? ctx.show(ref) : ref, url: link((prefix || '') + plain(ref)) };
    };
  }
  var ICONS = {'Daf Yomi': 'daf', 'Daf a Week': 'calendar', 'Yerushalmi Yomi': 'arch', 'Amud Yomi': 'amud', 'Mishnah Yomi': 'book', 'Parashat Hashavua': 'torah', 'Tehillim (monthly)': 'lyre', 'Tanakh Yomi': 'bookmark', 'Nach Yomi': 'journal', 'Daily Rambam (one chapter)': 'tablet1', 'Daily Rambam (three chapters)': 'tablet', 'Halakhah Yomit': 'scale', 'Arukh HaShulchan Yomi': 'sheet', 'Tanya Yomi': 'flame'};
  var EVERY = { 'Daf a Week': 'Weekly', 'Parashat Hashavua': 'Weekly', 'Tehillim (monthly)': 'Monthly' };
  var LEADS = {'gemara': 'The Talmud, a page at a time.', 'mishnah': 'The whole Mishnah, a little each day.', 'tanakh': 'The weekly portion, Tehillim and the Prophets and Writings.', 'halakhah': 'Rambam and the daily halakhah cycles.', 'chassidus': 'The Tanya, a portion a day.'};
  var GROUPS = [
    {
      id: 'gemara',
      icon: 'gemara',
      kicker: 'Gemara',
      title: 'Gemara',
      rows: [
        ['Daf Yomi', 'One daf a day through the Bavli', function (c) {
          var ref = c.cal && c.cal.daf && c.cal.daf[c.index];
          if (!ref) return null;
          var m = /^(.*?)\s+(\d+)[ab]?$/.exec(ref);
          return { text: ref, url: m ? 'gemara.html?tractate=' + encodeURIComponent(m[1]) + '&daf=' + m[2] + 'a' : '' };
        }],
        ['Daf a Week', 'One daf a week, studied in depth', fromCal('dafWeek')],
        ['Yerushalmi Yomi', 'The Jerusalem Talmud, a page a day', function (c) {
          var ref = c.cal && c.cal.yerushalmi && c.cal.yerushalmi[c.index];
          if (!ref) return null;
          var m = /^Jerusalem Talmud (.+?) (\d+):/.exec(ref);
          // the yerushalmi is divided by folio, not by the chapter the calendar gives, so the link opens the tractate from its start
          var u = m ? link('Yerushalmi ' + m[1] + ' ' + m[2]).replace(/&(ref|seg)=[^&]*/g, '') : '';
          return { text: ref, url: u };
        }],
        ['Amud Yomi', 'One amud of the Bavli a day (Dirshu cycle)', function (c) {
          var r = CYC && CYC.amudYomi(c.date.getFullYear(), c.date.getMonth(), c.date.getDate());
          if (!r) return null;
          return {
            text: r.cycleName + ' ' + r.daf + r.side,
            url: r.onSite ? 'gemara.html?tractate=' + encodeURIComponent(r.tractate) + '&daf=' + r.daf + r.side : '',
          };
        }],
      ],
    },
    {
      id: 'mishnah',
      icon: 'mishnah',
      kicker: 'Mishnah',
      title: 'Mishnah',
      rows: [['Mishnah Yomi', 'Two mishnayos a day, the whole Mishnah in about six years', fromCal('mishnah')]],
    },
    {
      id: 'tanakh',
      icon: 'torah',
      kicker: 'Tanakh',
      title: 'Tanakh',
      rows: [
        ['Parashat Hashavua', 'The weekly Torah portion (the coming Shabbat)', function (c) {
          var s = new Date(c.date.getFullYear(), c.date.getMonth(), c.date.getDate() + ((6 - c.date.getDay() + 7) % 7));
          var p = c.cal && c.cal.parasha && c.cal.parasha[iso(s)];
          if (!p) return null;
          return { text: p.name || p.ref, url: link(String(p.ref || '').replace(/:.*$/, '')) };
        }],
        ['Tehillim (monthly)', 'The whole book of Psalms in a Hebrew month', function (c) {
          var T = window.IYUN_TEHILLIM;
          if (!T || !CAL) return null;
          var h = CAL.hebrewDate(c.date.getFullYear(), c.date.getMonth(), c.date.getDate()),
            n = CAL.hebrewDate(c.date.getFullYear(), c.date.getMonth(), c.date.getDate() + 1),
            t = T.forDay(h.day, n.day === 1);
          return t ? { text: T.describe(t) + (t.joined ? ' (the 29th and 30th together)' : ''), url: T.link(t) } : null;
        }],
        ['Tanakh Yomi', 'A section a day through Tanakh', fromCal('tanakh')],
        ['Nach Yomi', 'One chapter of Nevi’im and Ketuvim a day', function (c) {
          var r = CYC && CYC.nachYomi(c.date.getFullYear(), c.date.getMonth(), c.date.getDate());
          return r ? { text: r.book + ' ' + r.chapter, url: link(r.book + ' ' + r.chapter) } : null;
        }],
      ],
    },
    {
      id: 'halakhah',
      icon: 'mishnah',
      kicker: 'Halakhah',
      title: 'Halakhah and Rambam',
      rows: [
        ['Daily Rambam (one chapter)', 'Mishneh Torah, one chapter a day', fromCal('rambam')],
        ['Daily Rambam (three chapters)', 'Mishneh Torah, three chapters a day, one year', fromCal('rambam3')],
        ['Halakhah Yomit', 'Shulchan Arukh, a few sif’im a day', fromCal('halakhahYomit')],
        ['Arukh HaShulchan Yomi', 'Arukh HaShulchan, a section a day', fromCal('arukhHaShulchan')],
      ],
    },
    {
      id: 'chassidus',
      icon: 'torah',
      kicker: 'Chassidus',
      title: 'Chassidus',
      rows: [['Tanya Yomi', 'Tanya, a portion a day, the whole book in a year', fromCal('tanya')]],
    },
  ];
  var current = new Date();
  current = new Date(current.getFullYear(), current.getMonth(), current.getDate());
  var cal = null;
  function render() {
    var d = current,
      index = cal ? Math.round((Date.parse(iso(d)) - Date.parse(cal.start)) / 864e5) : -1,
      ctx = { date: d, cal: cal, index: index };
    var hd = CAL ? CAL.hebrewDate(d.getFullYear(), d.getMonth(), d.getDate()) : null;
    $('ldDate').textContent =
      d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) +
      (hd ? ' · ' + hd.day + ' ' + hd.month + ' ' + hd.year : '');
    var box = $('ldGroups'),
      shown = 0,
      missing = 0;
    box.replaceChildren();
    GROUPS.forEach(function (g) {
      var sec = el('section', 'section limud-group');
      sec.id = 'ld-' + g.id;
      var h2 = el('h2', null, g.title);
      h2.id = 'ldh-' + g.id;
      sec.setAttribute('aria-labelledby', h2.id);
      var head = el('div', 'section-head');
      head.appendChild(h2);
      sec.appendChild(head);
      if (LEADS[g.id]) sec.appendChild(el('p', 'tools-lead', LEADS[g.id]));
      // each cycle is a card like the ones on the home page: the kind of text, the cycle, today's portion and an arrow when it opens
      var grid = el('div', 'limud-grid');
      g.rows.forEach(function (r) {
        var got = null;
        try {
          got = r[2](ctx);
        } catch (e) {}
        var card = el(got && got.url ? 'a' : 'div', 'daily-item limud-card');
        if (got && got.url) card.href = got.url;
        var meta = el('div', 'meta');
        var icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('class', 'cycle-icon');
        icon.setAttribute('aria-hidden', 'true');
        var iu = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        iu.setAttribute('href', '#icon-' + (ICONS[r[0]] || 'book'));
        icon.appendChild(iu);
        meta.appendChild(icon);
        meta.appendChild(el('span', null, EVERY[r[0]] || 'Daily'));
        card.appendChild(meta);
        card.appendChild(el('h3', null, r[0]));
        if (got) {
          shown++;
          card.appendChild(el('p', 'limud-ref', got.text));
        } else {
          missing++;
          card.appendChild(el('p', 'limud-ref muted', 'Not published for this day'));
        }
        card.title = r[1];
        if (got && got.url) {
          var arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          arrow.setAttribute('class', 'arrow');
          arrow.setAttribute('aria-hidden', 'true');
          var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
          use.setAttribute('href', '#icon-arrow');
          arrow.appendChild(use);
          card.appendChild(arrow);
        }
        grid.appendChild(card);
      });
      sec.appendChild(grid);
      box.appendChild(sec);
    });
    var st = $('ldStatus');
    st.removeAttribute('data-loading');
    st.textContent = cal
      ? shown + ' readings' + (missing ? ' · ' + missing + ' with no published reading for this day' : '')
      : 'The calendar did not load, so only the cycles worked out on this device are shown.';
  }
  function go(n) {
    current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + n);
    render();
  }
  $('ldPrev').addEventListener('click', function () { go(-1); });
  $('ldNext').addEventListener('click', function () { go(1); });
  $('ldToday').addEventListener('click', function () {
    var t = new Date();
    current = new Date(t.getFullYear(), t.getMonth(), t.getDate());
    render();
  });
  render();
  if (window.IYUN_LIB && window.IYUN_LIB.calendar)
    window.IYUN_LIB.calendar().then(function (c) {
      cal = c || null;
      render();
    }, render);
})();
