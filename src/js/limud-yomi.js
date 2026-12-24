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
  // each block is one kind of text and fills a row, or shares a row with another block of two
  var ROWS = [
    ['Daf Yomi', 'One daf a day through the Bavli', 'gemara', 'Daily', function (c) {
      var ref = c.cal && c.cal.daf && c.cal.daf[c.index];
      return ref ? { text: ref, url: dafLink(ref) || link(plain(ref)) } : null;
    }, 'gemara'],
    ['Daf a Week', 'One daf a week, studied in depth', 'week', 'Weekly', function (c) {
      var ref = c.cal && c.cal.dafWeek && c.cal.dafWeek[c.index];
      return ref ? { text: ref, url: dafLink(ref) || link(plain(ref)) } : null;
    }, 'gemara'],
    ['Yerushalmi Yomi', 'The Jerusalem Talmud, a page a day', 'jerusalem', 'Daily', function (c) {
          var ref = c.cal && c.cal.yerushalmi && c.cal.yerushalmi[c.index];
          if (!ref) return null;
          // the chapter, and the halachah and line the reading starts at
          var m = /^Jerusalem Talmud (.+?) (\d+):(\d+(?::\d+)?)/.exec(ref),
            u = m ? link('Yerushalmi ' + m[1] + ' ' + m[2]) : '';
          if (u) u += '&halakhah=' + encodeURIComponent(m[3]);
          return { text: ref, url: u };
        }, 'gemara'],
    ['Amud Yomi', 'One amud of the Bavli a day (Dirshu cycle)', 'amud', 'Daily', function (c) {
          var r = CYC && CYC.amudYomi(c.date.getFullYear(), c.date.getMonth(), c.date.getDate());
          if (!r) return null;
          return {
            text: r.cycleName + ' ' + r.daf + r.side,
            url: r.onSite ? 'gemara.html?tractate=' + encodeURIComponent(r.tractate) + '&daf=' + r.daf + r.side : '',
          };
        }, 'gemara'],
    ['Weekly Parsha', 'The weekly Torah portion (the coming Shabbat), opened with Rashi beside it', 'torah', 'Weekly', function (c) {
      var p = parsha(c),
        m = p && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) (\d+):(\d+)/.exec(p.ref || ''),
        url = m && link(m[1] + ' ' + m[2]);
      if (!p) return null;
      return { text: (p.name || p.ref) + (url ? ' · with Rashi' : ''), url: url ? url.replace(/&seg=[^&]*/, '') + '&seg=' + m[3] + '&com=Rashi' : '' };
    }, 'chumash'],
    ['Shnayim Mikra V’Echad Targum', 'The weekly portion twice and Onkelos once, with Rashi under each verse', 'torah', 'Weekly', function (c) {
      var s = new Date(c.date.getFullYear(), c.date.getMonth(), c.date.getDate() + ((6 - c.date.getDay() + 7) % 7)),
        p = parsha(c);
      var now = new Date(),
        here = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ((6 - now.getDay() + 7) % 7));
      // only another week is named in the link: this week is what the page shows anyway
      return p ? { text: (p.name || p.ref) + ' · with Rashi', url: 'daf-yomi.html' + (iso(s) === iso(here) ? '' : '?week=' + iso(s)) + '#shnayimMikra' } : null;
    }, 'chumash'],
    ['Mishnah Yomi', 'Two mishnayos a day, the whole Mishnah in about six years', 'mishnah', 'Daily', fromCal('mishnah'), 'single'],
    ['Tanya Yomi', 'Tanya, a portion a day, the whole book in a year', 'candle', 'Daily', fromCal('tanya'), 'single'],
    ['Tehillim', 'The whole book of Tehillim in a Hebrew month', 'harp', 'Monthly', function (c) {
          var T = window.IYUN_TEHILLIM;
          if (!T || !CAL) return null;
          var h = CAL.hebrewDate(c.date.getFullYear(), c.date.getMonth(), c.date.getDate()),
            n = CAL.hebrewDate(c.date.getFullYear(), c.date.getMonth(), c.date.getDate() + 1),
            t = T.forDay(h.day, n.day === 1);
          return t ? { text: T.describe(t) + (t.joined ? ' (the 29th and 30th together)' : ''), url: T.link(t) } : null;
        }, 'tanach'],
    ['Tanach Yomi', 'A section a day through Tanach', 'luchos', 'Daily', fromCal('tanakh'), 'tanach'],
    ['Nach Yomi', 'One chapter of Nevi’im and Ketuvim a day', 'shofar', 'Daily', function (c) {
          var r = CYC && CYC.nachYomi(c.date.getFullYear(), c.date.getMonth(), c.date.getDate());
          return r ? { text: r.book + ' ' + r.chapter, url: link(r.book + ' ' + r.chapter) } : null;
        }, 'tanach'],
    ['Rambam, 1 Chapter', 'Mishneh Torah, one chapter a day', 'perek1', 'Daily', fromCal('rambam'), 'halacha'],
    ['Rambam, 3 Chapters', 'Mishneh Torah, three chapters a day, one year', 'perek3', 'Daily', fromCal('rambam3'), 'halacha'],
    ['Halacha Yomit', 'Shulchan Arukh, a few sif’im a day', 'scale', 'Daily', fromCal('halakhahYomit'), 'halacha'],
    ['Aruch HaShulchan Yomi', 'Aruch HaShulchan, a section a day', 'table', 'Daily', fromCal('arukhHaShulchan'), 'halacha'],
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
  // one card, the same for every cycle: symbol, how often, name, today's portion and the arrow
  function card(name, icon, every, portion, url, i, none) {
    var c = el(url ? 'a' : 'div', 'daily-item limud-card');
    if (url) c.href = url;
    c.style.setProperty('--i', i);
    var meta = el('div', 'meta');
    if (/^(gemara|mishnah|torah)$/.test(icon)) {
      var logo = el('span', 'meta-icon');
      logo.setAttribute('data-icon', icon);
      logo.setAttribute('aria-hidden', 'true');
      meta.appendChild(logo);
    } else meta.appendChild(svg('cycle-icon', icon));
    meta.appendChild(el('span', null, every));
    c.appendChild(meta);
    c.appendChild(el('h3', null, name));
    c.appendChild(el('p', portion ? 'limud-ref' : 'limud-ref muted', portion || none));
    if (url) c.appendChild(svg('arrow', 'arrow'));
    return c;
  }
  var current = new Date();
  current = new Date(current.getFullYear(), current.getMonth(), current.getDate());
  var cal = null,
    waiting = true; // the calendar file is still on its way
  function render() {
    var d = current,
      index = cal ? Math.round((Date.parse(iso(d)) - Date.parse(cal.start)) / 864e5) : -1,
      asked = false,
      // asked: the cycle needs the calendar file, so with no file its reading is not known, which is not the same as none being published
      ctx = { date: d, index: index, get cal() { asked = true; return cal; } };
    var hd = CAL ? CAL.hebrewDate(d.getFullYear(), d.getMonth(), d.getDate()) : null;
    $('ldDay').textContent = d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    $('ldHebrew').textContent = hd ? hd.day + ' ' + hd.month + ' ' + hd.year : '';
    var grid = $('ldGroups'),
      shown = 0,
      missing = 0;
    grid.replaceChildren();
    var block = null,
      key = '';
    ROWS.forEach(function (r, i) {
      if (r[5] !== key) {
        key = r[5];
        var n = ROWS.filter(function (x) {
          return x[5] === key;
        }).length;
        block = el('div', 'limud-grid n' + n);
        grid.appendChild(block);
      }
      var got = null;
      asked = false;
      try {
        got = r[4](ctx);
      } catch (e) {}
      if (got) shown++;
      else missing++;
      var away = !!got && /^https:/.test(got.url || '');
      var c = card(r[0], r[2], r[3], got && spell(got.text) + (away ? ' · on Sefaria ↗' : ''), got && got.url, i, !asked || cal ? 'Not published for this day' : waiting ? 'Loading…' : 'Could not be loaded');
      if (away) c.rel = 'noopener';
      c.title = r[1];
      block.appendChild(c);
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
      waiting = false;
      render();
    });
  else {
    waiting = false;
    render();
  }
})();
