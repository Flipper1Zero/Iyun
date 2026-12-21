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
  var GROUPS = [
    {
      id: 'gemara',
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
      title: 'Mishnah',
      rows: [['Mishnah Yomi', 'Two mishnayos a day, the whole Mishnah in about six years', fromCal('mishnah')]],
    },
    {
      id: 'tanakh',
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
      side = $('ldSide'),
      shown = 0,
      missing = 0;
    box.replaceChildren();
    side.replaceChildren();
    GROUPS.forEach(function (g) {
      var sec = el('section', 'card limud-group');
      sec.id = 'ld-' + g.id;
      var h2 = el('h2', null, g.title);
      h2.id = 'ldh-' + g.id;
      h2.style.marginTop = '0';
      sec.setAttribute('aria-labelledby', h2.id);
      sec.appendChild(h2);
      var ul = el('ul', 'dy-list');
      g.rows.forEach(function (r) {
        var got = null;
        try {
          got = r[2](ctx);
        } catch (e) {}
        var li = el('li', 'limud-row');
        var name = el('span', 'limud-name');
        name.appendChild(el('strong', null, r[0]));
        name.appendChild(el('span', 'small muted', r[1]));
        li.appendChild(name);
        if (got) {
          shown++;
          if (got.url) {
            var a = el('a', 'limud-ref', got.text);
            a.href = got.url;
            li.appendChild(a);
          } else li.appendChild(el('span', 'limud-ref', got.text));
        } else {
          missing++;
          li.appendChild(el('span', 'limud-ref small muted', 'Not published for this day'));
        }
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      box.appendChild(sec);
      var sli = el('li'),
        sa = el('a', null, g.title);
      sa.href = '#' + sec.id;
      sli.appendChild(sa);
      side.appendChild(sli);
    });
    var cs = el('li'),
      ca = el('a', null, 'Chitas and Chabad');
    ca.href = '#ldChabad';
    cs.appendChild(ca);
    side.appendChild(cs);
    var st = $('ldStatus');
    st.removeAttribute('data-loading');
    st.textContent = cal
      ? shown + ' readings for this day.' + (missing ? ' ' + missing + ' cycles have no published reading for it.' : '')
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
