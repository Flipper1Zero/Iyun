// daf yomi page: today's daf from the built calendar (texts/calendar.json), the coming week, and which of the last 14 dafim are learned (both sides), using the same progress store as the reader (iyun.progress.*), so nothing new is saved a daf counts as learned only when side a and side b are marked, so it never reports more than the reader does
(function () {
  'use strict';
  var $ = function (id) {
    return document.getElementById(id);
  };
  var progress = window.IYUN_PROGRESS,
    lib = window.IYUN_LIB;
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
  function addDays(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    return x;
  }
  // "Sanhedrin 15" -> { title, name, num }, anything else (a mishnah entry) is skipped
  function parse(ref) {
    var m = /^(.*?)\s+(\d{1,3})(a?)$/.exec(ref || '');
    if (!m || /^Mishnah /.test(ref)) return null;
    // the very last daf of shas, niddah 73a, has only one side
    return {
      name: m[1],
      num: m[2],
      onlyA: !!m[3],
      title: progress ? progress.titleFor(m[1]) : m[1],
    };
  }
  function url(p, side) {
    return 'gemara.html?tractate=' + encodeURIComponent(p.name) + '&daf=' + p.num + side;
  }
  function done(p) {
    return (
      !!progress &&
      progress.isLearned(p.title, p.num + 'a') &&
      (p.onlyA || progress.isLearned(p.title, p.num + 'b'))
    );
  }
  // the hebrew date and any holiday, fast, rosh chodesh or omer count for a day, or '' when the calendar script is not there
  function jewishLine(d, withDate) {
    var C = window.IYUN_CALENDAR;
    if (!C) return '';
    var y = d.getFullYear(),
      m = d.getMonth(),
      day = d.getDate(),
      list = C.observances(y, m, day, C.region());
    return (
      (withDate === false ? '' : C.label(y, m, day)) +
      (list.length ? (withDate === false ? '' : ' · ') + list.join(' · ') : '')
    );
  }
  function label(d) {
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  }
  function row(date, p, withDone) {
    var li = el('li');
    li.appendChild(el('span', 'dy-date', label(date)));
    var a = el('a', null, p.name + ' ' + p.num);
    a.href = url(p, 'a');
    li.appendChild(a);
    var jl = jewishLine(date, false);
    if (jl) li.appendChild(el('span', 'dy-hol small muted', jl));
    if (withDone && done(p)) li.appendChild(el('span', 'dy-done', 'learned'));
    return li;
  }
  // dapim learned a while ago and not gone over again: a short, quiet list the learner can turn off (kept on this device like the other settings)
  var REVIEW_KEY = 'iyun.review.suggest';
  function renderReview() {
    var box = $('dyReview');
    if (!box || !progress) return;
    var off = false;
    try {
      off = localStorage.getItem(REVIEW_KEY) === 'off';
    } catch (e) {}
    $('dyReviewShow').checked = !off;
    var list = $('dyReviewList'),
      due = off ? [] : progress.dueForReview(7, 5);
    list.replaceChildren();
    due.forEach(function (d) {
      var li = el('li'),
        a = el('a', null, d.title + ' ' + d.amud),
        days = Math.floor((Date.now() - d.learnedAt) / 864e5);
      a.href = progress.href(d.title, d.amud);
      li.appendChild(a);
      li.appendChild(
        el(
          'span',
          'dy-hol small muted',
          ' · learned ' + days + (days === 1 ? ' day' : ' days') + ' ago'
        )
      );
      list.appendChild(li);
    });
    // the box stays when it is switched off, so the box to turn it back on is still there
    box.hidden = !due.length && !off;
  }
  var cal = null;
  var regionSelect = $('dyCalendarRegion');
  if (regionSelect && window.IYUN_CALENDAR) {
    regionSelect.value = window.IYUN_CALENDAR.region();
    regionSelect.addEventListener('change', function () {
      try { localStorage.setItem('iyun.calendar.region', regionSelect.value); }
      catch (e) { regionSelect.value = window.IYUN_CALENDAR.region(); }
      if (cal) render();
      window.dispatchEvent(new Event('iyun:calendar-region'));
    });
  }
  function render() {
    var now = new Date(),
      idx = Math.round((Date.parse(iso(now)) - Date.parse(cal.start)) / 864e5),
      today = parse(cal.daf[idx]);
    if (!today) {
      $('dyStatus').textContent = 'The calendar has no Daf Yomi entry for today.';
      return;
    }
    $('dyStatus').textContent = '';
    $('dyToday').hidden = $('dyNext').hidden = $('dyBehind').hidden = false;
    $('dyTodayName').textContent = today.name + ' ' + today.num;
    $('dyJewishDay').textContent = jewishLine(now);
    $('dyOpenA').href = url(today, 'a');
    $('dyOpenB').href = url(today, 'b');
    var learned = done(today),
      mark = $('dyMark');
    mark.setAttribute('aria-pressed', String(learned));
    mark.textContent = learned ? 'Learned (tap to clear)' : 'Mark both sides learned';
    mark.onclick = function () {
      var on = !done(today);
      progress.setLearned(today.title, today.num + 'a', on);
      if (!today.onlyA) progress.setLearned(today.title, today.num + 'b', on);
      render();
    };
    // streak: consecutive learned dafim ending today, or yesterday if today is not done yet
    var streak = 0,
      i = learned ? idx : idx - 1;
    for (; i >= 0; i--) {
      var p = parse(cal.daf[i]);
      if (!p || !done(p)) break;
      streak++;
    }
    // any-daf streak: days in a row on which you learned something, in any tractate
    var anyDays = progress.streakOf(progress.activeDays(), iso(now)),
      parts = [];
    if (anyDays)
      parts.push(
        'Learning streak: ' + anyDays + (anyDays === 1 ? ' day' : ' days') + ' in a row (any daf).'
      );
    if (streak)
      parts.push('Daf Yomi streak: ' + streak + (streak === 1 ? ' daf' : ' dafim') + ' in a row.');
    $('dyStreak').textContent = parts.length
      ? parts.join(' ')
      : 'No streak yet. Learn any daf today to start one.';
    // the last 14 days that are not learned
    var list = $('dyBehindList'),
      missed = 0,
      seen = 0;
    list.replaceChildren();
    var missedList = [];
    for (var k = 1; k <= 14; k++) {
      var q = parse(cal.daf[idx - k]);
      if (!q) continue;
      seen++;
      if (!done(q)) {
        missed++;
        missedList.push(q);
        list.appendChild(row(addDays(now, -k), q, false));
      }
    }
    // one tap to mark all of them learned, with a second tap to confirm so it cannot happen by accident
    var catchUp = $('dyCatchUp');
    catchUp.hidden = !missedList.length;
    catchUp.textContent = 'I learned these: mark all ' + missedList.length + ' as learned';
    catchUp.dataset.armed = '';
    catchUp.onclick = function () {
      if (!catchUp.dataset.armed) {
        catchUp.dataset.armed = '1';
        catchUp.textContent =
          'Tap again to mark ' + missedList.length + ' dafim (both sides) learned';
        return;
      }
      missedList.forEach(function (p) {
        progress.setLearned(p.title, p.num + 'a', true);
        if (!p.onlyA) progress.setLearned(p.title, p.num + 'b', true);
      });
      render();
    };
    $('dyBehindNote').textContent = missed
      ? (missed === 1 ? '1 daf' : missed + ' dafim') +
        ' from the last ' +
        seen +
        ' days ' +
        (missed === 1 ? 'is' : 'are') +
        ' waiting for you, whenever you are ready. Opening a daf and marking both sides learned counts it.'
      : 'You are caught up for the last ' + seen + ' days.';
    // the other daily cycles sefaria's calendar has: mishnah yomi, yerushalmi yomi, tanakh yomi, each day's reading opens its chapter in the reader (a reading can run across chapters; the link goes to the first)
    var CYCLES = [
      ['mishnah', 'Mishnah Yomi', /^Mishnah (.+?) (\d+):/, 'Mishnah '],
      ['yerushalmi', 'Yerushalmi Yomi', /^Jerusalem Talmud (.+?) (\d+):/, 'Yerushalmi '],
      ['tanakh', 'Tanakh Yomi', /^(.+?) (\d+):/, ''],
    ];
    function cycleUrl(ref, pattern, prefix) {
      var m = pattern.exec(ref || ''),
        BC = window.IYUN_BOOK_CITE;
      if (!m || !BC || !window.IYUN_CATALOG) return '';
      var hit = BC.parseBookCite(
        prefix + m[1] + ' ' + m[2],
        window.IYUN_CATALOG,
        window.IYUN_DAF_JUMP
      );
      if (!hit) return '';
      return (
        'book.html?name=' +
        encodeURIComponent(hit.name) +
        '&category=' +
        encodeURIComponent(hit.category) +
        '&group=' +
        encodeURIComponent(hit.group) +
        // the yerushalmi is divided by folio (2a, 2b ...), not by the chapter number the calendar gives, and no mapping from one to the other exists here, so it opens at the start of the tractate
        (hit.category === 'Talmud Yerushalmi' ? '' : '&ref=' + m[2])
      );
    }
    // nach yomi and amud yomi are arithmetic (learning-cycles.js), so they are worked out for any day, not read from the calendar
    function bookUrl(name, chapter) {
      var BC = window.IYUN_BOOK_CITE,
        hit =
          BC && window.IYUN_CATALOG
            ? BC.parseBookCite(name + ' ' + chapter, window.IYUN_CATALOG, window.IYUN_DAF_JUMP)
            : null;
      return hit
        ? 'book.html?name=' +
            encodeURIComponent(hit.name) +
            '&category=' +
            encodeURIComponent(hit.category) +
            '&group=' +
            encodeURIComponent(hit.group) +
            '&ref=' +
            chapter
        : '';
    }
    var COMPUTED = window.IYUN_CYCLES
      ? [
          [
            'Nach Yomi',
            function (dt) {
              var r = window.IYUN_CYCLES.nachYomi(dt.getFullYear(), dt.getMonth(), dt.getDate());
              return r ? { text: r.book + ' ' + r.chapter, url: bookUrl(r.book, r.chapter) } : null;
            },
          ],
          [
            'Amud Yomi (Dirshu)',
            function (dt) {
              var r = window.IYUN_CYCLES.amudYomi(dt.getFullYear(), dt.getMonth(), dt.getDate());
              if (!r) return null;
              return {
                text: r.cycleName + ' ' + r.daf + r.side,
                url: r.onSite
                  ? 'gemara.html?tractate=' +
                    encodeURIComponent(r.tractate) +
                    '&daf=' +
                    r.daf +
                    r.side
                  : '',
              };
            },
          ],
        ]
      : [];
    var cycleBox = $('dyCyclesList'),
      anyCycle = false;
    cycleBox.replaceChildren();
    COMPUTED.forEach(function (c) {
      anyCycle = true;
      cycleBox.appendChild(el('h3', null, c[0]));
      var ul = el('ul', 'dy-list');
      for (var n = 0; n <= 3; n++) {
        var day = addDays(now, n),
          r = c[1](day);
        if (!r) continue;
        var li = el('li');
        li.appendChild(el('span', 'dy-date', n === 0 ? 'Today' : label(day)));
        if (r.url) {
          var a = el('a', null, r.text);
          a.href = r.url;
          li.appendChild(a);
        } else li.appendChild(document.createTextNode(r.text));
        ul.appendChild(li);
      }
      cycleBox.appendChild(ul);
    });
    CYCLES.forEach(function (c) {
      var list = cal[c[0]];
      if (!list || !list[idx]) return;
      anyCycle = true;
      cycleBox.appendChild(el('h3', null, c[1]));
      var ul = el('ul', 'dy-list');
      for (var n = 0; n <= 3; n++) {
        var ref = list[idx + n];
        if (!ref) continue;
        var li = el('li');
        li.appendChild(el('span', 'dy-date', n === 0 ? 'Today' : label(addDays(now, n))));
        var url = cycleUrl(ref, c[2], c[3]);
        if (url) {
          var a = el('a', null, window.IYUN_DISPLAY?.ref(ref) || ref);
          a.href = url;
          li.appendChild(a);
          if (c[0] === 'yerushalmi') {
            a.textContent = (window.IYUN_DISPLAY?.ref(ref) || ref) + ' (open maseches)';
            li.appendChild(el('span', 'small muted', 'Exact daily passage not mapped.'));
          }
        } else li.appendChild(document.createTextNode(ref));
        ul.appendChild(li);
      }
      cycleBox.appendChild(ul);
    });
    $('dyCycles').hidden = !anyCycle;
    // the siyum: the next day the calendar reaches the last daf of shas (niddah 73), and how many amudim this device has marked
    var end = -1;
    for (var e = idx; e < cal.daf.length; e++)
      if (/^Niddah 73a?$/.test(cal.daf[e])) {
        end = e;
        break;
      }
    if (end >= 0) {
      var left = end - idx;
      $('dySiyum').hidden = false;
      $('dySiyumText').textContent =
        left === 0
          ? 'Today is the siyum: Niddah 73 is the last daf of Shas.'
          : 'The siyum of this cycle (Niddah 73) is ' +
            label(addDays(now, left)) +
            ', ' +
            left +
            (left === 1 ? ' day' : ' days') +
            ' from now.';
      var marked = 0;
      progress.tractates().forEach(function (r) {
        marked += Object.keys(r.learned).length;
      });
      $('dyTotal').textContent = marked
        ? 'You have marked ' +
          marked +
          (marked === 1 ? ' amud' : ' amudim') +
          ' learned on this device, in any tractate.'
        : 'Marks you make while learning count here.';
    }
    // the coming week
    var next = $('dyNextList');
    next.replaceChildren();
    for (var n = 1; n <= 7; n++) {
      var r = parse(cal.daf[idx + n]);
      if (r) next.appendChild(row(addDays(now, n), r, false));
    }
  }
  // a daily repeating calendar event as an .ics file (floating local time, so it rings at that hour wherever you are)
  function makeIcs(time, link, now) {
    var m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time || '');
    if (!m) return null;
    var d = now || new Date(),
      p2 = function (n) {
        return (n < 10 ? '0' : '') + n;
      },
      day = '' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()),
      stamp =
        d.getUTCFullYear() +
        p2(d.getUTCMonth() + 1) +
        p2(d.getUTCDate()) +
        'T' +
        p2(d.getUTCHours()) +
        p2(d.getUTCMinutes()) +
        p2(d.getUTCSeconds()) +
        'Z';
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Iyun//Daf Yomi reminder//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:iyun-daily-daf-reminder@iyun',
      'DTSTAMP:' + stamp,
      'DTSTART:' + day + 'T' + m[1] + m[2] + '00',
      'DURATION:PT15M',
      'RRULE:FREQ=DAILY',
      'SUMMARY:Learn today\u2019s daf',
      'DESCRIPTION:Open ' + link,
      'URL:' + link,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Learn today\u2019s daf',
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n');
  }
  window.IYUN_DAFYOMI = { makeIcs: makeIcs };
  $('dyRemindBtn').addEventListener('click', function () {
    var ics = makeIcs($('dyRemindTime').value, location.origin + '/daf-yomi.html');
    if (!ics) {
      $('dyStatus').textContent = 'Pick a time first.';
      return;
    }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.download = 'iyun-daily-daf.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
  });
  if (!lib || !progress) {
    $('dyStatus').textContent = 'This page needs the site scripts to load.';
    $('dyStatus').removeAttribute('data-loading');
    return;
  }
  function calendarMissing() {
    return navigator.onLine === false
      ? 'You are offline and the Daf Yomi calendar is not saved on this device yet. Open this page once while online.'
      : 'The Daf Yomi calendar is not available right now.';
  }
  lib
    .calendar()
    .then(function (c) {
      if (!c || !c.daf) {
        $('dyStatus').textContent = calendarMissing();
        return;
      }
      cal = c;
      render();
    })
    .catch(function () {
      $('dyStatus').textContent = calendarMissing();
    })
    .then(function () {
      // whatever happened, the room kept for the today card while the calendar loads is given up
      $('dyStatus').removeAttribute('data-loading');
    });
  window.addEventListener('iyun:progress', function () {
    renderReview();
    if (cal) render();
  });
  window.addEventListener('storage', function () {
    renderReview();
    if (cal) render();
  });
  if ($('dyReviewShow'))
    $('dyReviewShow').addEventListener('change', function () {
      try {
        localStorage.setItem(REVIEW_KEY, this.checked ? 'on' : 'off');
      } catch (e) {}
      renderReview();
    });
  renderReview();
})();

/* weekly torah and onkelos from the local library, reading checks are private to this browser */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  if (!$('shnayimMikra')) return;
  const lib = window.IYUN_LIB, key = 'iyun.shnayim-mikra.v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch {}
  if (typeof saved !== 'object' || Array.isArray(saved)) saved = {};
  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function parse(ref) {
    const m = /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) (\d+):(\d+)-(?:([0-9]+):)?(\d+)$/.exec(ref || '');
    return m ? {book:m[1], first:+m[2], start:+m[3], last:+(m[4]||m[2]), end:+m[5]} : null;
  }
  function fail(msg) { $('shnayimStatus').textContent = msg; $('shnayimWorkspace').hidden = true; }
  // a shabbat that is also a festival has the festival's reading in the calendar rather than a weekly portion
  const FESTIVAL = /(Pesach|Sukkot|Shavuot|Rosh Hashana|Yom Kippur|Shmini Atzeret|Simchat|Chol haMoed|Purim|Chanukah)/;
  async function load(weekOverride) {
    if (!lib) return fail('The text library is unavailable.');
    const date = new Date(); date.setDate(date.getDate()+((6-date.getDay()+7)%7));
    const week = weekOverride || new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
    const cal = await lib.calendar(), parasha = cal?.parasha?.[week], range = parse(parasha?.ref);
    if (!range || range.last<range.first || range.last-range.first>20) return fail('The weekly parasha range is unavailable in the calendar.');
    const torah = await lib.book(range.book);
    let targum = null;
    try { targum = await lib.book('Onkelos '+range.book); } catch {}
    const all = [];
    let rashiCredit = '';
    for (let ch=range.first; ch<=range.last; ch++) {
      const t=torah.outline.find(o=>String(o.id)===String(ch));
      if (!t) throw Error('Missing Torah chapter');
      const chapter = (rec, item) => {
        if (!item || !Number.isSafeInteger(item.i) || item.pk) return [];
        const rows = Array.isArray(rec.he) ? rec.he : rec.he?.[''];
        const verses = rows?.[item.i];
        return Array.isArray(verses) && verses.every(v=>typeof v==='string') ? verses : [];
      };
      const tv=chapter(torah,t);
      const o=targum?.outline?.find(x=>String(x.id)===String(ch));
      const ov=o ? chapter(targum,o) : [];
      const from=ch===range.first?range.start:1,to=ch===range.last?range.end:tv.length;
      if(from<1||to<from||to>tv.length||tv.slice(from-1,to).some(v=>!v.trim()))throw Error('Incomplete Torah range');
      // do not guess at the alignment of incomplete commentary chapters
      const aligned=ov.length===tv.length;
      // rashi comes verse by verse; a chapter with more entries than the torah has verses is not trusted
      let rashi=[];
      try {
        const r=await lib.commentaryChapter('Rashi on '+range.book,t.i);
        if(Array.isArray(r.he)&&r.he.length<=tv.length){rashi=r.he;rashiCredit=lib.licenseText(r.heV,'edition not stated');}
      } catch {}
      const comments=i=>[rashi[i]].flat(3).filter(x=>typeof x==='string'&&x.trim());
      all.push({chapter:ch,verses:tv.slice(from-1,to).map((he,i)=>({number:from+i,he,onkelos:aligned?ov[from+i-1]:'',rashi:comments(from+i-1)}))});
    }
    $('shnayimStatus').textContent=(parasha.name||range.book)+' · '+parasha.ref;
    let note=$('shnayimNote');
    if(!note){note=el('p',null,'small');note.id='shnayimNote';$('shnayimStatus').after(note);}
    note.replaceChildren();
    if(FESTIVAL.test(parasha.name||'')){
      const nextKey=Object.keys(cal.parasha).sort().find(k=>k>week&&!FESTIVAL.test(cal.parasha[k].name||''));
      note.append(document.createTextNode('This Shabbat is a festival, so the calendar gives the festival’s Torah reading. '));
      if(nextKey){const b=el('button','Read the next weekly portion, '+cal.parasha[nextKey].name,'text-button');b.type='button';b.onclick=()=>{$('shnayimWorkspace').hidden=true;load(nextKey).catch(()=>fail('The weekly text could not be loaded.'));};note.append(b);}
    }else if(weekOverride){
      const b=el('button','Back to this week','text-button');b.type='button';b.onclick=()=>{$('shnayimWorkspace').hidden=true;load().catch(()=>fail('The weekly text could not be loaded.'));};note.append(b);
    }
    $('shnayimSources').textContent='Sources: '+range.book+' and '+(targum?'Onkelos '+range.book:'Onkelos unavailable')+(rashiCredit?' and Rashi ('+rashiCredit+')':'')+'. See library editions for licensing.';
    const select=$('shnayimChapter');
    select.replaceChildren(...all.map(c=>{const o=el('option','Chapter '+c.chapter);o.value=c.chapter;return o;}));
    const prefix=week+'|'+parasha.ref+'|';
    function updateProgress(){
      let count=0,total=0;
      all.forEach(c=>c.verses.forEach(v=>{total+=3;const id=prefix+c.chapter+':'+v.number;
        if(Array.isArray(saved[id])) count+=saved[id].filter((x,i)=>x===true&&i<3&&(i!==2||v.onkelos)).length;
      }));
      $('shnayimProgress').textContent=count+' of '+total+' readings marked';
    }
    function draw(){
      const c=all.find(x=>x.chapter===+select.value)||all[0];
      // ml-58: the reader opens at the portion's own first verse in this chapter (vayigash starts at 44:18, not 44:1)
      $('shnayimReader').href='book.html?name='+encodeURIComponent(range.book)+'&category=Tanach&ref='+c.chapter+(c.verses[0]&&c.verses[0].number>1?'&seg='+c.verses[0].number:'');
      $('shnayimVerses').replaceChildren(...c.verses.map(v=>{
        const id=prefix+c.chapter+':'+v.number;
        if(!Array.isArray(saved[id])) saved[id]=[false,false,false];
        const article=el('article',null,'shnayim-verse');
        article.append(el('h3',c.chapter+':'+v.number));
        ['First reading','Second reading','Onkelos'].forEach((label,i)=>{
          const row=el('div',null,'shnayim-reading'),lab=el('label'),check=el('input');
          const missing=i===2&&!v.onkelos;
          const txt=el('p',i===2?(v.onkelos||'Onkelos unavailable for this verse.'):v.he,missing?'small muted':'he-text');
          check.type='checkbox';check.checked=!missing&&saved[id][i]===true;check.disabled=missing;
          check.setAttribute('aria-label',c.chapter+':'+v.number+' '+label+' completed');
          check.onchange=()=>{saved[id][i]=check.checked;try{localStorage.setItem(key,JSON.stringify(saved));}catch{}updateProgress();};
          lab.append(check,document.createTextNode(' '+label));
          txt.lang=missing?'en':i===2?'arc':'he';txt.dir=missing?'ltr':'rtl';
          row.append(lab,txt);article.append(row);
        });
        if(v.rashi.length){
          const d=el('details',null,'shnayim-rashi');
          d.append(el('summary','Rashi'),...v.rashi.map(x=>{const q=el('p',x,'he-text');q.lang='he';q.dir='rtl';return q;}));
          article.append(d);
        }
        return article;
      }));
      updateProgress();
    }
    select.onchange=draw;draw();$('shnayimWorkspace').hidden=false;
  }
  // a link from daily learning names the week it was showing
  const asked = new URLSearchParams(location.search).get('week');
  load(/^\d{4}-\d\d-\d\d$/.test(asked || '') ? asked : undefined).catch(()=>fail('The weekly text could not be loaded. Open the library while online and try again.'));
})();
